import * as BlocklyCore from 'blockly/core';

import BlocklyModeErrorHandler from '@cdo/apps/BlocklyModeErrorHandler';
import {injectErrorHandler} from '@cdo/apps/lib/util/javascriptMode';
import {APP_HEIGHT, APP_WIDTH} from '@cdo/apps/p5lab/constants';
import {
  isLoadFromSourceSettled,
  setRetainBlobsOnLoad,
  setStoreLoadedImagesAsObjectUrls,
} from '@cdo/apps/p5lab/redux/animationList';
import {getStore} from '@cdo/apps/redux';
import HttpClient from '@cdo/apps/util/HttpClient';

import SpriteLab from '../SpriteLab';

import {
  askAiChoice,
  askAiErrorMessage,
  askAiRefusal,
  askAiText,
  AskAiError,
} from './ai/text/askAi';
import {SPRITELAB2_HELPER_CODE} from './blockly/blockDefinitions';
import {burstBoxes} from './bursts';
import {
  backgroundFrame,
  cameraFocus,
  clampZoom,
  stepZoom,
  worldPoint,
} from './camera';
import {
  isMoving,
  jumpFrame,
  nextFacing,
  pickPose,
  poseFrame,
  poseStartTick,
  posesByImageName,
  teeterTicks,
} from './characterAnimations';
import {
  collisionBoxesShown,
  collisionOverlayBoxes,
  isCollisionBoxesShortcut,
  toggleCollisionBoxes,
} from './collisionOverlay';
import {
  animationNames,
  filterAnimationsToNames,
  loadedAnimations,
  trimAnimationListImages,
} from './imageTrim';
import {ParticleLayer} from './particles';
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
  bodyBox,
  bodiesTouch,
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
import {
  askAiAnswered,
  askAiFailed,
  askAiPending,
  clearAskAi,
  clearPrompt,
  showPrompt,
} from './redux/spriteLab2Redux';
import {
  asSoundEffect,
  playPreset,
  playSoundEffect,
  stopSoundEffects,
  synthPresetOf,
} from './soundEffects';
import {drawSpeechBubble} from './speechBubble';
import {
  cameraEyeSpan,
  DEFAULT_EYE_PX,
  drawCameraPair,
  drawMono,
  drawStereoPair,
  layerShifts,
  STEREO_GAP_PX,
} from './stereo';
import {cellSize, DEFAULT_SCENE_GRID_SIZE} from './world';

// A burst from the player starts at its take-off spot this many frames
// after the jump event fires: the handler runs on the interpreter's next
// tick, not inside the dispatch. The spot must come from an impulse this
// recent, or a jump the tracker saw without one would serve a stale spot.
const JUMP_EVENT_FRAMES = 4;
const JUMP_IMPULSE_FRAMES = 8;
const JUMP_CLEARANCE_SQUARES = 0.3;

// What a say bubble lasts (actionCommands spriteSay), so a title and a say
// started together go together.
const TITLE_SECONDS = 4;
const TITLE_TEXT_PX = 48;
const TITLE_STROKE_PX = 6;
// The outline keeps a pointed corner where the angle is about 39 degrees
// or wider. A sharper corner is cut flat, because its point would extend
// far past the letter.
const TITLE_MITER_LIMIT = 3;
const TITLE_MARGIN_PX = 16;

const NOOP = () => {};

// How long a run waits for the project's images before going ahead without
// the stragglers.
const IMAGE_LOAD_GRACE_MS = 10000;

// The three positions of the story position block. Sized so a left and a
// right character fit in one scene; y puts their feet near the ground line.
const STORY_LANE_X = {left: 100, center: 200, right: 300};
const STORY_LANE_Y = 270;
const STORY_LANE_SPRITE_SIZE = 210;

// Extra canvas density beyond the device pixel ratio: the canvas is 400
// logical px and the Playspace transform-scales it to ~900 CSS px on the
// Play tab, so stock density paints ~2x2 blocks per canvas pixel.
// Coordinates stay 400-based.
const CANVAS_DENSITY_FACTOR = 2;

// How long a restart quiets further restarts: long enough to see the scene
// run again before another collision can end it.
const RESTART_QUIET_MS = 1000;
// The inputEvents type a when-player hat registers.
const PLAYER_ACTION_EVENT = 'playerAction';
// The collision boxes overlay's colors, as [apart, touching] for each kind.
// A spriteTouchBody box is drawn as an outline, the others filled.
const COLLISION_BOX_COLORS = {
  wall: [
    [60, 140, 255, 90],
    [255, 60, 60, 150],
  ],
  body: [
    [60, 220, 120, 110],
    [255, 60, 60, 170],
  ],
  spriteTouchBody: [
    [60, 220, 120, 255],
    [255, 60, 60, 255],
  ],
};
// How much a platform scene dims its background, so the blocks and the
// player read against it: the alpha of a black fill over it.
const PLATFORM_BACKGROUND_DIM = 0.25;

/**
 * Stand-in for the StudioApp singleton: exactly the members the classic
 * engine touches (see P5Lab execute()/initInterpreter()). getCode is the
 * program-injection seam; hideSource/editCode/editor keep the interpreter off
 * the nonexistent droplet/ace editor; the hasUnwanted... and clearAndAttach...
 * stubs let the inherited execute() run unchanged.
 */
function makeStudioAppStub(engine) {
  return {
    libraries: {},
    getCode: () => engine.userCode || '',
    isUsingBlockly: () => true,
    // Force the interpreter down its no-editor code path (we have no ace/droplet
    // editor to highlight).
    hideSource: true,
    editCode: false,
    editor: undefined,
    share: false,
    hasContainedLevels: false,
    clearAndAttachRuntimeAnnotations: NOOP,
    hasUnwantedExtraTopBlocks: () => false,
    hasDuplicateVariablesInForLoops: () => false,
    displayWorkspaceAlert: NOOP,
    closeAlert: NOOP,
    setCheckForEmptyBlocks: NOOP,
    toggleRunReset: NOOP,
    onResize: NOOP,
  };
}

// The engine's reset path calls into mobileControls; there's no dpad DOM here.
const NOOP_MOBILE_CONTROLS = {init: NOOP, update: NOOP, reset: NOOP};

/**
 * Adapts the classic Sprite Lab p5.play engine for use inside a Lab2 React view.
 * Owns no Blockly workspace and no StudioApp; the caller compiles the workspace
 * to JS and feeds it via run(code).
 */

export default class SpriteLab2Engine extends SpriteLab {
  constructor(defaultAnimations) {
    super(defaultAnimations);
    // Loaded images live as object URLs, not heap-resident base64 strings
    // (legacy labs keep dataURIs for Piskel).
    setStoreLoadedImagesAsObjectUrls(true);
    // This lab saves images through its own asset uploads, so loaded
    // animations don't keep their Blobs (legacy needs them for
    // cloneAnimation).
    setRetainBlobsOnLoad(false);
    this.onCollisionBoxesKey_ = event => {
      if (isCollisionBoxesShortcut(event) && !event.repeat) {
        toggleCollisionBoxes();
      }
    };
    window.addEventListener('keydown', this.onCollisionBoxesKey_);
    // captureFirstFrame() callbacks, called with the canvas as the first
    // frame of the next run is drawn (see onP5Setup and the draw loops).
    this.frameCaptureWaiters_ = [];
    this.frameCaptureArmed_ = false;
    // Side-by-side stereo output (setStereoOutput): the display canvas, the
    // eye offset and the two layers each frame is split into.
    this.stereo_ = null;
    // A frame being drawn for a capture is drawn whole, not split.
    this.capturing_ = false;
    // A preview run draws its first frame and holds there: the clock and
    // the loop stop, so the frame shows what the program sets up and no
    // event fires until Play.
    this.holdFirstFrame_ = false;
    this.held_ = false;
    this.firstFrameDue_ = false;
    this.isBlockly = true;
    this.studioApp_ = makeStudioAppStub(this);
    this.mobileControls = NOOP_MOBILE_CONTROLS;
    this.showMobileControls = NOOP;
    this.debuggerEnabled = false;
    this.userCode = '';
    // Image names the current program's compile registered
    // (imageReferences.ts): the preload's scope. Null — a program set
    // without a collected compile — preloads everything rather than guess.
    this.referencedImages = null;
    // Scene-jump handlers, set by the view (it compiles the target and
    // re-runs).
    this.onGoToScene = null;
    this.onRestartScene = null;
    this.onPlayMusic = null;
    // (text) when a sprite starts saying or thinking something new.
    this.onSpeech = null;
    // ({touching: image names, height: 0 floor to 1 top}) each frame a
    // player exists.
    this.onPlayerProgress = null;
    // Which on-screen controls fit the running scene: fires on every run
    // and on each set-gravity block, with {platformer, gravity}.
    this.onControlsChange = null;
    // When the last restart fired, for the quiet window above.
    this.lastRestartAt_ = 0;
    // null while no audio is listening.
    this.playerObserver_ = null;
    // Jump lifecycle for the view's cover/fade: start fires with the block,
    // land when the target scene runs, cancel on abort.
    this.onSceneJumpStart = null;
    this.onSceneJumpLand = null;
    this.onSceneJumpCancel = null;
    // Decoded images, reused by name across re-runs; handed to each p5
    // wrapper as its cache.
    this.preloads_ = {};
    // Guards against overlapping execute() calls (see runProgram/onP5Setup).
    this.executeInFlight_ = false;
    this.executeStartedAt_ = 0;
    // Set by destroy(): a rerun queued before the view left this engine
    // behind must not start a program in it.
    this.destroyed_ = false;
    this.rerunAfterExecute_ = false;
    this.runId_ = 0;
    this.aiSetters_ = new Map();
    this.aiPending_ = new Set();
    // True from a jump trigger until the target runs; repeat triggers are
    // ignored meanwhile.
    this.sceneJumpInFlight_ = false;
    // Set when the zoomed draw loop has already resolved this frame.
    this.physicsResolvedThisFrame_ = false;
    // The walls, gathered once per frame (see wallsThisFrame_).
    this.wallsCache_ = null;
    // Last frame's platform bodies, so a sprite whose mark stops arriving
    // is restored to an ordinary sprite (see resolvePlatformPhysics_).
    this.prevBodies_ = [];
    // Settles a pending image-grace wait (see
    // whenAnimationsAreReadyOrGivenUp_).
    this.imageWaitCancel_ = null;
    // Unsubscribes the watch that re-runs once the images still loading at
    // a give-up have settled (see onImageLoadGiveUp_).
    this.lateImagesUnsubscribe_ = null;
    // True while nobody can see the playspace (see setDrawPaused).
    this.drawPaused_ = false;
    // The weather and the bursts in flight, drawn inside the paint.
    this.particles_ = new ParticleLayer();
    // Where each player stood as its last jump impulse was applied, the
    // frame of that impulse, and the frame the jump event last fired (see
    // burstParticles).
    this.jumpStarts_ = null;
    this.jumpImpulseFrame_ = -Infinity;
    this.jumpEventFrame_ = -Infinity;
    // The show-title block's text and when it goes, in unpaused seconds.
    this.title_ = null;
  }

  /** The title across the middle of the view, over everything, until its
      time is up; not on the preview frame, as speech bubbles are not. */
  drawTitle_(library) {
    const title = this.title_;
    if (!title || library.isPreviewFrame()) {
      return;
    }
    if (library.getUnpausedWorldTime() >= title.until) {
      this.title_ = null;
      return;
    }
    const p5 = library.p5;
    p5.push();
    p5.textAlign(p5.CENTER, p5.CENTER);
    p5.textStyle(p5.BOLD);
    p5.textSize(TITLE_TEXT_PX);
    p5.stroke('white');
    p5.strokeWeight(TITLE_STROKE_PX);
    p5.strokeJoin(p5.MITER);
    p5.drawingContext.miterLimit = TITLE_MITER_LIMIT;
    p5.fill('black');
    p5.text(
      title.text,
      TITLE_MARGIN_PX,
      0,
      APP_WIDTH - 2 * TITLE_MARGIN_PX,
      APP_HEIGHT
    );
    p5.pop();
  }

  /** The burst block: particles from each sprite the argument names. Just
      after the jump event fires, a player bursts from where it took off:
      the event fires after the impulse has moved it. */
  burstParticles(count, look, spriteArg) {
    const view = this.particleView_();
    if (view) {
      const p5 = this.p5Wrapper.p5;
      const justJumped =
        p5.frameCount - this.jumpEventFrame_ <= JUMP_EVENT_FRAMES &&
        p5.frameCount - this.jumpImpulseFrame_ <= JUMP_IMPULSE_FRAMES;
      this.particles_.burst(
        p5,
        look,
        count,
        burstBoxes(
          this.library.getSpriteArray(spriteArg),
          justJumped ? this.jumpStarts_ : null
        ),
        view
      );
    }
  }

  // The world the particles fly through: its size and gravity; null before
  // the canvas is up.
  particleView_() {
    const p5 = this.p5Wrapper.p5;
    if (!p5 || !this.library) {
      return null;
    }
    return {
      width: p5.width,
      height: p5.height,
      gravity: this.usesPlatformPhysics_
        ? this.platformGravity_
        : PLATFORM_GRAVITY,
    };
  }

  // What the weather lands on this frame, on top of the view: the tiles,
  // and every other sprite as a body.
  weatherScene_(view) {
    const bodies = Object.values(this.library.nativeSpriteMap)
      .filter(sprite => sprite.group !== 'walls' && !sprite.removed)
      .map(sprite => bodyBox(sprite));
    return {
      ...view,
      walls: this.wallsThisFrame_(this.library).map(wallBox),
      bodies,
    };
  }

  // Runs inside the paint, after the sprites, so in a platform scene the
  // particles are in world space under the camera.
  stepAndDrawParticles_() {
    const view = this.particleView_();
    if (view) {
      this.particles_.stepAndDraw(this.p5Wrapper.p5, view, v =>
        this.weatherScene_(v)
      );
    }
  }

  /**
   * Freeze or resume the engine while nobody can see the playspace: the
   * draw loop stops (frame-based timing freezes with it), and the wall
   * clock that CoreLibrary's timers and at-time events read stops
   * accruing.
   * Without this the engine kept painting a hidden canvas at full rate,
   * and a game left on another tab ran its events unseen.
   */
  setDrawPaused(paused) {
    this.drawPaused_ = !!paused;
    this.applyDrawPaused_();
  }

  // Also reasserted after a rerun: a rerun builds a fresh library (whose
  // pause clock starts at zero) and turns the loop back on.
  applyDrawPaused_() {
    if (!this.p5Wrapper?.p5) {
      return;
    }
    const now = new Date().getTime();
    if (this.drawPaused_ || this.held_) {
      if (this.library && !this.library.currentPauseStartTime) {
        this.library.startPause(now);
      }
      this.p5Wrapper.setLoop(false);
    } else {
      this.library?.endPause(now);
      this.p5Wrapper.setLoop(true);
      // setLoop only marks the flag; a draw loop stopped mid-run restarts
      // only from p5.loop(), safe once setup has run.
      if (this.p5Wrapper.p5?._setupDone) {
        this.p5Wrapper.p5.loop();
      }
    }
  }

  /**
   * @override
   * Adds the scene-jump commands (exposed as interpreter globals). A fresh
   * library per (re)run is also what clears background/input events between
   * scenes.
   */
  createLibrary(args) {
    const library = super.createLibrary(args);
    const engine = this;
    // Fixed for the run: the scene type is set before the run begins.
    const dimBackground = this.usesPlatformPhysics_;
    // Lab2's generated backgrounds (1024px) outresolve the canvas, unlike
    // classic's ~400px library art: resize once to the canvas's physical
    // resolution instead of CoreLibrary's logical 400. A frame (from the
    // zoomed platform draw loop) draws into that rectangle instead, straight
    // from the stored resolution — a zoomed-in view needs the extra pixels a
    // one-time downsize would destroy. A platform scene then dims the
    // background with one translucent fill, before the sprites draw.
    library.drawBackground = function (frame) {
      if (typeof this.background === 'string') {
        this.p5.background(this.background);
      } else {
        this.p5.background('white');
      }
      if (typeof this.background !== 'object') {
        return;
      }
      if (frame) {
        this.p5.image(
          this.background,
          frame.x,
          frame.y,
          frame.size,
          frame.size
        );
      } else {
        const size = APP_WIDTH * (this.p5._pixelDensity || 1);
        let buffer = this.background._displayBuffer;
        if (!buffer || buffer.width !== size || buffer.height !== size) {
          // A copy sized to the canvas backing: the shared preloaded image is
          // never mutated (a resize in place changed it for every other
          // consumer), and the unzoomed draw stays a same-size copy, which
          // machines without GPU acceleration need to stay cheap.
          buffer = this.background.get();
          buffer.resize(size, size);
          this.background._displayBuffer = buffer;
        }
        this.p5.image(buffer, 0, 0, APP_WIDTH, APP_HEIGHT);
      }
      if (dimBackground) {
        this.p5.push();
        this.p5.noStroke();
        this.p5.fill(0, 0, 0, 255 * PLATFORM_BACKGROUND_DIM);
        this.p5.rect(0, 0, APP_WIDTH, APP_HEIGHT);
        this.p5.pop();
      }
      engine.splitBackgroundLayer_(this.p5);
    };
    // A costume name the scene-scoped preload never saw (one built
    // dynamically at runtime) decodes on demand: the sprite changes costume
    // when the decode lands, instead of p5.play throwing on the missing
    // label.
    const baseSetAnimation = library.commands.setAnimation;
    library.commands.setAnimation = function (spriteArg, animation) {
      if (engine.p5Wrapper.preloadedSprites?.[animation]) {
        return baseSetAnimation.call(this, spriteArg, animation);
      }
      engine.decodeAnimationOnDemand_(animation).then(found => {
        if (found) {
          baseSetAnimation.call(this, spriteArg, animation);
        }
      });
    };
    // Backgrounds are scene-scoped like costumes, so the same escape hatch:
    // a cold name applies when its decode lands instead of silently no-oping.
    const baseSetBackgroundImageAs = library.commands.setBackgroundImageAs;
    library.commands.setBackgroundImageAs = function (imageName) {
      if (engine.p5Wrapper.preloadedSprites?.[imageName]) {
        return baseSetBackgroundImageAs.call(this, imageName);
      }
      engine.decodeAnimationOnDemand_(imageName).then(found => {
        if (found) {
          baseSetBackgroundImageAs.call(this, imageName);
        }
      });
    };
    if (this.usesPlatformPhysics_) {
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
    this.particles_.reset();
    this.jumpStarts_ = null;
    this.jumpImpulseFrame_ = -Infinity;
    this.jumpEventFrame_ = -Infinity;
    library.commands.setWeather = kind => this.particles_.setWeather(kind);
    library.commands.burstParticles = (count, look, spriteArg) =>
      this.burstParticles(count, look, spriteArg);
    this.title_ = null;
    library.commands.showTitle = text => {
      this.title_ = {
        text: String(text),
        until: library.getUnpausedWorldTime() + TITLE_SECONDS,
      };
    };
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
    // Not reset per run: a restart re-runs the program, and zeroing this here
    // would let the next frame restart again immediately.
    this.lastRestartAt_ = this.lastRestartAt_ || 0;
    library.commands.setCameraZoom = value => {
      this.cameraZoomTarget_ = clampZoom(Number(value));
    };
    if (this.usesPlatformPhysics_) {
      this.installZoomedDrawLoop_(library);
    }
    // Wraps whichever draw loop the scene uses, so a captured frame is a
    // finished one: every pass drawn, nothing overdrawn. The platform loop
    // takes its own picture (at zoom 1) and clears the flag first.
    const drawLoop = library.commands.executeDrawLoopAndCallbacks;
    library.commands.executeDrawLoopAndCallbacks = function () {
      drawLoop.apply(this, arguments);
      engine.drawTitle_(this);
      engine.composeStereoFrame_(this.p5);
      if (engine.frameCaptureArmed_) {
        engine.frameCaptureArmed_ = false;
        engine.settleFrameCaptures_(this.p5.canvas);
      }
      if (engine.firstFrameDue_) {
        engine.firstFrameDue_ = false;
        if (engine.holdFirstFrame_) {
          engine.held_ = true;
          engine.applyDrawPaused_();
        }
      }
    };
    // Story lanes: placement by name instead of coordinates, sized so two
    // characters share a scene; the right-lane character faces its partner
    // (generated art faces right natively).
    library.commands.makeSpriteAtPosition = (animation, position) => {
      const x = STORY_LANE_X[position] ?? STORY_LANE_X.center;
      const id = library.addSprite({
        animation,
        location: {x, y: STORY_LANE_Y},
        scale: STORY_LANE_SPRITE_SIZE,
      });
      // The right lane faces the others. A still picture is mirrored here;
      // an animated character starts its poses facing left instead
      // (updateCharacterAnimations_ sets the mirror every frame).
      if (position === 'right' && id !== undefined) {
        library.getSpriteArray({id}).forEach(sprite => {
          sprite.mirrorX(-1);
          sprite.startFacing = 'left';
        });
      }
      return id;
    };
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
      if (!this.usesPlatformPhysics_) {
        return true;
      }
      const p5 = this.p5Wrapper.p5;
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
      const p5 = this.p5Wrapper.p5;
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
    const playSoundFile = library.commands.playSound;
    library.commands.playSound = function (url) {
      const preset = synthPresetOf(url);
      if (preset) {
        library.soundLog.push(url);
        playPreset(preset);
        return;
      }
      return playSoundFile.call(this, url);
    };
    library.commands.playSoundEffect = (wave, pitch, length, pattern) => {
      const effect = asSoundEffect(wave, pitch, length, pattern);
      if (effect) {
        playSoundEffect(effect);
      }
    };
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
      if (fires && inputEvent.args.action === 'jump' && this.p5Wrapper.p5) {
        this.jumpEventFrame_ = this.p5Wrapper.p5.frameCount;
      }
      return fires ? [{}] : [];
    };
    // The say and think bubbles, drawn this lab's way (speechBubble.ts),
    // inside the part of the world the camera shows.
    library.drawSpeechBubble = (text, spriteX, spriteY, bubbleType) =>
      drawSpeechBubble(
        library.p5,
        text,
        spriteX,
        spriteY,
        bubbleType,
        this.bubbleView_ || undefined
      );
    // A say block in a repeating event re-adds its bubble every frame, so
    // only a change in what the sprite says is reported.
    const addSpeechBubble = library.addSpeechBubble;
    library.addSpeechBubble = function (sprite, text) {
      const repeated = this.speechBubbles.some(
        bubble => bubble.sprite === sprite && bubble.text === text
      );
      const id = addSpeechBubble.apply(this, arguments);
      if (!repeated && engine.onSpeech) {
        engine.onSpeech(String(text));
      }
      return id;
    };
    library.commands.playMusic = channelId => {
      if (channelId && this.onPlayMusic) {
        this.onPlayMusic(String(channelId));
      }
    };
    // p5.play throws on an unknown costume name and the interpreter stops
    // there; skip the block instead and say so once.
    const knownCostume = name =>
      !!(library.p5._predefinedSpriteAnimations || {})[name];
    const missing = new Set();
    const warnMissing = name => {
      if (!missing.has(name)) {
        missing.add(name);
        console.warn(
          name
            ? `SpriteLab2: no image named ${JSON.stringify(
                name
              )} in this project; the block asking for it does nothing.`
            : 'SpriteLab2: a block has no image chosen; it does nothing.'
        );
      }
    };
    const addSprite = library.addSprite.bind(library);
    library.addSprite = opts => {
      if (opts && opts.animation && !knownCostume(opts.animation)) {
        warnMissing(opts.animation);
        return null;
      }
      const id = addSprite(opts);
      const sprite = id === undefined ? null : library.nativeSpriteMap[id];
      if (sprite) {
        // The "when touches" block calls sprite.overlap.
        const overlap = sprite.overlap.bind(sprite);
        sprite.overlap = (target, callback) => {
          const touching = this.platformTouch_(sprite, target);
          if (touching === undefined) {
            return overlap(target, callback);
          }
          if (touching && callback) {
            callback(sprite, target);
          }
          return touching;
        };
      }
      return id;
    };
    const setAnimation = library.commands.setAnimation;
    library.commands.setAnimation = function (spriteArg, animation) {
      if (!knownCostume(animation)) {
        warnMissing(animation);
        return;
      }
      return setAnimation.call(this, spriteArg, animation);
    };
    library.commands.goToScene = sceneId => {
      this.triggerSceneJump_(this.onGoToScene, String(sceneId));
    };
    // The quiet window keeps a condition that still holds on the next frame
    // from restarting at frame rate.
    library.commands.restartScene = () => {
      if (Date.now() - this.lastRestartAt_ < RESTART_QUIET_MS) {
        return;
      }
      this.triggerSceneJump_(
        this.onRestartScene &&
          (() => {
            this.lastRestartAt_ = Date.now();
            this.onRestartScene();
          })
      );
    };
    getStore().dispatch(clearPrompt());
    const toChoices = (...values) =>
      values
        .filter(choice => choice !== undefined && choice !== null)
        .map(String)
        .filter(choice => choice !== '');
    const promptUser = (promptText, variableName, setterCallback, choices) => {
      library.registerPrompt(promptText, variableName, setterCallback);
      // Last prompt always wins, so we only ever have 1 active prompt unlike legacy.
      library.numActivePrompts = 1;
      getStore().dispatch(
        showPrompt({
          promptText: String(promptText ?? ''),
          variableName,
          choices,
        })
      );
    };
    library.commands.setPrompt = (promptText, variableName, setterCallback) =>
      promptUser(promptText, variableName, setterCallback);
    library.commands.setPromptWithChoices = (
      promptText,
      variableName,
      choice1,
      choice2,
      choice3,
      setterCallback
    ) => {
      const choices = toChoices(choice1, choice2, choice3);
      promptUser(
        promptText,
        variableName,
        setterCallback,
        choices.length ? choices : undefined
      );
    };
    const runId = ++this.runId_;
    this.aiSetters_ = new Map();
    // One request per variable at a time, to avoid a flood of requests at once.
    const pending = (this.aiPending_ = new Set());
    getStore().dispatch(clearAskAi());
    const isCurrentRun = () => !this.destroyed_ && runId === this.runId_;
    // Once per run, not on every pass of a block in a loop.
    let refusalShown = false;
    const canAskAi = () => {
      const refusal = askAiRefusal(getStore().getState().currentUser);
      if (refusal && !refusalShown) {
        refusalShown = true;
        getStore().dispatch(askAiFailed(refusal));
      }
      return !refusal;
    };
    let systemPrompt = '';
    library.commands.setSystemPrompt = promptText => {
      if (canAskAi()) {
        systemPrompt = String(promptText ?? '');
      }
    };
    const askAi = (variableName, setterCallback, request) => {
      if (pending.has(variableName) || !canAskAi()) {
        return;
      }
      pending.add(variableName);
      this.registerAiAnswer_(library, variableName, setterCallback);
      getStore().dispatch(askAiPending());
      request()
        .then(
          text => {
            if (!isCurrentRun()) {
              return;
            }
            this.deliverAiAnswer_(library, variableName, text);
          },
          error => {
            if (!isCurrentRun()) {
              return;
            }
            getStore().dispatch(askAiFailed(askAiErrorMessage(error)));
            console.warn(
              error instanceof AskAiError
                ? `SpriteLab2: ${error.message}.`
                : `SpriteLab2: the ask AI block got no answer (${error.message}).`
            );
          }
        )
        .finally(() => {
          pending.delete(variableName);
          if (!pending.size && isCurrentRun()) {
            getStore().dispatch(askAiAnswered());
          }
        });
    };
    library.commands.askAI = (promptText, variableName, setterCallback) =>
      askAi(variableName, setterCallback, () =>
        askAiText(String(promptText ?? ''), systemPrompt)
      );
    library.commands.askAIWithChoices = (
      promptText,
      variableName,
      choice1,
      choice2,
      choice3,
      setterCallback
    ) => {
      const question = String(promptText ?? '');
      const choices = toChoices(choice1, choice2, choice3);
      askAi(variableName, setterCallback, () =>
        choices.length
          ? askAiChoice(question, choices, systemPrompt)
          : askAiText(question, systemPrompt)
      );
    };
    return library;
  }

  registerAiAnswer_(library, variableName, setterCallback) {
    if (!variableName) {
      return;
    }
    if (library.promptVars[variableName] === undefined) {
      library.promptVars[variableName] = null;
    }
    this.aiSetters_.set(variableName, setterCallback);
  }

  deliverAiAnswer_(library, variableName, text) {
    library.promptVars[variableName] = text;
    this.aiSetters_.get(variableName)?.(text);
    library.userInputEventCallbacks[variableName]?.userCallbacks.forEach(
      callback => callback()
    );
  }

  onPromptAnswer(variableName, value) {
    getStore().dispatch(clearPrompt());
    this.library?.onPromptAnswer(variableName, value);
  }

  // Off the interpreter's step: the handler tears down the interpreter this
  // command runs in. No handler (an engine with no view wired) starts nothing.
  triggerSceneJump_(handler, ...args) {
    if (!handler) {
      return;
    }
    setTimeout(() => {
      if (!this.destroyed_ && this.beginSceneJump_()) {
        handler(...args);
      }
    }, 0);
  }

  /**
   * Freeze the interpreted program until the new scene runs, so a "when
   * touching"-style trigger can't re-fire the jump every frame while the
   * target loads; draw keeps rendering the last frame under the fade.
   * Returns false if a jump is already in flight.
   */
  beginSceneJump_() {
    if (this.sceneJumpInFlight_) {
      return false;
    }
    this.sceneJumpInFlight_ = true;
    this.stopTickTimer();
    if (this.onSceneJumpStart) {
      this.onSceneJumpStart();
    }
    return true;
  }

  /**
   * A triggered jump can't complete (unknown scene, failed fetch); resume the
   * old scene. No-op when no jump is in flight.
   */
  cancelSceneJump() {
    if (!this.sceneJumpInFlight_) {
      return;
    }
    this.sceneJumpInFlight_ = false;
    if (this.p5Wrapper.p5 && !this.isTickTimerRunning()) {
      this.startTickTimer();
    }
    if (this.onSceneJumpCancel) {
      this.onSceneJumpCancel();
    }
  }

  /**
   * P5Lab.init() minus the StudioApp/project harness: level config, helper
   * libraries, p5 wiring.
   * @param {object} levelProperties
   * @returns {Promise}
   */
  async initForLevel(levelProperties = {}) {
    const avatarUrl = this.getAvatarUrl(levelProperties.instructionsIcon);
    this.skin = {
      smallStaticAvatar: avatarUrl,
      staticAvatar: avatarUrl,
      winAvatar: avatarUrl,
      failureAvatar: avatarUrl,
    };

    const helperLibraries = levelProperties.helperLibraries || [
      'NativeSpriteLab',
    ];
    // zGameDev is the level's opt-in to the engine's platform physics
    // (platformPhysics.ts); no library loads for it.
    this.usesPlatformPhysics_ = usesPlatformPhysics(helperLibraries);
    this.level = {
      helperLibraries: helperLibraries.filter(name => name !== 'zGameDev'),
      softButtons: [],
      // So the lab-owned blocks' helperCode is prepended like pool blocks'.
      sharedBlocks: [
        ...(levelProperties.sharedBlocks || []),
        ...SPRITELAB2_HELPER_CODE,
      ],
      customHelperLibrary: levelProperties.customHelperLibrary,
    };

    injectErrorHandler(
      new BlocklyModeErrorHandler(() => this.JSInterpreter, null)
    );

    this.p5Wrapper.init({
      gameLab: this,
      onExecutionStarting: this.onP5ExecutionStarting.bind(this),
      onPreload: this.onP5Preload.bind(this),
      onSetup: this.onP5Setup.bind(this),
      onDraw: this.onP5Draw.bind(this),
      spritelab: true,
    });

    await this.loadHelperLibraries(this.level.helperLibraries);
  }

  // Replicates StudioApp.loadLibrary_: source text stashed where
  // initInterpreter expects it.
  async loadHelperLibraries(names) {
    await Promise.all(
      (names || []).map(async name => {
        if (this.studioApp_.libraries[name]) {
          return;
        }
        const response = await HttpClient.get('/libraries/' + name);
        this.studioApp_.libraries[name] = await response.text();
      })
    );
  }

  setCode(code, referencedImages) {
    this.userCode = code || '';
    this.referencedImages = referencedImages || null;
  }

  notifyControlsChange_() {
    if (this.onControlsChange) {
      this.onControlsChange({
        platformer: this.usesPlatformPhysics_,
        gravity: this.platformGravity_,
      });
    }
  }

  /** Run the given compiled JS program from scratch (creates/recreates p5). */
  run(code, referencedImages) {
    if (code !== undefined) {
      this.setCode(code, referencedImages);
    }
    this.execute();
  }

  /**
   * Set the program and (re)run it as a live preview. First run creates p5
   * via execute(); after that it re-runs inside the existing p5 — recreating
   * p5 per edit flickers and races its own async preload callbacks.
   */
  runProgram(code, referencedImages, {holdFirstFrame = false} = {}) {
    if (this.destroyed_) {
      return;
    }
    this.holdFirstFrame_ = holdFirstFrame;
    if (code !== undefined) {
      this.setCode(code, referencedImages);
    }
    // A second execute() while the first's preload is pending crashes the
    // interpreter (getScope); defer and re-run with the latest code after.
    // The timestamp keeps an aborted run from wedging the engine.
    if (this.executeInFlight_ && Date.now() - this.executeStartedAt_ < 15000) {
      this.rerunAfterExecute_ = true;
      return;
    }
    if (this.p5Wrapper.p5 && !this.p5Wrapper.p5decrementPreload) {
      this.rerun();
    } else {
      this.executeInFlight_ = true;
      this.executeStartedAt_ = Date.now();
      this.execute();
    }
  }

  /**
   * @override
   * The base method reads the generator's nameDB_, which only exists after a
   * first init/workspaceToCode; if the engine's first run beats the Code tab
   * to compiling, it crashes and the playspace stays blank. Init the name DB
   * on a throwaway workspace first.
   */
  initInterpreter(attachDebugger) {
    if (!Blockly.JavaScript.nameDB_) {
      const scratch = new BlocklyCore.Workspace();
      try {
        Blockly.JavaScript.init(scratch);
      } finally {
        scratch.dispose();
      }
    }
    super.initInterpreter(attachDebugger);
  }

  /**
   * @override
   * p5's async preload can complete after a teardown left the interpreter
   * non-runnable; executing then crashes in getScope — skip. (runProgram
   * prevents overlap; this is the backstop.)
   */
  onP5Setup() {
    const interpreterRunnable =
      !this.JSInterpreter ||
      (this.JSInterpreter.initialized() &&
        this.JSInterpreter.interpreter.stateStack);
    if (!interpreterRunnable) {
      this.executeInFlight_ = false;
      return;
    }
    super.onP5Setup();
    // A run has begun: the next frame drawn is its first.
    this.frameCaptureArmed_ = this.frameCaptureWaiters_.length > 0;
    this.firstFrameDue_ = true;
    this.held_ = false;
    const p5 = this.p5Wrapper.p5;
    const density = Math.ceil(
      CANVAS_DENSITY_FACTOR * (window.devicePixelRatio || 1)
    );
    if (p5 && p5._renderer && p5.pixelDensity() !== density) {
      p5.pixelDensity(density);
    }
    this.executeInFlight_ = false;
    if (this.rerunAfterExecute_) {
      this.rerunAfterExecute_ = false;
      this.rerun();
    }
  }

  /**
   * Re-run the current program inside the existing p5. Serialized through a
   * queue so overlapping re-runs can't interleave across the preload await.
   */
  rerun() {
    this.rerunQueue_ = (this.rerunQueue_ || Promise.resolve()).then(() =>
      this.doRerun_()
    );
    return this.rerunQueue_;
  }

  async doRerun_() {
    if (this.destroyed_) {
      return;
    }
    stopSoundEffects();
    const p5 = this.p5Wrapper.p5;
    if (!p5) {
      this.execute();
      return;
    }
    // Preload images added since the initial execute() — the costume/
    // background commands silently no-op on unknown names. Already-loaded
    // entries are skipped and trims are cached, so re-runs are cheap.
    await this.preloadTrimmedImages_(getStore().getState().animationList);
    p5.allSprites.removeSprites();
    // removeSprites destroyed the edge sprites too; clear the handle so the
    // next edgesCollide/edgesDisplace recreates them instead of colliding
    // against dead sprites.
    p5.edges = undefined;
    if (this.JSInterpreter) {
      this.JSInterpreter.deinitialize();
    }
    this.initInterpreter(false /* attachDebugger */);
    // p5 is reused across re-runs, so re-baseline the world clock — without
    // this, "at time N" events never fire again after the first run.
    if (this.library?.commands?.resetTimer) {
      this.library.commands.resetTimer.call(this.library);
    }
    // Clear the jump gate BEFORE onP5Setup: the new scene's "when run" may
    // legitimately trigger the next jump.
    const jumpLanded = this.sceneJumpInFlight_;
    this.sceneJumpInFlight_ = false;
    this.onP5Setup();
    this.p5Wrapper.setLoop(true);
    this.applyDrawPaused_();
    // Stay frozen if "when run" already triggered the next jump.
    if (!this.sceneJumpInFlight_ && !this.isTickTimerRunning()) {
      this.startTickTimer();
    }
    if (jumpLanded && this.onSceneJumpLand) {
      this.onSceneJumpLand();
    }
  }

  /** Stop execution. */
  resetRuntime() {
    this.reset();
  }

  destroy() {
    this.destroyed_ = true;
    window.removeEventListener('keydown', this.onCollisionBoxesKey_);
    stopSoundEffects();
    this.reset();
    getStore().dispatch(clearPrompt());
    getStore().dispatch(clearAskAi());
    this.stopTickTimer();
    this.imageWaitCancel_?.();
    this.clearLateImagesWatch_();
    this.frameCaptureArmed_ = false;
    this.settleFrameCaptures_(null);
    this.stereo_ = null;
  }

  /**
   * Mirror every frame onto `canvas` as a side-by-side stereo pair (null
   * stops). `eye` and `mode` are the fields of StereoSettings in
   * stereo.ts.
   */
  setStereoOutput(canvas, eye, mode = 'layers') {
    this.stereo_ = canvas
      ? {
          canvas,
          eye,
          mode,
          layers: {
            background: document.createElement('canvas'),
            foreground: document.createElement('canvas'),
          },
          // 'camera' mode: each eye's picture of the world, and where each
          // eye's camera looked this frame (null for a frame drawn without
          // the camera).
          eyes: [
            document.createElement('canvas'),
            document.createElement('canvas'),
          ],
          eyeFrame: null,
        }
      : null;
  }

  // The canvas copied into the layer, at the canvas's backing size.
  copyLayer_(layer, canvas) {
    if (layer.width !== canvas.width || layer.height !== canvas.height) {
      layer.width = canvas.width;
      layer.height = canvas.height;
    }
    const context = layer.getContext('2d');
    context.clearRect(0, 0, layer.width, layer.height);
    context.drawImage(canvas, 0, 0);
  }

  // The background pass just drew: keep it as the far layer and clear the
  // canvas, so what draws next lands on a layer of its own.
  splitBackgroundLayer_(p5) {
    if (!this.stereo_ || this.capturing_ || this.stereo_.eyeFrame) {
      return;
    }
    this.copyLayer_(this.stereo_.layers.background, p5.canvas);
    p5.clear();
  }

  // The frame is drawn: keep the near layer, draw the pair, and put the
  // plain frame back on the canvas for whoever reads it next.
  composeStereoFrame_(p5) {
    const stereo = this.stereo_;
    if (!stereo || this.capturing_) {
      return;
    }
    const {canvas} = p5;
    const {width, height} = canvas;
    this.copyLayer_(stereo.layers.foreground, canvas);
    // The layers' eye offset, the spans and the gap are in logical px; the
    // layers are at backing size.
    const density = width / APP_WIDTH;
    const gap = Math.round(STEREO_GAP_PX * density);
    const pairWidth = 2 * width + gap;
    if (stereo.canvas.width !== pairWidth || stereo.canvas.height !== height) {
      stereo.canvas.width = pairWidth;
      stereo.canvas.height = height;
    }
    if (stereo.eyeFrame) {
      // The canvas holds only what was drawn after the eyes' pictures.
      const {zoom, focusXs} = stereo.eyeFrame;
      stereo.eyeFrame = null;
      drawCameraPair(
        stereo.canvas.getContext('2d'),
        stereo.eyes,
        stereo.layers.foreground,
        focusXs.map(focusX => {
          const span = cameraEyeSpan(zoom, focusX);
          return {left: span.left * density, right: span.right * density};
        }),
        width,
        height,
        gap
      );
      // No frame is drawn from the middle, so the game's own canvas gets
      // the left eye's picture.
      drawMono(
        p5.drawingContext,
        {background: stereo.eyes[0], foreground: stereo.layers.foreground},
        width,
        height
      );
      return;
    }
    drawStereoPair(
      stereo.canvas.getContext('2d'),
      stereo.layers,
      layerShifts(
        (stereo.mode === 'camera' ? DEFAULT_EYE_PX : stereo.eye) * density,
        this.cameraZoom_
      ),
      width,
      height,
      gap
    );
    drawMono(p5.drawingContext, stereo.layers, width, height);
  }

  // Backgrounds come from the Items tab, not backgrounds.json — and the base
  // preloadBackgrounds() wedges p5 forever on a failed loadImage (the preload
  // count never decrements).
  preloadLabAssets() {
    return this.preloadTrimmedSpriteImages_();
  }

  // A failed image counts as ready, since it will not arrive: the run goes
  // ahead without it.
  areAnimationsReady_() {
    const list = getStore().getState().animationList;
    return list.orderedKeys.every(key =>
      isLoadFromSourceSettled(list.propsByKey[key])
    );
  }

  whenAnimationsAreReadyOrGivenUp_() {
    if (this.areAnimationsReady_()) {
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const finish = () => {
        clearTimeout(timer);
        unsubscribe();
        this.imageWaitCancel_ = null;
        resolve();
      };
      // destroy() settles a pending wait, so a torn-down engine can't warn
      // or arm a watch afterwards.
      this.imageWaitCancel_ = finish;
      const unsubscribe = getStore().subscribe(() => {
        if (this.areAnimationsReady_()) {
          finish();
        }
      });
      const timer = setTimeout(() => {
        finish();
        this.onImageLoadGiveUp_();
      }, IMAGE_LOAD_GRACE_MS);
    });
  }

  // After a give-up: say what is still missing, and re-run once every late
  // image has settled, if any of them loaded.
  onImageLoadGiveUp_() {
    if (this.areAnimationsReady_()) {
      // Ready and timed out in the same tick; nothing is missing.
      return;
    }
    const list = getStore().getState().animationList;
    const lateKeys = list.orderedKeys.filter(
      key => !isLoadFromSourceSettled(list.propsByKey[key])
    );
    const pending = lateKeys.map(key => list.propsByKey[key]?.name || key);
    console.warn(
      `SpriteLab2: ${pending.join(', ')} did not load within ` +
        `${IMAGE_LOAD_GRACE_MS / 1000}s; running without ` +
        `${pending.length === 1 ? 'it' : 'them'}. Check the Network tab ` +
        'for slow or stalled asset requests.'
    );
    this.clearLateImagesWatch_();
    this.lateImagesUnsubscribe_ = getStore().subscribe(() => {
      if (!this.areAnimationsReady_()) {
        return;
      }
      // A stopped tick timer may just be mid-start (a run or scene jump
      // in progress): stay subscribed, and let a preload that sees every
      // image clear this instead.
      if (this.isTickTimerRunning()) {
        this.clearLateImagesWatch_();
        const props = getStore().getState().animationList.propsByKey;
        // If every late image failed, a re-run would show nothing new.
        if (lateKeys.some(key => props[key]?.loadedFromSource)) {
          this.rerun();
        }
      }
    });
  }

  clearLateImagesWatch_() {
    this.lateImagesUnsubscribe_?.();
    this.lateImagesUnsubscribe_ = null;
  }

  // Base preloadSpriteImages_ with costume border-trimming (imageTrim.ts).
  // Only images that have loaded are handed to p5: preloading an image with
  // no data logs an error per image and adds nothing.
  async preloadTrimmedSpriteImages_() {
    await this.whenAnimationsAreReadyOrGivenUp_();
    return this.preloadTrimmedImages_(getStore().getState().animationList);
  }

  // Decode only what this scene's program references — the names its
  // compile registered (imageReferences.ts) — then preload the images whose
  // data has arrived; one without would just make p5 log an error. A jump
  // to another scene re-preloads behind its fade, and a name the compile
  // never saw (one built at runtime) decodes on demand (the setAnimation
  // wrapper in createLibrary). An uncollected program preloads everything.
  async preloadTrimmedImages_(animationList) {
    // This preload sees every image the scene can use; the watch has
    // nothing to recover.
    if (this.areAnimationsReady_()) {
      this.clearLateImagesWatch_();
    }
    this.p5Wrapper.preloadedSprites = this.preloads_;
    const scoped = this.referencedImages
      ? filterAnimationsToNames(animationList, this.referencedImages)
      : animationList;
    const preloaded = await this.p5Wrapper.preloadSpriteImages(
      loadedAnimations(
        await trimAnimationListImages(scoped, {
          keepNames: animationNames(animationList),
          upscalePixelArt: true,
        })
      ),
      {multiFrame: true}
    );
    this.pruneUnusedPreloads_(scoped);
    return preloaded;
  }

  // Frees decoded images the current scene can't reference; a later scene
  // that needs one re-decodes behind its jump fade. On-demand decodes made
  // after this survive until the next scene's preload.
  pruneUnusedPreloads_(list) {
    const sprites = this.p5Wrapper.preloadedSprites;
    if (!sprites) {
      return;
    }
    const keep = animationNames(list);
    Object.keys(sprites).forEach(name => {
      if (!keep.has(name)) {
        delete sprites[name];
      }
    });
  }

  // Decode one animation by name, mid-run: the escape hatch for a costume
  // name built dynamically, which the scene-scoped preload cannot see.
  async decodeAnimationOnDemand_(name) {
    const list = getStore().getState().animationList;
    const key = (list.orderedKeys || []).find(
      k => list.propsByKey[k]?.name === name
    );
    if (!key) {
      return false;
    }
    const single = {
      orderedKeys: [key],
      propsByKey: {[key]: list.propsByKey[key]},
    };
    await this.p5Wrapper.preloadSpriteImages(
      loadedAnimations(
        await trimAnimationListImages(single, {
          keepNames: animationNames(list),
          upscalePixelArt: true,
        })
      ),
      {multiFrame: true}
    );
    return true;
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
    const engine = this;
    library.commands.executeDrawLoopAndCallbacks = function () {
      const p5 = this.p5;
      const camera = p5.camera;
      engine.cameraZoom_ = stepZoom(
        engine.cameraZoom_,
        engine.cameraZoomTarget_
      );
      const zoom = engine.cameraZoom_;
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
      engine.resolvePlatformPhysics_();
      engine.physicsResolvedThisFrame_ = true;
      const player = this.getSpriteArray({group: PLAYER_GROUP})[0];
      const focus = cameraFocus(zoom, player ? player.position : null);
      if (engine.frameCaptureArmed_) {
        // The picture shows the whole world: drawn at zoom 1, copied by the
        // callbacks (synchronously), then painted over by the real frame
        // below, so nothing of it reaches the screen.
        engine.frameCaptureArmed_ = false;
        engine.capturing_ = true;
        engine.drawWorld_(this, 1, cameraFocus(1, null));
        engine.settleFrameCaptures_(p5.canvas);
        engine.capturing_ = false;
      }
      if (engine.stereo_?.mode === 'camera') {
        engine.drawCameraEyes_(this, zoom, focus, collisionBoxesShown());
      } else {
        engine.drawWorld_(this, zoom, focus, collisionBoxesShown());
      }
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

  // The world drawn once for each eye, with the camera moved to that eye,
  // and each picture kept. The canvas is left clear, so that what draws
  // next lands alone on it.
  drawCameraEyes_(library, zoom, focus, withCollisionBoxes) {
    const stereo = this.stereo_;
    const focusXs = [focus.x - stereo.eye, focus.x + stereo.eye];
    stereo.eyeFrame = {zoom, focusXs};
    focusXs.forEach((x, index) => {
      this.drawWorld_(library, zoom, {x, y: focus.y}, withCollisionBoxes);
      this.copyLayer_(stereo.eyes[index], library.p5.canvas);
    });
    library.p5.clear();
    // The next frame places the mouse from where the camera looked: the
    // middle, not the last eye drawn.
    library.p5.camera.position.x = focus.x;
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

  // Whether two sprites touch, where the engine has a rule for the pair;
  // undefined leaves the pair to the stock overlap test.
  platformTouch_(sprite, target) {
    if (!target?.position) {
      return undefined;
    }
    const spriteIsWall = sprite.group === 'walls';
    const targetIsWall = target.group === 'walls';
    if (spriteIsWall !== targetIsWall) {
      const wall = spriteIsWall ? sprite : target;
      const other = spriteIsWall ? target : sprite;
      // The boxes besides this wall that `other`'s body could rest against.
      const otherBoxes = () => [
        ...this.wallsThisFrame_(this.library)
          .filter(each => each !== wall)
          .map(wallBox),
        ...Object.values(this.library.nativeSpriteMap)
          .filter(
            each => each !== other && each.group !== 'walls' && !each.removed
          )
          .map(each => this.spriteTouchBody_(each)),
      ];
      // The stock test counts any overlap of the whole picture, which is
      // wider than the body, so it counts a corner brush. It misses a body
      // that rests on a block without overlapping it.
      if (
        touchesWall(
          this.measuredBox_(other),
          wall,
          this.gravityOf_(other),
          this.usesPlatformPhysics_ ? otherBoxes : undefined
        )
      ) {
        return true;
      }
      // In a platform scene sprites are stopped where their bodies meet a
      // block, so touchesWall alone decides. Outside one nothing stops a
      // sprite at a block, and the stock test decides when touchesWall says
      // no.
      return this.usesPlatformPhysics_ ? false : undefined;
    }
    if (spriteIsWall || !this.usesPlatformPhysics_) {
      return undefined;
    }
    return bodiesTouch(
      this.spriteTouchBody_(sprite),
      this.spriteTouchBody_(target)
    );
  }

  // The sprite's body for a touch with another sprite: anchored at the
  // bottom of its picture, or at the top under upward gravity. A sprite the
  // physics does not move is measured the same way, though against blocks
  // its body stays at the bottom of its picture (see gravityOf_).
  spriteTouchBody_(sprite) {
    return bodyBox(
      this.measuredBox_(sprite),
      isPlayerGroup(sprite.group) ? this.platformGravity_ : this.bodyGravity_()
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

  drawCollisionBoxes_(library) {
    const {p5} = library;
    const sprites = Object.values(library.nativeSpriteMap).filter(
      sprite => sprite.group !== 'walls' && !sprite.removed
    );
    p5.push();
    p5.rectMode(p5.CENTER);
    p5.strokeWeight(1);
    collisionOverlayBoxes(
      sprites,
      this.wallsThisFrame_(library),
      sprite => this.gravityOf_(sprite),
      sprite => !this.resolvesMovement_(sprite),
      sprite => this.spriteTouchBody_(sprite)
    ).forEach(box => {
      const color = COLLISION_BOX_COLORS[box.kind][box.touching ? 1 : 0];
      if (box.kind === 'spriteTouchBody') {
        p5.noFill();
        p5.stroke(...color);
      } else {
        p5.noStroke();
        p5.fill(...color);
      }
      p5.rect(box.x, box.y, box.halfW * 2, box.halfH * 2);
    });
    p5.pop();
  }

  /**
   * Calls back with the canvas while the first frame of the next run is
   * being drawn, or with null if the engine is torn down first. The callback
   * must copy what it wants at once: the canvas is repainted right after.
   * Every caller waiting on the same run gets the same frame.
   */
  captureFirstFrame(onFrame) {
    this.frameCaptureWaiters_.push(onFrame);
  }

  settleFrameCaptures_(canvas) {
    const waiters = this.frameCaptureWaiters_;
    this.frameCaptureWaiters_ = [];
    waiters.forEach(onFrame => onFrame(canvas));
  }

  // Platformer physics for players and marked sprites (see
  // platformPhysics.ts for the rules), run immediately before every paint —
  // after p5's pre-phase velocity integration and after this frame's
  // behaviors/events have moved sprites.
  resolvePlatformPhysics_() {
    if (!this.usesPlatformPhysics_ || !this.library || !this.p5Wrapper.p5) {
      return;
    }
    const p5 = this.p5Wrapper.p5;
    // Each sprite's position as this frame's movement left it, which the
    // resolver reconstructs the movement from.
    const snapshot = sprite => ({
      sprite,
      x: sprite.position.x,
      y: sprite.position.y,
    });
    const players = [];
    const bodies = [];
    Object.values(this.library.nativeSpriteMap).forEach(sprite => {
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
    const walls = this.library.getSpriteArray({group: 'walls'});
    this.library.getSpriteArray({group: ''}).forEach(sprite => {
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
        jumpStarted: this.jumpImpulseFrame_ >= this.p5Wrapper.p5.frameCount - 1,
        animationFrame: animation ? animation.getFrame() : undefined,
        animationFrames: animation ? animation.getLastFrame() + 1 : undefined,
      },
      Date.now()
    );
  }

  reportPlayerProgress_(players, view) {
    if (!this.onPlayerProgress || !players.length) {
      return;
    }
    const player = players[0].sprite;
    const half = sprite => ({
      w: (sprite.width * sprite.scale) / 2,
      h: (sprite.height * sprite.scale) / 2,
    });
    const p = half(player);
    const touching = [];
    Object.values(this.library.nativeSpriteMap).forEach(sprite => {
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
    this.onPlayerProgress({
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
    const p5 = this.p5Wrapper.p5;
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

  // The resolution must run after this frame's behaviors/events but before
  // the paint; the only seam with that timing is the paint call itself.
  wrapDrawSpritesOnce_() {
    const p5 = this.p5Wrapper.p5;
    if (!p5 || p5.__slab2ResolvesBeforePaint) {
      return;
    }
    p5.__slab2ResolvesBeforePaint = true;
    const paint = p5.drawSprites.bind(p5);
    p5.drawSprites = (...args) => {
      // The zoomed loop resolves earlier, to frame the shot on where sprites
      // end up.
      if (!this.physicsResolvedThisFrame_) {
        this.resolvePlatformPhysics_();
      }
      this.physicsResolvedThisFrame_ = false;
      this.updateCharacterAnimations_();
      const painted = paint(...args);
      this.stepAndDrawParticles_();
      return painted;
    };
  }

  // Colliders here multiply width/height by `scale`, expecting them UNSCALED,
  // but a frame change on a multi-frame sheet makes p5.play re-sync them
  // pre-scaled (Sprite._syncAnimationSizes) — double-scaled bodies sink into
  // platforms. Put the unscaled sizes back before anything measures them.
  unscaleSheetSpriteSizes_() {
    if (!this.library) {
      return;
    }
    Object.values(this.library.nativeSpriteMap).forEach(sprite => {
      const animation = sprite.animation;
      if (animation && animation.images.length > 1) {
        sprite._internalWidth = animation.getWidth();
        sprite._internalHeight = animation.getHeight();
      }
    });
  }

  /**
   * Character sets (characterAnimations.ts): once the physics has settled
   * every sprite for this frame, a sprite wearing a set's sheet shows the
   * frame for how it moved — walking when it moved sideways, jumping while a
   * player is off its footing, standing otherwise — facing the way it last
   * moved. The sheet holds every pose, so this drives the frame index
   * itself (p5.play would run the whole sheet end to end) and the sprite
   * never changes costume. A player that stops with its toes over a drop
   * holds back from the edge: the jump pose's first frame for a moment,
   * then standing; moving again re-arms it. Only players can be airborne:
   * patrollers and props would read as jumping at every seam.
   */
  updateCharacterAnimations_() {
    const p5 = this.p5Wrapper.p5;
    const library = this.library;
    if (!p5 || !library) {
      return;
    }
    const list = getStore().getState().animationList;
    if (this.posesSource_ !== list) {
      this.posesSource_ = list;
      this.posesByName_ = posesByImageName(list);
    }
    if (!this.posesByName_.size) {
      return;
    }
    const walls = this.wallsThisFrame_(library);
    const view = {width: p5.width, height: p5.height};
    Object.values(library.nativeSpriteMap).forEach(sprite => {
      const poses = this.posesByName_.get(sprite.getAnimationLabel());
      const animation = sprite.animation;
      if (!poses || !animation) {
        return;
      }
      const state =
        sprite.characterState ||
        (sprite.characterState = {
          x: sprite.position.x,
          facing: sprite.startFacing || 'right',
          key: null,
          tick: 0,
          moving: false,
          teetering: false,
        });
      const dx = sprite.position.x - state.x;
      state.x = sprite.position.x;
      state.facing = nextFacing(state.facing, dx);
      const moving = isMoving(dx);
      const player = this.usesPlatformPhysics_ && isPlayerGroup(sprite.group);
      const airborne =
        player && !isSupported(sprite, walls, view, this.platformGravity_);
      if (moving || airborne) {
        state.teetering = false;
      } else if (
        state.moving &&
        player &&
        isAtEdge(
          sprite,
          walls,
          view,
          state.facing === 'right' ? 1 : -1,
          this.platformGravity_
        )
      ) {
        state.teetering = true;
      }
      state.moving = moving;
      const pick = pickPose(poses, {
        moving,
        airborne,
        teetering: state.teetering,
        facing: state.facing,
      });
      if (!pick) {
        return;
      }
      if (pick.key !== state.key) {
        state.key = pick.key;
        // A strip's walk starts on the mid-stride frame, so the first
        // step is visible the moment movement starts (see poseStartTick).
        state.tick = poseStartTick(poses, pick);
      }
      // Frames drawn facing the other way are shown mirrored; a set drawn
      // facing right only turns left this way.
      sprite.mirrorX(pick.facing === state.facing ? 1 : -1);
      // Ours to drive; p5.play must not advance it.
      animation.stop();
      let frame;
      if (pick.pose === 'jump' && airborne) {
        frame =
          pick.range.start +
          Math.min(
            jumpFrame(sprite.velocity.y, this.platformGravity_),
            pick.range.count - 1
          );
      } else if (pick.pose === 'jump') {
        // Teetering: the falling frame, legs loose over the drop.
        frame = pick.range.start + pick.range.count - 1;
        if (state.tick + 1 >= teeterTicks(pick.range)) {
          state.teetering = false;
        }
      } else {
        frame = poseFrame(pick.range, state.tick);
        // A set without jump frames has nothing to hold back with.
        state.teetering = false;
      }
      animation.changeFrame(frame);
      state.tick++;
    });
  }

  onP5Draw() {
    this.wrapDrawSpritesOnce_();
    // Before the behaviors and events run: p5.play's pre-draw update is
    // where the sizes go wrong, and a patrol behavior probing its footing
    // with a 4px-tall sprite reads "airborne" and never checks for the
    // edge of its platform.
    this.unscaleSheetSpriteSizes_();
    super.onP5Draw();
  }

  // --- Overrides that sever the global studioApp() singleton ---

  // The base class surfaces execution errors via StudioApp workspace alerts;
  // log loudly instead — an execution error halts the program and would
  // otherwise read as a silently blank playspace.
  reactToExecutionError(msg) {
    console.error('SpriteLab2 execution error (program halted):', msg);
  }
  clearExecutionErrorWorkspaceAlert() {}

  // Classic reset() ends with preview(), re-launching the engine right after
  // teardown — a stale preload callback then fires on the discarded
  // interpreter. Reset just stops; runProgram is the only launcher.
  preview() {}
}
