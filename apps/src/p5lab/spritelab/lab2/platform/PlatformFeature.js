import {APP_HEIGHT, APP_WIDTH} from '@cdo/apps/p5lab/constants';

import {cellSize, DEFAULT_SCENE_GRID_SIZE} from '../world';

import {
  backgroundFrame,
  cameraFocus,
  clampZoom,
  stepZoom,
  worldPoint,
} from './camera';
import {
  collisionBoxesShown,
  collisionOverlayBoxes,
  isCollisionBoxesShortcut,
  toggleCollisionBoxes,
} from './collisionOverlay';
import {
  CONTACT_EPSILON,
  DEFAULT_JUMP_HEIGHT,
  hasSupportAhead,
  isAtEdge,
  isSupported,
  MAX_JUMP_HEIGHT,
  MIN_JUMP_HEIGHT,
  PATROLLER_WEIGHTLESS_GRAVITY,
  PLATFORM_GRAVITY,
  PLATFORM_LIBRARY,
  bodyBox,
  boxesOverlap,
  canStartJump,
  jumpSpeedFromBelow,
  MAX_GRACE_DROP,
  pushBodyOutOfWalls,
  resolvePlatformPhysics,
  touchesWall,
  usesPlatformPhysics,
  wallBox,
} from './platformPhysics';
import {createPlayerActionTracker, isPlayerAction} from './playerActions';
import {isPlayerGroup, PLAYER_GROUP} from './playerGroups';

// A burst from the player starts at its take-off spot this many frames
// after the jump event fires: the handler runs on the interpreter's next
// tick, not inside the dispatch. The spot must come from an impulse this
// recent, or a jump the tracker saw without one would serve a stale spot.
const JUMP_EVENT_FRAMES = 4;
const JUMP_IMPULSE_FRAMES = 8;
const JUMP_CLEARANCE_SQUARES = 0.3;

// The inputEvents type a when-player hat registers.
const PLAYER_ACTION_EVENT = 'playerAction';
// The collision boxes overlay's fills, as [apart, touching] for each kind.
const COLLISION_BOX_FILLS = {
  wall: [
    [60, 140, 255, 90],
    [255, 60, 60, 150],
  ],
  body: [
    [60, 220, 120, 110],
    [255, 60, 60, 170],
  ],
};
// How much a platform scene dims its background, so the blocks and the
// player read against it: the alpha of a black fill over it.
const PLATFORM_BACKGROUND_DIM = 0.25;

/**
 * The platform feature (see engineFeatures.js for its hooks): the physics
 * that stops sprites at blocks, the jump, gravity, the camera, the
 * when-player events and the collision boxes overlay.
 */
export default class PlatformFeature {
  constructor(engine) {
    this.engine_ = engine;
    // Whether the level asked for the platform physics.
    this.enabled_ = false;
    this.onCollisionBoxesKey_ = event => {
      if (isCollisionBoxesShortcut(event) && !event.repeat) {
        toggleCollisionBoxes();
      }
    };
    window.addEventListener('keydown', this.onCollisionBoxesKey_);
    // null while no audio is listening.
    this.playerObserver_ = null;
    // Set when the zoomed draw loop has already resolved this frame.
    this.physicsResolvedThisFrame_ = false;
    // The walls, gathered once per frame (see wallsThisFrame_).
    this.wallsCache_ = null;
    // Last frame's platform bodies, so a sprite whose mark stops arriving
    // is restored to an ordinary sprite (see resolvePlatformPhysics_).
    this.prevBodies_ = [];
    // Where each player stood as its last jump impulse was applied, the
    // frame of that impulse, and the frame the jump event last fired (see
    // burstOrigins).
    this.jumpStarts_ = null;
    this.jumpImpulseFrame_ = -Infinity;
    this.jumpEventFrame_ = -Infinity;
  }

  initForLevel(levelProperties) {
    this.enabled_ = usesPlatformPhysics(levelProperties.helperLibraries);
  }

  ownsHelperLibrary(name) {
    return name === PLATFORM_LIBRARY || undefined;
  }

  startRun(library) {
    if (this.enabled_) {
      // One cell at the default playfield size. A scene with a world
      // overrides this from the prelude with its own cell size, and the
      // grid blocks size their sprites from their own bitmaps.
      library.defaultSpriteSize = cellSize(DEFAULT_SCENE_GRID_SIZE);
      // Landings carry sub-pixel float noise; the classic footing command
      // must not compare contact exactly.
      library.contactEpsilon = CONTACT_EPSILON;
    }
    // Fresh library = fresh run; gravity returns to the default until a
    // set-gravity-direction block says otherwise. Negative flips the world:
    // players fall up and land on block undersides and the view's top edge.
    this.platformGravity_ = PLATFORM_GRAVITY;
    this.platformJumpHeight_ = DEFAULT_JUMP_HEIGHT;
    this.notifyControlsChange_();
    this.jumpStarts_ = null;
    this.jumpImpulseFrame_ = -Infinity;
    this.jumpEventFrame_ = -Infinity;
    // A new run starts the player's history over, so the spawn is not heard
    // as a move.
    this.forgetPlayer_();
    library.commands.setPlatformGravityDirection = direction => {
      const gravity =
        direction === 'none'
          ? 0
          : direction === 'up'
          ? -PLATFORM_GRAVITY
          : PLATFORM_GRAVITY;
      if (gravity !== this.platformGravity_) {
        // Footing under the old gravity gives no jump under the new one.
        Object.values(library.nativeSpriteMap).forEach(sprite => {
          sprite.__slab2Footing = undefined;
        });
      }
      this.platformGravity_ = gravity;
      this.notifyControlsChange_();
    };
    library.commands.setPlatformJumpHeight = value => {
      this.platformJumpHeight_ = Math.max(
        MIN_JUMP_HEIGHT,
        Math.min(MAX_JUMP_HEIGHT, Number(value) || 0)
      );
    };
    // The view eases toward the target zoom a frame at a time (see the
    // platform draw loop below); a fresh run starts back at 1.
    this.cameraZoom_ = 1;
    this.cameraZoomTarget_ = 1;
    // The world the camera shows, set by each zoomed frame; null until then,
    // for a scene drawn without the camera.
    this.bubbleView_ = null;
    library.commands.setCameraZoom = value => {
      this.cameraZoomTarget_ = clampZoom(Number(value));
    };
    if (this.enabled_) {
      this.installZoomedDrawLoop_(library);
    }
    // Move existing sprites (e.g. world-placed ones) into a player group;
    // the per-frame resolver picks them up from there.
    library.commands.setPlatformPlayer = (spriteArg, group = PLAYER_GROUP) => {
      library.getSpriteArray(spriteArg).forEach(sprite => {
        sprite.group = group;
      });
    };
    // Footing in the gravity direction — the resolver's own geometry, so it
    // agrees with where sprites actually rest. Wherever nothing can fall
    // (outside a platform scene, or at zero gravity for this sprite)
    // everything counts as supported.
    const footing = (spriteArg, test) => {
      if (!this.enabled_) {
        return true;
      }
      const p5 = this.engine_.p5Wrapper.p5;
      const walls = this.wallsThisFrame_(library);
      const view = {width: p5.width, height: p5.height};
      return library.getSpriteArray(spriteArg).some(sprite => {
        const gravity = isPlayerGroup(sprite.group)
          ? this.platformGravity_
          : this.bodyGravity_();
        return gravity === 0 || test(sprite, walls, view, gravity);
      });
    };
    // Jump against gravity if any player of the group has footing, or lost
    // it within the last few frames (see JUMP_GRACE_FRAMES).
    library.commands.platformJump = (speed, group = PLAYER_GROUP) => {
      // Weightless, the player is steered up and down instead.
      if (this.platformGravity_ === 0) {
        return;
      }
      const up = this.platformGravity_ < 0 ? 1 : -1;
      const p5 = this.engine_.p5Wrapper.p5;
      const frame = p5 ? p5.frameCount : -Infinity;
      const supported = footing({group}, isSupported);
      const dropOf = sprite =>
        -up * (sprite.position.y - sprite.__slab2Footing.y);
      // Whether this sprite stood on something within the last
      // JUMP_GRACE_FRAMES frames, is not rising, and is no higher than, and
      // at most MAX_GRACE_DROP below, where it stood. A key's handler runs
      // after its frame's movement is resolved, so for a player standing
      // this frame, __slab2Footing was written this frame.
      const inGrace = sprite =>
        !!sprite.__slab2Footing &&
        canStartJump(
          false,
          frame - sprite.__slab2Footing.frame,
          -up * sprite.velocity.y
        ) &&
        dropOf(sprite) >= -CONTACT_EPSILON &&
        dropOf(sprite) <= MAX_GRACE_DROP;
      // When any sprite of the group has footing, every sprite of the group
      // jumps. When none has, only the sprites in their own grace period
      // jump.
      const jumpers = library
        .getSpriteArray({group})
        .filter(sprite => supported || inGrace(sprite));
      if (!jumpers.length) {
        return;
      }
      // TODO: When we support configurable grid sizes (vs. just 10x10),
      // consider updating the code everywhere we have
      // library.defaultSpriteSize and cellSize(DEFAULT_SCENE_GRID_SIZE),
      // which are both 40.
      const jumpSpeed =
        speed === undefined
          ? Math.sqrt(
              2 *
                Math.abs(this.platformGravity_) *
                (this.platformJumpHeight_ + JUMP_CLEARANCE_SQUARES) *
                (library.defaultSpriteSize || cellSize(DEFAULT_SCENE_GRID_SIZE))
            )
          : Math.abs(Number(speed) || 0);
      if (jumpSpeed === 0) {
        return;
      }
      // Take-off spots serve the jump event, which only the arrow-key
      // player raises; a player 2 jump must not reset them.
      if (group === PLAYER_GROUP) {
        this.jumpStarts_ = new Map();
        this.jumpImpulseFrame_ = frame;
      }
      jumpers.forEach(sprite => {
        if (group === PLAYER_GROUP) {
          this.jumpStarts_.set(sprite, {
            x: sprite.position.x,
            y: sprite.position.y,
          });
        }
        // A jump in the grace period starts below the footing it left, and
        // still reaches the height a jump from that footing reaches.
        const drop = inGrace(sprite) ? dropOf(sprite) : 0;
        sprite.velocity.y =
          up * jumpSpeedFromBelow(jumpSpeed, drop, this.platformGravity_);
        // Without __slab2Footing, the grace period cannot start a second
        // jump in the air.
        sprite.__slab2Footing = undefined;
      });
    };
    // A behavior that wants gravity for its sprite marks it for the platform
    // resolver, which otherwise moves only players. The mark lasts one frame
    // — the resolver consumes it — so a removed behavior stops marking and
    // its sprite is an ordinary sprite again.
    library.commands.usePlatformBody = spriteArg => {
      library.getSpriteArray(spriteArg).forEach(sprite => {
        sprite.__slab2Body = true;
      });
    };
    // A behavior marks its sprite for one frame, and the wall collision
    // leaves it alone.
    library.commands.passThroughWalls = spriteArg => {
      library.getSpriteArray(spriteArg).forEach(sprite => {
        sprite.__slab2PassWalls = true;
      });
    };
    library.commands.platformGravity = () => this.platformGravity_;
    library.commands.platformGrounded = spriteArg =>
      footing(spriteArg, isSupported);
    library.commands.platformSupportAhead = (spriteArg, direction) =>
      footing(spriteArg, (sprite, walls, view, gravity) =>
        hasSupportAhead(sprite, direction < 0 ? -1 : 1, walls, view, gravity)
      );
    // The physics pass records the player's actions; the events that fire
    // on them run one frame later.
    this.playerActionTracker_ = createPlayerActionTracker();
    this.playerActions_ = new Set();
    library.commands.whenPlayer = (action, callback) => {
      if (isPlayerAction(action)) {
        library.addEvent(PLAYER_ACTION_EVENT, {action}, callback);
      }
    };
    const callbackArgs = library.getCallbackArgListForEvent.bind(library);
    library.getCallbackArgListForEvent = inputEvent => {
      if (inputEvent.type !== PLAYER_ACTION_EVENT) {
        return callbackArgs(inputEvent);
      }
      const fires = this.playerActions_.has(inputEvent.args.action);
      // A burst in a jump handler starts where the player took off; the
      // handler runs on the interpreter's next tick, so the frame is kept.
      if (
        fires &&
        inputEvent.args.action === 'jump' &&
        this.engine_.p5Wrapper.p5
      ) {
        this.jumpEventFrame_ = this.engine_.p5Wrapper.p5.frameCount;
      }
      return fires ? [{}] : [];
    };
  }

  beforePaint() {
    // The zoomed loop resolves earlier, to frame the shot on where sprites
    // end up.
    if (!this.physicsResolvedThisFrame_) {
      this.resolvePlatformPhysics_();
    }
    this.physicsResolvedThisFrame_ = false;
  }

  destroy() {
    window.removeEventListener('keydown', this.onCollisionBoxesKey_);
  }

  backgroundDim() {
    return this.enabled_ ? PLATFORM_BACKGROUND_DIM : undefined;
  }

  gravity() {
    return this.enabled_ ? this.platformGravity_ : PLATFORM_GRAVITY;
  }

  solids() {
    const library = this.engine_.library;
    return {
      walls: this.wallsThisFrame_(library).map(wallBox),
      bodies: Object.values(library.nativeSpriteMap)
        .filter(sprite => sprite.group !== 'walls' && !sprite.removed)
        .map(sprite => bodyBox(sprite)),
    };
  }

  // Only players can be airborne: patrollers and props would read as jumping
  // at every seam.
  airborne(sprite) {
    if (!this.enabled_ || !isPlayerGroup(sprite.group)) {
      return undefined;
    }
    return !isSupported(
      sprite,
      this.wallsThisFrame_(this.engine_.library),
      this.view_(),
      this.platformGravity_
    );
  }

  // Whether a player stands with its toes over a drop on the `direction`
  // side (1 right, -1 left).
  atEdge(sprite, direction) {
    if (!this.enabled_ || !isPlayerGroup(sprite.group)) {
      return undefined;
    }
    return isAtEdge(
      sprite,
      this.wallsThisFrame_(this.engine_.library),
      this.view_(),
      direction,
      this.platformGravity_
    );
  }

  // Just after the jump event fires, a player bursts from where it took
  // off: the event fires after the impulse has moved it.
  burstOrigins() {
    const p5 = this.engine_.p5Wrapper.p5;
    const justJumped =
      p5.frameCount - this.jumpEventFrame_ <= JUMP_EVENT_FRAMES &&
      p5.frameCount - this.jumpImpulseFrame_ <= JUMP_IMPULSE_FRAMES;
    return (justJumped && this.jumpStarts_) || undefined;
  }

  // The part of the world the camera shows, once a zoomed frame has drawn.
  visibleWorld() {
    return this.bubbleView_ || undefined;
  }

  view_() {
    const p5 = this.engine_.p5Wrapper.p5;
    return {width: p5.width, height: p5.height};
  }

  // Whether two sprites touch, where the platform feature has a rule for the
  // pair; undefined leaves the pair to the stock overlap test.
  spritesTouch(sprite, target) {
    if (!target?.position) {
      return undefined;
    }
    const spriteIsWall = sprite.group === 'walls';
    const targetIsWall = target.group === 'walls';
    if (spriteIsWall !== targetIsWall) {
      const wall = spriteIsWall ? sprite : target;
      const other = spriteIsWall ? target : sprite;
      // The stock test counts any overlap of the whole picture, which is
      // wider than the body, so it counts a corner brush. It misses a body
      // that rests on a block without overlapping it.
      if (touchesWall(this.measuredBox_(other), wall, this.gravityOf_(other))) {
        return true;
      }
      // In a platform scene sprites are stopped where their bodies meet a
      // block, so touchesWall alone decides. Outside one nothing stops a
      // sprite at a block, and the stock test decides when touchesWall says
      // no.
      return this.enabled_ ? false : undefined;
    }
    if (spriteIsWall || !this.enabled_) {
      return undefined;
    }
    return boxesOverlap(
      bodyBox(this.measuredBox_(sprite), this.gravityOf_(sprite)),
      bodyBox(this.measuredBox_(target), this.gravityOf_(target))
    );
  }

  // Whether the platform physics moves this sprite: a player, or a sprite a
  // behavior marked the last time the physics ran (see usePlatformBody).
  resolvesMovement_(sprite) {
    return isPlayerGroup(sprite.group) || this.prevBodies_.includes(sprite);
  }

  // The gravity that says which end of the picture a sprite's body is
  // anchored at.
  gravityOf_(sprite) {
    return isPlayerGroup(sprite.group)
      ? this.platformGravity_
      : this.prevBodies_.includes(sprite)
      ? this.bodyGravity_()
      : PLATFORM_GRAVITY;
  }

  // The sprite's box for a touch. A sprite the platform physics moves is
  // measured at the position the last frame's movement was resolved to:
  // while events run, its position holds this frame's movement, which is
  // not resolved yet and can be deep inside a block it will be pushed out
  // of.
  measuredBox_(sprite) {
    return {
      position:
        (this.resolvesMovement_(sprite) && sprite.__slab2Prev) ||
        sprite.position,
      width: sprite.width,
      height: sprite.height,
      scale: sprite.scale,
    };
  }

  /**
   * CoreLibrary's draw loop with the set-zoom camera folded in (platform
   * levels only; the stock loop runs elsewhere). Zoom is render-only: sprites
   * keep world coordinates and the physics keeps the canvas-sized world.
   *
   * p5.play activates its camera around the whole draw cycle (identity until
   * a set-zoom block runs). The pre-draw hook pushed last frame's transform,
   * so the loop re-pushes with this frame's values, splitting the frame into
   * a screen-space background pass (its own harder zoom and half-rate pan —
   * the parallax), a camera pass for world content (sprites and their speech
   * bubbles), and a screen-space HUD pass (variable bubbles, effects, title).
   */
  installZoomedDrawLoop_(library) {
    const feature = this;
    library.commands.executeDrawLoopAndCallbacks = function () {
      const p5 = this.p5;
      const camera = p5.camera;
      feature.cameraZoom_ = stepZoom(
        feature.cameraZoom_,
        feature.cameraZoomTarget_
      );
      const zoom = feature.cameraZoom_;
      // p5.play's own mouse translation ignores zoom. From last frame's
      // camera, as p5.play's own hook does.
      const mouse = worldPoint({x: p5.mouseX, y: p5.mouseY}, zoom, {
        x: camera.position.x,
        y: camera.position.y,
      });
      camera.mouseX = mouse.x;
      camera.mouseY = mouse.y;
      this.runBehaviors();
      this.runEvents();
      // Resolve before framing the shot: mid-fall the player is still inside
      // the platform it is about to land on, and framing that position paints
      // the scene a few pixels out for one frame.
      feature.resolvePlatformPhysics_();
      feature.physicsResolvedThisFrame_ = true;
      const player = this.getSpriteArray({group: PLAYER_GROUP})[0];
      const focus = cameraFocus(zoom, player ? player.position : null);
      // The first-frame picture (see the engine's captureFirstFrame) shows
      // the whole world: drawn at zoom 1, copied by the waiting callbacks
      // (synchronously), then painted over by the real frame below, so
      // nothing of it reaches the screen.
      feature.engine_.captureFrameIfDue(() =>
        feature.drawWorld_(this, 1, cameraFocus(1, null))
      );
      feature.drawWorld_(this, zoom, focus, collisionBoxesShown());
      this.drawVariableBubbles();
      if (!this.isPreviewFrame()) {
        this.foregroundEffects.forEach(effect => effect.func());
      }
      if (this.screenText.title || this.screenText.subtitle) {
        this.commands.drawTitle.apply(this);
      }
      this.commands.drawStoryLabText.apply(this);
    };
  }

  /** Background, sprites and speech bubbles through the camera, and the
      collision boxes if asked for. */
  drawWorld_(library, zoom, focus, withCollisionBoxes = false) {
    const {p5} = library;
    const {camera} = p5;
    camera.off();
    library.drawBackground(backgroundFrame(zoom, focus));
    camera.zoom = zoom;
    camera.position.x = focus.x;
    camera.position.y = focus.y;
    camera.on();
    p5.drawSprites();
    if (withCollisionBoxes) {
      this.drawCollisionBoxes_(library);
    }
    this.bubbleView_ = {
      x: focus.x - APP_WIDTH / (2 * zoom),
      y: focus.y - APP_HEIGHT / (2 * zoom),
      width: APP_WIDTH / zoom,
      height: APP_HEIGHT / zoom,
    };
    library.drawSpeechBubbles();
    camera.off();
  }

  drawCollisionBoxes_(library) {
    const {p5} = library;
    const sprites = Object.values(library.nativeSpriteMap).filter(
      sprite => sprite.group !== 'walls' && !sprite.removed
    );
    p5.push();
    p5.rectMode(p5.CENTER);
    p5.noStroke();
    collisionOverlayBoxes(
      sprites,
      this.wallsThisFrame_(library),
      sprite => this.gravityOf_(sprite),
      sprite => !this.resolvesMovement_(sprite)
    ).forEach(box => {
      p5.fill(...COLLISION_BOX_FILLS[box.kind][box.touching ? 1 : 0]);
      p5.rect(box.x, box.y, box.halfW * 2, box.halfH * 2);
    });
    p5.pop();
  }

  // Platformer physics for players and marked sprites (see
  // platformPhysics.ts for the rules), run immediately before every paint —
  // after p5's pre-phase velocity integration and after this frame's
  // behaviors/events have moved sprites.
  resolvePlatformPhysics_() {
    if (!this.enabled_ || !this.engine_.library || !this.engine_.p5Wrapper.p5) {
      return;
    }
    const p5 = this.engine_.p5Wrapper.p5;
    // Each sprite's position as this frame's movement left it, which the
    // resolver reconstructs the movement from.
    const snapshot = sprite => ({
      sprite,
      x: sprite.position.x,
      y: sprite.position.y,
    });
    const players = [];
    const bodies = [];
    Object.values(this.engine_.library.nativeSpriteMap).forEach(sprite => {
      // Consuming the one-frame mark: see usePlatformBody.
      const marked = sprite.__slab2Body;
      sprite.__slab2Body = false;
      if (isPlayerGroup(sprite.group)) {
        players.push(snapshot(sprite));
      } else if (marked) {
        bodies.push(snapshot(sprite));
      }
    });
    // A sprite whose mark stopped arriving (its behavior was removed) is an
    // ordinary sprite again: upright, and not carrying the resolver's last
    // fall speed.
    this.prevBodies_.forEach(sprite => {
      if (
        !sprite.removed &&
        !isPlayerGroup(sprite.group) &&
        !bodies.some(b => b.sprite === sprite)
      ) {
        sprite.mirrorY(1);
        sprite.velocity.y = 0;
      }
    });
    this.prevBodies_ = bodies.map(b => b.sprite);
    // Under upward gravity a sprite stands on the ceiling, so it is drawn
    // upside down — each list under its own gravity's sign. Drawing only:
    // the body the resolver measures is unchanged.
    players.forEach(({sprite}) =>
      sprite.mirrorY(this.platformGravity_ < 0 ? -1 : 1)
    );
    const bodyUpright = this.bodyGravity_() < 0 ? -1 : 1;
    bodies.forEach(({sprite}) => sprite.mirrorY(bodyUpright));
    // A sprite the resolver does not move is stopped where its body meets a
    // block, as the resolver stops the ones it moves. A sprite marked as
    // passing through walls this frame is left where its behavior put it.
    const walls = this.engine_.library.getSpriteArray({group: 'walls'});
    this.engine_.library.getSpriteArray({group: ''}).forEach(sprite => {
      const passing = sprite.__slab2PassWalls;
      sprite.__slab2PassWalls = false;
      if (!passing && !bodies.some(b => b.sprite === sprite)) {
        pushBodyOutOfWalls(sprite, walls);
      }
    });
    const view = {width: p5.width, height: p5.height};
    resolvePlatformPhysics(players, walls, view, this.platformGravity_);
    // When and where each player last stood on something, for the jump's
    // grace period. A player moving against gravity has jumped, so it does
    // not count as standing.
    const gravity = this.platformGravity_;
    players.forEach(({sprite}) => {
      if (
        gravity !== 0 &&
        sprite.velocity.y * gravity >= 0 &&
        isSupported(sprite, walls, view, gravity)
      ) {
        sprite.__slab2Footing = {frame: p5.frameCount, y: sprite.position.y};
      }
    });
    if (bodies.length) {
      resolvePlatformPhysics(bodies, walls, view, this.bodyGravity_());
    }
    // Both the requested and the resolved positions are known here, so this
    // is where the observer is fed. The arrow-key player is the one heard,
    // tracked and reported; player 2 only moves.
    const firstPlayers = players.filter(
      ({sprite}) => sprite.group === PLAYER_GROUP
    );
    this.observePlayer_(firstPlayers, walls, view);
    this.trackPlayerActions_(firstPlayers, walls, view);
    this.reportPlayerProgress_(firstPlayers, view);
  }

  trackPlayerActions_(players, walls, view) {
    if (!players.length) {
      this.playerActionTracker_.forget();
      this.playerActions_ = new Set();
      return;
    }
    const {sprite, x: requestedX, y: requestedY} = players[0];
    const animation = sprite.animation;
    this.playerActions_ = this.playerActionTracker_.observe(
      {
        sprite,
        requestedX,
        requestedY,
        gravity: this.platformGravity_,
        walls,
        view,
        jumpStarted:
          this.jumpImpulseFrame_ >= this.engine_.p5Wrapper.p5.frameCount - 1,
        animationFrame: animation ? animation.getFrame() : undefined,
        animationFrames: animation ? animation.getLastFrame() + 1 : undefined,
      },
      Date.now()
    );
  }

  reportPlayerProgress_(players, view) {
    if (!this.engine_.onPlayerProgress || !players.length) {
      return;
    }
    const player = players[0].sprite;
    const half = sprite => ({
      w: (sprite.width * sprite.scale) / 2,
      h: (sprite.height * sprite.scale) / 2,
    });
    const p = half(player);
    const touching = [];
    Object.values(this.engine_.library.nativeSpriteMap).forEach(sprite => {
      if (
        sprite.removed ||
        sprite.group === 'walls' ||
        isPlayerGroup(sprite.group)
      ) {
        return;
      }
      const s = half(sprite);
      if (
        Math.abs(sprite.position.x - player.position.x) < p.w + s.w &&
        Math.abs(sprite.position.y - player.position.y) < p.h + s.h
      ) {
        touching.push(sprite.getAnimationLabel());
      }
    });
    const feet = player.position.y + p.h;
    this.engine_.onPlayerProgress({
      touching,
      height: Math.max(0, Math.min(1, (view.height - feet) / view.height)),
      x: player.position.x,
      speed: player.speed,
    });
  }

  /** The audio's observer of the player, or null. */
  setPlayerObserver(observer) {
    this.playerObserver_?.forget();
    this.playerObserver_ = observer;
  }

  forgetPlayer_() {
    this.playerObserver_?.forget();
  }

  // Only the first player is observed; the controls move every player alike.
  observePlayer_(players, walls, view) {
    const observer = this.playerObserver_;
    if (!observer) {
      return;
    }
    if (!players.length) {
      observer.forget();
      return;
    }
    const {sprite, x: requestedX, y: requestedY} = players[0];
    observer.observe({
      sprite,
      requestedX,
      requestedY,
      gravity: this.platformGravity_,
      walls,
      view,
    });
  }

  // The walls, gathered once per frame — the footing commands ask several
  // times a frame (behaviors run per sprite). Keyed on the library too, so
  // a re-run's fresh library never reads the old scene's walls.
  wallsThisFrame_(library) {
    const p5 = this.engine_.p5Wrapper.p5;
    if (
      this.wallsCache_?.frame !== p5.frameCount ||
      this.wallsCache_.library !== library
    ) {
      this.wallsCache_ = {
        frame: p5.frameCount,
        library,
        walls: library.getSpriteArray({group: 'walls'}),
      };
    }
    return this.wallsCache_.walls;
  }

  // Marked sprites keep a little downward pull at zero gravity, so
  // patrollers still settle onto blocks while the player is steered about.
  bodyGravity_() {
    return this.platformGravity_ === 0
      ? PATROLLER_WEIGHTLESS_GRAVITY
      : this.platformGravity_;
  }

  notifyControlsChange_() {
    if (this.engine_.onControlsChange) {
      this.engine_.onControlsChange({
        platformer: this.enabled_,
        gravity: this.platformGravity_,
      });
    }
  }
}
