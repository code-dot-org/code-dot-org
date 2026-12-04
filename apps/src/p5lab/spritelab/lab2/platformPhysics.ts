// Platformer collision resolution for player sprites. The engine runs it
// once per frame just before the paint — after p5's pre-phase velocity
// integration and after the frame's behaviors and events have moved
// sprites. Per player it reconstructs the frame's movement from the last
// resolved position, resolves it per axis against the walls, then settles
// leftover thin overlap.

// The name a level uses to ask for these physics; it loads no library.
const PLATFORM_LIBRARY = 'zGameDev';

export function usesPlatformPhysics(helperLibraries?: string[]): boolean {
  return !!helperLibraries?.includes(PLATFORM_LIBRARY);
}

// Max downward speed (px/frame): a single frame's step must stay small
// enough that a falling body can't pass a block corner between frames.
export const TERMINAL_FALL_SPEED = 10;

// Downward gravity (px/frame²), the zGameDev value, so block-tuned jump
// strengths behave identically here.
export const PLATFORM_GRAVITY = 0.75;

// The platform player's jump height, in playfield squares.
export const MIN_JUMP_HEIGHT = 0;
export const MAX_JUMP_HEIGHT = 10;
export const DEFAULT_JUMP_HEIGHT = 3;

// What patrollers feel when the world's gravity is zero and the player is
// steered about: enough to settle onto blocks, gently.
export const PATROLLER_WEIGHTLESS_GRAVITY = 0.2;

// Slack (px) for exact-contact comparisons: resting and pinned contact are
// exact equalities, with possible sub-pixel noise on them.
export const CONTACT_EPSILON = 0.1;

// Thin-contact allowance (px): a wall overlapped by less than this along
// one axis doesn't block movement along the other, and any such thin
// overlap left at the end of the pass is pushed out the short way.
// One-cell notches and doorways are exactly player-sized on the default
// grid, so without the allowance there is zero clearance to enter them.
export const MIN_SOLID_OVERLAP = 8;

// Stepping off an edge falls at least this fast (px/frame): the very
// first airborne step already falls deeper than a landing accepts, so no
// walk-off can catch the far lip of a gap — at any costume shape or
// phase. Ramping from zero instead made a one-block gap a coin flip. A
// gap is a gap: crossing one takes a jump.
export const LEDGE_FALL_SPEED = MIN_SOLID_OVERLAP;

// The player's solid body is the art box scaled by this factor, anchored
// at the feet: a default-size (50px) costume gets a 40px body, so every
// costume shape fits a one-cell opening, and the size block scales the
// body with the art. The feet anchor keeps body bottom == image bottom,
// which the grounded checks (image box, exact equality on the support
// line) measure.
export const PLAYER_BODY_SCALE = 0.8;

// The sprite fields the resolver reads; p5.play sprites satisfy these
// structurally. Walls are read-only boxes; players also get their velocity
// and position written.
export interface PhysicsBox {
  position: {x: number; y: number};
  width: number;
  height: number;
  scale: number;
  /** The side (-1 left, 1 right) on which the resolver stopped the sprite
      short of the sideways move it asked for, or 0 for neither. A sprite
      that does not move in a frame keeps its earlier value unless it is
      stopped again. Undefined for a box the resolver does not move. */
  __slab2Stopped?: number;
}

export interface PhysicsSprite extends PhysicsBox {
  velocity: {x: number; y: number};
  __slab2Prev?: {x: number; y: number};
  /** Set by the resolver: how far (px, signed) it moved the sprite sideways
      in the last frame to clear a wall overhead (see clearOfCorners). */
  __slab2Nudge?: number;
}

// A player with the position this frame's movement left it at, which the
// resolver reconstructs the movement from.
export interface MovedPlayer {
  sprite: PhysicsSprite;
  x: number;
  y: number;
}

interface View {
  width: number;
  height: number;
}

// Generated block art is keyed and cropped, so a tile's image can come up
// a few pixels short of square. Collision treats every wall as covering
// its full cell — a square on the image's longest side — so rows stay
// flush and seams stay closed no matter how the art cropped. Only
// collision squares up; the drawn sprite keeps the art's real aspect.
function wallHalf(wall: PhysicsBox): number {
  return (Math.max(wall.width, wall.height) * wall.scale) / 2;
}

// The feet-anchored solid body of a player sprite (see PLAYER_BODY_SCALE):
// `drop` is the body center's offset below the image center.
function playerBody(sprite: PhysicsBox) {
  const imgHalfW = (sprite.width * sprite.scale) / 2;
  const imgHalfH = (sprite.height * sprite.scale) / 2;
  const halfW = imgHalfW * PLAYER_BODY_SCALE;
  const halfH = imgHalfH * PLAYER_BODY_SCALE;
  return {imgHalfW, halfW, halfH, drop: imgHalfH - halfH};
}

/** An axis-aligned box in world coordinates, by center and half sizes. */
export interface CollisionBox {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
}

/** The square a wall tile occupies for collision: its full cell. */
export function wallBox(wall: PhysicsBox): CollisionBox {
  const half = wallHalf(wall);
  return {x: wall.position.x, y: wall.position.y, halfW: half, halfH: half};
}

/** The box a character or object occupies for collision: its body, as the
    resolver measures a player. The body is anchored at the feet, which are
    at the picture's top under upward gravity. */
export function bodyBox(
  sprite: PhysicsBox,
  gravity: number = PLATFORM_GRAVITY
): CollisionBox {
  const {halfW, halfH, drop} = playerBody(sprite);
  return {
    x: sprite.position.x,
    y: sprite.position.y + (gravity < 0 ? -drop : drop),
    halfW,
    halfH,
  };
}

/**
 * Pushes a sprite's body out of each wall it overlaps, the short way, and
 * drops the sprite's speed into that wall. A body that rests on a wall does
 * not overlap it and stays put.
 */
export function pushBodyOutOfWalls(
  sprite: PhysicsSprite,
  walls: PhysicsBox[]
): void {
  walls.forEach(wall => {
    const body = bodyBox(sprite);
    const box = wallBox(wall);
    const overlapX = body.halfW + box.halfW - Math.abs(body.x - box.x);
    const overlapY = body.halfH + box.halfH - Math.abs(body.y - box.y);
    if (overlapX <= 0 || overlapY <= 0) {
      return;
    }
    if (overlapX <= overlapY) {
      const out = body.x < box.x ? -1 : 1;
      sprite.position.x += out * overlapX;
      if (sprite.velocity.x * out < 0) {
        sprite.velocity.x = 0;
      }
    } else {
      const out = body.y < box.y ? -1 : 1;
      sprite.position.y += out * overlapY;
      if (sprite.velocity.y * out < 0) {
        sprite.velocity.y = 0;
      }
    }
  });
}

// Two boxes meet firmly when they share at least this fraction of the
// narrower one along the face where they meet. Boxes that meet only near
// a corner share less.
export const FIRM_TOUCH_SHARE = 0.25;

/** Whether a sprite's body touches a wall, from any side. They touch when
    they meet or overlap, within CONTACT_EPSILON, along a firm share of a
    face (see FIRM_TOUCH_SHARE). When the sprite has a `__slab2Stopped`
    value, 0 included, a wall that the body's left or right side rests
    against is a touch only if a wall on that side stopped the sprite. When
    `others` is given, a smaller share is also a touch if the body's top or
    bottom edge rests against the wall, unless one of `others` extends past
    that same edge and meets or overlaps the body along a firm share of the
    edge. */
export function touchesWall(
  sprite: PhysicsBox,
  wall: PhysicsBox,
  gravity: number = PLATFORM_GRAVITY,
  others?: () => CollisionBox[]
): boolean {
  const body = bodyBox(sprite, gravity);
  const box = wallBox(wall);
  const shared = overlapOf(body, box);
  // A body the resolver moves can pass a wall with its side level with the
  // wall's side, as when it goes through an opening exactly as wide as the
  // body.
  if (
    sprite.__slab2Stopped !== undefined &&
    Math.abs(shared.x) <= CONTACT_EPSILON &&
    sprite.__slab2Stopped !== Math.sign(box.x - body.x)
  ) {
    return false;
  }
  if (meetFirmly(body, box)) {
    return true;
  }
  if (!others) {
    return false;
  }
  // A wall that the body's top or bottom edge rests against stops the
  // body's fall or jump, however little of that edge meets the wall.
  if (Math.abs(shared.y) > CONTACT_EPSILON || shared.x <= CONTACT_EPSILON) {
    return false;
  }
  const side = Math.sign(box.y - body.y);
  const edge = body.y + side * body.halfH;
  return !others().some(other => {
    const withOther = overlapOf(body, other);
    return (
      side * (other.y - edge) + other.halfH > CONTACT_EPSILON &&
      withOther.y >= -CONTACT_EPSILON &&
      withOther.x >= FIRM_TOUCH_SHARE * 2 * Math.min(body.halfW, other.halfW)
    );
  });
}

// How far two boxes overlap along each axis. A negative number is a gap.
function overlapOf(a: CollisionBox, b: CollisionBox): {x: number; y: number} {
  return {
    x: a.halfW + b.halfW - Math.abs(a.x - b.x),
    y: a.halfH + b.halfH - Math.abs(a.y - b.y),
  };
}

function meetFirmly(a: CollisionBox, b: CollisionBox): boolean {
  const shared = overlapOf(a, b);
  if (shared.x < -CONTACT_EPSILON || shared.y < -CONTACT_EPSILON) {
    return false;
  }
  return (
    shared.x >= FIRM_TOUCH_SHARE * 2 * Math.min(a.halfW, b.halfW) ||
    shared.y >= FIRM_TOUCH_SHARE * 2 * Math.min(a.halfH, b.halfH)
  );
}

/** Whether two sprites' bodies touch: they overlap, or they rest against
    each other along a firm share of a face (see FIRM_TOUCH_SHARE). Resting
    counts because a wall can stop one body exactly at the other's edge,
    when that edge is level with the wall's face, so the two never
    overlap. */
export function bodiesTouch(a: CollisionBox, b: CollisionBox): boolean {
  const shared = overlapOf(a, b);
  return (shared.x > 0 && shared.y > 0) || meetFirmly(a, b);
}

// How many frames a player may be off its footing and still start a jump,
// so a press just after walking off a ledge is not lost: about 0.1 s at the
// game's 30 frames a second.
export const JUMP_GRACE_FRAMES = 3;

// The furthest a player can fall in the grace period. A player further than
// this below where it last stood was moved there by the program.
export const MAX_GRACE_DROP =
  JUMP_GRACE_FRAMES * (TERMINAL_FALL_SPEED + PLATFORM_GRAVITY);

/** Whether a jump may start: with footing, or within JUMP_GRACE_FRAMES of
    losing it while falling. `fallSpeed` is the speed along gravity; a
    sprite moving against gravity is in a jump already. */
export function canStartJump(
  supported: boolean,
  airborneFrames: number,
  fallSpeed: number
): boolean {
  return supported || (fallSpeed >= 0 && airborneFrames <= JUMP_GRACE_FRAMES);
}

/** The take-off speed for a jump that starts `drop` pixels below where a
    jump at `speed` would start, and reaches the same height. */
export function jumpSpeedFromBelow(
  speed: number,
  drop: number,
  gravity: number
): number {
  return Math.sqrt(speed * speed + 2 * Math.abs(gravity) * Math.max(0, drop));
}

// The x that takes a rising body clear of the walls its head would run into,
// or the body's own x when it has to stop under them. The body is moved only
// when each of those walls overlaps it sideways by less than a firm share
// (see FIRM_TOUCH_SHARE), the walls are all on the same side of it, there is
// room beside them, the move is not against the sideways movement the body
// asked for, and the body would not land lower from the new x. A body can be
// exactly as wide as a one-cell opening, and then it fits through at only
// one x.
function clearOfCorners(
  body: CollisionBox,
  prevY: number,
  dx: number,
  boxes: CollisionBox[],
  imgHalfW: number,
  view: View
): number {
  let shift = 0;
  for (const wall of boxes) {
    const over = body.halfW + wall.halfW - Math.abs(body.x - wall.x);
    if (
      over <= CONTACT_EPSILON ||
      Math.abs(body.y - wall.y) >= body.halfH + wall.halfH ||
      prevY - body.halfH < wall.y + wall.halfH - MIN_SOLID_OVERLAP
    ) {
      continue;
    }
    const away = body.x < wall.x ? -over : over;
    if (
      over >= FIRM_TOUCH_SHARE * 2 * Math.min(body.halfW, wall.halfW) ||
      away * shift < 0 ||
      away * dx < 0
    ) {
      return body.x;
    }
    if (Math.abs(away) > Math.abs(shift)) {
      shift = away;
    }
  }
  const x = body.x + shift;
  if (shift === 0 || x < imgHalfW || x > view.width - imgHalfW) {
    return body.x;
  }
  // The y where a body falling straight down at `atX` would land: the top
  // of the highest wall under it, or Infinity when no wall is under it.
  const landingY = (atX: number) =>
    boxes.reduce(
      (top, wall) =>
        wall.y - wall.halfH >= body.y + body.halfH - CONTACT_EPSILON &&
        body.halfW + wall.halfW - Math.abs(atX - wall.x) > CONTACT_EPSILON
          ? Math.min(top, wall.y - wall.halfH)
          : top,
      Infinity
    );
  if (landingY(x) > landingY(body.x)) {
    return body.x;
  }
  // The body needs room at the new x for the whole of this frame's rise.
  const pathY = (prevY + body.y) / 2;
  const pathHalfH = body.halfH + Math.abs(prevY - body.y) / 2;
  const blocked = boxes.some(
    wall =>
      body.halfW + wall.halfW - Math.abs(x - wall.x) > CONTACT_EPSILON &&
      pathHalfH + wall.halfH - Math.abs(pathY - wall.y) > CONTACT_EPSILON
  );
  return blocked ? body.x : x;
}

function flipWallsY(walls: PhysicsBox[], view: View): PhysicsBox[] {
  return walls.map(wall => ({
    ...wall,
    position: {x: wall.position.x, y: view.height - wall.position.y},
  }));
}

// Flip a sprite's vertical state across the view's horizontal midline (see
// the negative-gravity branch below).
function flipSpriteY(sprite: PhysicsSprite, view: View): void {
  sprite.position.y = view.height - sprite.position.y;
  sprite.velocity.y = -sprite.velocity.y;
  if (sprite.__slab2Prev) {
    sprite.__slab2Prev.y = view.height - sprite.__slab2Prev.y;
  }
}

export function resolvePlatformPhysics(
  moved: MovedPlayer[],
  walls: PhysicsBox[],
  view: View,
  gravity: number = PLATFORM_GRAVITY
) {
  // Negative gravity (the "set gravity" block flipping the world): mirror
  // everything vertically, resolve with the ordinary downward rules, and
  // mirror back. Landing on block tops becomes landing on their undersides,
  // and the floor rest becomes a ceiling rest, without a second copy of the
  // resolution rules.
  if (gravity < 0) {
    moved.forEach(m => {
      flipSpriteY(m.sprite, view);
      m.y = view.height - m.y;
    });
    resolvePlatformPhysics(moved, flipWallsY(walls, view), view, -gravity);
    moved.forEach(m => {
      flipSpriteY(m.sprite, view);
      m.y = view.height - m.y;
    });
    return;
  }
  // Zero gravity: steered, not falling — the wall rules with the falling
  // rules off.
  const weightless = gravity === 0;
  const boxes = walls.map(wall => ({
    x: wall.position.x,
    y: wall.position.y,
    halfW: wallHalf(wall),
    halfH: wallHalf(wall),
  }));
  moved.forEach(({sprite, x: curX, y: curY}) => {
    // Resolution runs on the feet-anchored body box: y below is the BODY
    // center, `drop` below the sprite's image center.
    const {imgHalfW, halfW, halfH, drop} = playerBody(sprite);
    const stored = sprite.__slab2Prev || {x: curX, y: curY};
    const prev = {x: stored.x, y: stored.y + drop};
    const dx = curX - prev.x;
    const dy = curY + drop - prev.y;
    let x = prev.x + dx;
    let y = prev.y;
    boxes.forEach(wall => {
      // A wall side only blocks a body that was on its clear side last
      // frame (a two-row-tall player whose head brushes a head-height
      // block must not snap on top of it), and only when the vertical
      // overlap exceeds the thin-contact allowance.
      if (
        halfH + wall.halfH - Math.abs(y - wall.y) < MIN_SOLID_OVERLAP ||
        Math.abs(x - wall.x) >= halfW + wall.halfW
      ) {
        return;
      }
      if (dx > 0 && prev.x + halfW <= wall.x - wall.halfW + CONTACT_EPSILON) {
        x = Math.min(x, wall.x - wall.halfW - halfW);
      } else if (
        dx < 0 &&
        prev.x - halfW >= wall.x + wall.halfW - CONTACT_EPSILON
      ) {
        x = Math.max(x, wall.x + wall.halfW + halfW);
      }
    });
    // Side containment uses the image box so the art stays on screen; the
    // top is open on purpose — a jump may carry above the screen, gravity
    // brings the player back.
    x = Math.min(Math.max(x, imgHalfW), view.width - imgHalfW);
    y = prev.y + dy;
    // A body that moves only up or down lands on whatever is directly below
    // it and, unless clearOfCorners moves it aside, bumps its head on
    // whatever is directly above it. `centerOn` and `wasAt` matter only for
    // a body that also moved sideways.
    const vertical = Math.abs(dx) <= CONTACT_EPSILON;
    let nudge = 0;
    if (dy < 0 && !weightless) {
      const clear = clearOfCorners(
        {x, y, halfW, halfH},
        prev.y,
        dx,
        boxes,
        imgHalfW,
        view
      );
      nudge = clear - x;
      x = clear;
    }
    let landed = false;
    boxes.forEach(wall => {
      // Resting against a wall's side can round to slightly inside it,
      // which is not being over or under the wall.
      if (
        halfW + wall.halfW - Math.abs(x - wall.x) <= CONTACT_EPSILON ||
        Math.abs(y - wall.y) >= halfH + wall.halfH
      ) {
        return;
      }
      const top = wall.y - wall.halfH;
      const centerOn = Math.abs(x - wall.x) <= wall.halfW;
      // The body was already at or over this column before the frame's
      // movement, so the crossing is a genuine arrival — this includes
      // standing on the block, so footing also holds until the body fully
      // leaves an edge. A body that only now moved over the corner fails
      // all three clauses and the final push-out below slides it off
      // sideways (at most one step wide), keeping gaps enterable.
      const wasAt =
        halfW + wall.halfW - Math.abs(prev.x - wall.x) > -CONTACT_EPSILON;
      // A landing accepts feet up to the thin-contact allowance past the
      // top, not merely touching it: a body that slipped sideways through
      // a tight opening arrives a few px deep and must still land here.
      if (dy > 0 && prev.y + halfH <= top + MIN_SOLID_OVERLAP) {
        if (vertical || centerOn || wasAt) {
          y = Math.min(y, top - halfH);
          sprite.velocity.y = 0;
          landed = true;
        }
      } else if (
        dy < 0 &&
        prev.y - halfH >= wall.y + wall.halfH - MIN_SOLID_OVERLAP &&
        (vertical || centerOn || wasAt)
      ) {
        y = Math.max(y, wall.y + wall.halfH + halfH);
        sprite.velocity.y = 0;
      }
    });
    // The bottom clamp sits the feet exactly on the floor line, so the
    // footing probes' floor branch holds and the player can jump from pits.
    if (y > view.height - halfH) {
      y = view.height - halfH;
      sprite.velocity.y = 0;
      landed = true;
    }
    // Weightless, nothing brings a player back from above the view, so the
    // top is closed too — at the art box, like the sides, so no head is cut.
    // This is the body-center y that puts the art top at 0.
    const artBoxTopY = halfH + 2 * drop;
    if (weightless && y < artBoxTopY) {
      y = artBoxTopY;
    }
    // Final push-out: a landing or head bump declined above slides off
    // the corner sideways; other thin overlap (sideways drift through a
    // tight opening, a lip brushed on the way up) is pushed out the short
    // way. Per-frame sideways movement is smaller than the allowance, so
    // overlap entered from a clear side always resolves; deeper overlap
    // (a sprite spawned inside a wall) is left alone.
    boxes.forEach(wall => {
      const penX = halfW + wall.halfW - Math.abs(x - wall.x);
      const penY = halfH + wall.halfH - Math.abs(y - wall.y);
      // Contact-slack tolerance, not zero: resting feet recompute the
      // resting overlap through different roundings, and fractional sprite
      // sizes (real art is rarely a binary-exact height) leave a ±1e-14
      // residue that a zero test reads as overlap — firing corner pushes
      // off contact that is actually flush.
      if (penX <= CONTACT_EPSILON || penY <= CONTACT_EPSILON) {
        return;
      }
      const crossed =
        y < wall.y
          ? dy > 0 && prev.y + halfH <= wall.y - wall.halfH + CONTACT_EPSILON
          : dy < 0 && prev.y - halfH >= wall.y + wall.halfH - CONTACT_EPSILON;
      if (crossed) {
        x += x < wall.x ? -penX : penX;
      } else if (penY <= MIN_SOLID_OVERLAP && penY <= penX) {
        if (y < wall.y) {
          y -= penY;
          // Keep upward speed: popping onto a lip must not cancel a jump.
          sprite.velocity.y = Math.min(sprite.velocity.y, 0);
        } else {
          y += penY;
          sprite.velocity.y = Math.max(sprite.velocity.y, 0);
        }
      } else if (penX <= MIN_SOLID_OVERLAP) {
        x += x < wall.x ? -penX : penX;
      }
    });
    if (weightless) {
      // Steered, not falling: no ledge drop, and no vertical speed carried
      // from before gravity went to zero (a jump in flight, a fall).
      sprite.velocity.y = 0;
    } else {
      // Footing lost this frame with nothing catching the fall: drop at
      // ledge speed at once (see LEDGE_FALL_SPEED).
      if (!landed && sprite.velocity.y >= 0) {
        const hadFooting =
          prev.y + halfH >= view.height - CONTACT_EPSILON ||
          boxes.some(
            wall =>
              Math.abs(prev.y + halfH - (wall.y - wall.halfH)) <=
                CONTACT_EPSILON &&
              Math.abs(prev.x - wall.x) < halfW + wall.halfW
          );
        if (hadFooting && sprite.velocity.y < LEDGE_FALL_SPEED) {
          sprite.velocity.y = LEDGE_FALL_SPEED;
        }
      }
      // Gravity accrues after the cap, so the effective fall step is the cap
      // plus one gravity step.
      if (sprite.velocity.y > TERMINAL_FALL_SPEED) {
        sprite.velocity.y = TERMINAL_FALL_SPEED;
      }
      sprite.velocity.y += gravity;
    }
    let stopped = (x - prev.x - dx) * dx < 0 ? Math.sign(dx) : 0;
    const still =
      Math.abs(x - prev.x) <= CONTACT_EPSILON &&
      Math.abs(y - prev.y) <= CONTACT_EPSILON;
    if (!stopped && still) {
      stopped = sprite.__slab2Stopped ?? 0;
    }
    sprite.position.x = x;
    sprite.position.y = y - drop;
    sprite.__slab2Prev = {x, y: y - drop};
    sprite.__slab2Stopped = stopped;
    sprite.__slab2Nudge = nudge;
  });
}

/**
 * Whether a sprite is standing on support in the gravity direction: a wall
 * face within contact slack of the body's feet (or its head, under flipped
 * gravity), or the view's floor (ceiling). Mirrors the resolver's footing
 * geometry.
 */
export function isSupported(
  sprite: PhysicsSprite,
  walls: PhysicsBox[],
  view: View,
  gravity: number = PLATFORM_GRAVITY
): boolean {
  return inDownwardTerms(sprite, walls, view, gravity, (s, w) => {
    const {halfW, feet} = feetLine(s);
    return (
      feet >= view.height - CONTACT_EPSILON ||
      wallsAtFeet(w, feet).some(
        wall =>
          Math.abs(s.position.x - wall.position.x) < halfW + wallHalf(wall)
      )
    );
  });
}

/**
 * Whether a player rests on a wall with its toes past the wall's edge on
 * the side it faces (`direction` 1 for right, -1 for left): the body's
 * leading edge over the drop, nothing at foot level under it. The floor has
 * no edge. The character animation shows a player that stops here holding
 * back from the edge.
 */
export function isAtEdge(
  sprite: PhysicsSprite,
  walls: PhysicsBox[],
  view: View,
  direction: 1 | -1,
  gravity: number = PLATFORM_GRAVITY
): boolean {
  return inDownwardTerms(sprite, walls, view, gravity, (s, w) => {
    const {halfW, feet} = feetLine(s);
    if (feet >= view.height - CONTACT_EPSILON) {
      return false;
    }
    const atFeet = wallsAtFeet(w, feet);
    const supported = atFeet.some(
      wall => Math.abs(s.position.x - wall.position.x) < halfW + wallHalf(wall)
    );
    const toe = s.position.x + direction * halfW;
    return (
      supported &&
      !atFeet.some(wall => Math.abs(toe - wall.position.x) <= wallHalf(wall))
    );
  });
}

/**
 * Whether there is footing at foot level `offsetX` from the sprite's centre
 * — a point probe, so it sees a gap narrower than the sprite — in the
 * gravity direction. The floor (ceiling, under flipped gravity) counts.
 */
export function hasSupportAt(
  sprite: PhysicsSprite,
  offsetX: number,
  walls: PhysicsBox[],
  view: View,
  gravity: number = PLATFORM_GRAVITY
): boolean {
  return inDownwardTerms(sprite, walls, view, gravity, (s, w) => {
    const {feet} = feetLine(s);
    if (feet >= view.height - CONTACT_EPSILON) {
      return true;
    }
    const probe = s.position.x + offsetX;
    return wallsAtFeet(w, feet).some(
      wall => Math.abs(probe - wall.position.x) <= wallHalf(wall)
    );
  });
}

// Runs `check` in downward-gravity terms: under upward gravity the sprite
// and walls are read in a view flipped top for bottom.
function inDownwardTerms<T>(
  sprite: PhysicsSprite,
  walls: PhysicsBox[],
  view: View,
  gravity: number,
  check: (sprite: PhysicsSprite, walls: PhysicsBox[]) => T
): T {
  if (gravity < 0) {
    return inDownwardTerms(
      flippedSprite(sprite, view),
      flipWallsY(walls, view),
      view,
      -gravity,
      check
    );
  }
  return check(sprite, walls);
}

// The body's foot line and half-width, for the footing probes.
function feetLine(sprite: PhysicsSprite): {halfW: number; feet: number} {
  const {halfW, halfH, drop} = playerBody(sprite);
  return {halfW, feet: sprite.position.y + drop + halfH};
}

/**
 * Pixels from the leading edge (`direction` 1 right, -1 left) to the nearest
 * wall that would stop it; 0 against one. Follows the resolver's own rule.
 */
export function distanceToWallAhead(
  sprite: PhysicsSprite,
  direction: 1 | -1,
  walls: PhysicsBox[],
  view: View,
  gravity: number = PLATFORM_GRAVITY
): number {
  return inDownwardTerms(sprite, walls, view, gravity, (s, w) => {
    const {imgHalfW, halfW, halfH, drop} = playerBody(s);
    const bodyY = s.position.y + drop;
    const lead = s.position.x + direction * halfW;
    let nearest = Infinity;
    w.forEach(wall => {
      const half = wallHalf(wall);
      // Too little overlap to block: the resolver lets the body past.
      if (
        halfH + half - Math.abs(bodyY - wall.position.y) <
        MIN_SOLID_OVERLAP
      ) {
        return;
      }
      const face =
        direction > 0 ? wall.position.x - half : wall.position.x + half;
      const gap = (face - lead) * direction;
      if (gap >= 0) {
        nearest = Math.min(nearest, gap);
      }
    });
    // The screen edges stop the player too, measured on the art.
    const imgLead = s.position.x + direction * imgHalfW;
    const side = direction > 0 ? view.width - imgLead : imgLead;
    return Math.max(0, Math.min(nearest, side));
  });
}

/**
 * Pixels from the leading edge to the end of the ground underfoot; 0 at the
 * edge, Infinity with none to reach (the screen floor, or already falling).
 */
export function distanceToEdgeAhead(
  sprite: PhysicsSprite,
  direction: 1 | -1,
  walls: PhysicsBox[],
  view: View,
  gravity: number = PLATFORM_GRAVITY
): number {
  return inDownwardTerms(sprite, walls, view, gravity, (s, w) => {
    const {halfW, feet} = feetLine(s);
    // The screen floor runs the whole width: no edge to walk off.
    if (feet >= view.height - CONTACT_EPSILON) {
      return Infinity;
    }
    const spans = wallsAtFeet(w, feet)
      .map(wall => {
        const half = wallHalf(wall);
        return {min: wall.position.x - half, max: wall.position.x + half};
      })
      .sort((a, b) => a.min - b.min);
    // Further off than half the player's width isn't underfoot at all.
    let index = spans.findIndex(
      span =>
        s.position.x >= span.min - halfW && s.position.x <= span.max + halfW
    );
    if (index < 0) {
      return Infinity;
    }
    // A row of touching blocks is one platform; sorted, so pairs suffice.
    const abuts = (i: number) =>
      i + 1 < spans.length &&
      spans[i + 1].min <= spans[i].max + CONTACT_EPSILON;
    if (direction > 0) {
      while (abuts(index)) {
        index++;
      }
    } else {
      while (index > 0 && abuts(index - 1)) {
        index--;
      }
    }
    const lip = direction > 0 ? spans[index].max : spans[index].min;
    return Math.max(0, (lip - (s.position.x + direction * halfW)) * direction);
  });
}

/**
 * Whether there is footing under the body's leading edge in `direction`
 * (1 right, -1 left): false with the toes over a drop.
 */
export function hasSupportAhead(
  sprite: PhysicsSprite,
  direction: 1 | -1,
  walls: PhysicsBox[],
  view: View,
  gravity: number = PLATFORM_GRAVITY
): boolean {
  const {halfW} = playerBody(sprite);
  return hasSupportAt(sprite, direction * halfW, walls, view, gravity);
}

// The walls whose top is at foot level, within contact tolerance.
function wallsAtFeet(walls: PhysicsBox[], feet: number): PhysicsBox[] {
  return walls.filter(
    wall =>
      Math.abs(feet - (wall.position.y - wallHalf(wall))) <= CONTACT_EPSILON
  );
}

// The sprite as it stands in a view flipped top for bottom, for reading
// upward gravity with the downward-gravity code.
function flippedSprite(sprite: PhysicsSprite, view: View): PhysicsSprite {
  return {
    ...sprite,
    position: {x: sprite.position.x, y: view.height - sprite.position.y},
    velocity: {x: sprite.velocity.x, y: -sprite.velocity.y},
  };
}
