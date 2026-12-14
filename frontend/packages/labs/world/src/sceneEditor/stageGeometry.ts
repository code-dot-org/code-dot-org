// The arithmetic of the scene stage, with no canvas in it.
//
// `SceneStage` is fourteen hundred lines of canvas and gesture, and none of it
// could be tested: jsdom gives a canvas no context and no size, so the camera
// never initialised and every handler returned before doing anything. What
// was there to test was never the canvas — it was the questions the handlers
// ask. Which actor is under this point? Where does a dropped actor land? Does
// the camera need to move to show this? Those are functions of a document, a
// camera and a point, and this file is them, one at a time, with the reasons
// they were written the way they were.
//
// The stage keeps the drawing and the state; it asks here for every answer
// that is a number. A test asks the same questions of the same functions,
// which is what makes the answers the stage draws worth trusting.

import {placementKey} from '../blockly/scenePlacements';

import {
  positionOf,
  worldTransformOf,
  type Placement,
  type Size,
  type Tile,
  type Transform,
  type Vec,
  type View,
} from './sceneModel';

/** The nominal size a kind is drawn at when it declares none — one tile. */
export const DRAW_SIZE = 32;
/**
 * The smallest a hit area may be, in world pixels.
 *
 * A health bar is eight pixels tall and would otherwise be an eight-pixel
 * target. The OUTLINE still hugs the true shape, because that is what the
 * actor is — only the reach is generous.
 */
export const MIN_HIT_SIZE = 14;
export const MIN_SCALE = 0.1;
export const MAX_SCALE = 8;
/** How much of the pane a fitted scene fills, leaving a rim of outside. */
export const FIT_PADDING = 0.92;
/** How far in from the pane's edge counts as comfortably visible. */
export const VISIBLE_MARGIN = 0.15;
/** How fast the wheel zooms: scale is multiplied by e^(−deltaY × this). */
export const ZOOM_RATE = 0.0015;

const DEG2RAD = Math.PI / 180;

export const clamp = (n: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, n));

/**
 * The camera that fits a scene of `extent` into a `w`×`h` pane, centered.
 *
 * Takes the extent rather than reading the viewport constant: a scene is
 * whatever size it says it is now, so "fit the scene" is a question about the
 * document.
 */
export function fitView(w: number, h: number, extent: Size): View {
  const scale = clamp(
    Math.min(w / extent.w, h / extent.h) * FIT_PADDING,
    MIN_SCALE,
    MAX_SCALE,
  );
  return {
    scale,
    x: (w - extent.w * scale) / 2,
    y: (h - extent.h * scale) / 2,
  };
}

/** A screen point, in CSS pixels from the canvas's top-left, in the world. */
export const screenToWorld = (view: View, sx: number, sy: number): Vec => ({
  x: (sx - view.x) / view.scale,
  y: (sy - view.y) / view.scale,
});

/** …and back: where a world point lands on the canvas. */
export const worldToScreen = (view: View, pos: Vec): Vec => ({
  x: pos.x * view.scale + view.x,
  y: pos.y * view.scale + view.y,
});

/**
 * Zoom by a wheel's `deltaY`, keeping the world point under the cursor where
 * it is on screen.
 *
 * That pin is the whole of the function: a zoom that kept the scene's origin
 * fixed instead would slide whatever you were looking at out from under the
 * pointer, and the way to keep it is to move the offset by however much the
 * scaling moved that point.
 */
export function zoomToward(
  view: View,
  sx: number,
  sy: number,
  deltaY: number,
): View {
  const scale = clamp(
    view.scale * Math.exp(-deltaY * ZOOM_RATE),
    MIN_SCALE,
    MAX_SCALE,
  );
  const under = screenToWorld(view, sx, sy);
  return {scale, x: sx - under.x * scale, y: sy - under.y * scale};
}

/**
 * What a placement snaps by: a box's edges, or, with `middle`, the middle of
 * a thing with no box, whose drawn size this then is (`snapToTile`).
 */
export interface SnapBox {
  width: number;
  height: number;
  middle?: true;
}

/** How many places along a tile a small thing snaps to. */
const SMALL_STEPS = 4;

/** How many places along a tile a thing longer than a tile snaps to. */
const LARGE_STEPS = 2;

/** Whether a thing this long fits twice in a tile this long. */
const small = (length: number, tile: number): boolean =>
  length > 0 && length <= tile / 2;

/** How many places along a tile a thing this long snaps to; 1 is a cell's middle. */
const stepsFor = (length: number, tile: number): number =>
  small(length, tile) ? SMALL_STEPS : length > tile ? LARGE_STEPS : 1;

/**
 * Where a dropped actor lands: the center of the tile cell under `pos`, or
 * — free — the nearest whole pixel.
 *
 * A thing with no box that is half a tile or less along an axis lands on
 * the nearest quarter tile along it: a cell's quadrants, its center, its
 * edges and its corners, so two of them can sit side by side in one cell.
 * One longer than a tile lands on the nearest half tile: a cell's center or
 * a grid line, so a thing two tiles across can cover two whole cells.
 *
 * The center rather than the corner, because an actor's position IS its
 * center (the engine draws it centered, the hit test measures from it), so
 * a snapped actor sits in its cell rather than straddling four.
 */
export function snapToTile(
  pos: Vec,
  tile: Tile,
  free: boolean,
  box?: SnapBox,
): Vec {
  if (free) {
    return {x: Math.round(pos.x), y: Math.round(pos.y)};
  }
  const cell = (at: number, length: number) =>
    Math.floor(at / length) * length + length / 2;
  if (box?.middle) {
    const along = (at: number, size: number, length: number) => {
      const steps = stepsFor(size, length);
      return steps === 1
        ? cell(at, length)
        : (Math.round(at / (length / steps)) * length) / steps;
    };
    return {
      x: along(pos.x, box.width, tile.width),
      y: along(pos.y, box.height, tile.height),
    };
  }
  // A BOXED ACTOR SNAPS BY ITS EDGES, not by its middle. A Ground block is a
  // tile and sits in a cell, so the cell's centre is exactly where it wants to
  // be. A Button is 96 by 32 and a Panel is 300 wide, and a middle on the grid
  // puts neither edge on it — a 48-wide thing centred on a 32 grid has its
  // sides at 8 and 56, which is the awkwardness the grid exists to prevent
  // (specs/BOXES_PLAN.md).
  //
  // Nearest line rather than the one before it, because the thing being
  // dragged is already the size it is: a box whose left edge is a pixel past a
  // line should settle back onto it, not jump a whole tile.
  if (box) {
    const left = Math.round((pos.x - box.width / 2) / tile.width) * tile.width;
    const top =
      Math.round((pos.y - box.height / 2) / tile.height) * tile.height;
    return {x: left + box.width / 2, y: top + box.height / 2};
  }
  return {x: cell(pos.x, tile.width), y: cell(pos.y, tile.height)};
}

/** One point put on the nearest grid crossing — what a resize handle lands on. */
export function snapPoint(pos: Vec, tile: Tile, free: boolean): Vec {
  return free
    ? {x: Math.round(pos.x), y: Math.round(pos.y)}
    : {
        x: Math.round(pos.x / tile.width) * tile.width,
        y: Math.round(pos.y / tile.height) * tile.height,
      };
}

/**
 * One keyboard step from `pos`: a whole tile in the direction given, landing
 * on that cell's center, or — free — a single pixel. A small or a large
 * thing with no box steps a quarter or a half tile, which is what it snaps by.
 *
 * Snapped AFTER the move rather than before, so an actor placed off-grid is
 * brought onto it by its first nudge, which is what a nudge means; the free
 * form leaves it exactly where it was plus one.
 */
export function steppedBy(
  pos: Vec,
  tile: Tile,
  dx: number,
  dy: number,
  free: boolean,
  box?: SnapBox,
): Vec {
  if (free) {
    return snapToTile({x: pos.x + dx, y: pos.y + dy}, tile, true);
  }
  const step = (length: number, of: number) =>
    box?.middle ? of / stepsFor(length, of) : of;
  return snapToTile(
    {
      x: pos.x + dx * step(box?.width ?? 0, tile.width),
      y: pos.y + dy * step(box?.height ?? 0, tile.height),
    },
    tile,
    false,
    box,
  );
}

/**
 * Where the keyboard's cursor goes on an arrow, with an actor in hand
 * (specs/PURPOSE_PLAN.md, step 5): a cell in that direction, as a press
 * there would snap it, and never off the scene. With no cursor yet it starts
 * in the middle of the scene, whichever arrow was pressed — the first press
 * shows where it is rather than moving it.
 */
export function cursorStep(
  pos: Vec | null,
  tile: Tile,
  extent: Size,
  dx: number,
  dy: number,
  box?: SnapBox,
): Vec {
  const half = {
    x: (box?.width ?? tile.width) / 2,
    y: (box?.height ?? tile.height) / 2,
  };
  const inside = (at: Vec): Vec => ({
    x: clamp(at.x, half.x, Math.max(half.x, extent.w - half.x)),
    y: clamp(at.y, half.y, Math.max(half.y, extent.h - half.y)),
  });
  if (!pos) {
    return snapToTile(
      inside({x: extent.w / 2, y: extent.h / 2}),
      tile,
      false,
      box,
    );
  }
  const moved = steppedBy(pos, tile, dx, dy, false, box);
  const kept = inside(moved);
  // Pushed back inside, it snaps again: a box wider than the scene's edge
  // allows sits against it, on the grid.
  return kept.x === moved.x && kept.y === moved.y
    ? moved
    : snapToTile(kept, tile, false, box);
}

/**
 * The cell a placement at `pos` is in, counted from one, as it is said
 * aloud: where its top left corner is, which for a tile-sized thing is the
 * cell it fills.
 */
export function cellAt(
  pos: Vec,
  tile: Tile,
  box?: SnapBox,
): {column: number; row: number} {
  const width = box?.width ?? tile.width;
  const height = box?.height ?? tile.height;
  return {
    column: Math.floor((pos.x - width / 2) / tile.width + 1e-9) + 1,
    row: Math.floor((pos.y - height / 2) / tile.height + 1e-9) + 1,
  };
}

/** How big each kind is in the world, for the kinds that declare a picture. */
export type KindSizes =
  | Record<string, {width: number; height: number}>
  | undefined;

/**
 * What each kind scales itself by, for the kinds that say.
 *
 * The DEFAULT a placement falls back to, not a multiplier over it: setting a
 * property replaces its value in the game, so an override wins outright
 * (`sceneModel.transformOf`).
 */
export type KindScales = Record<string, Vec> | undefined;

/**
 * How big a kind is drawn, in world pixels.
 *
 * A drawing DECLARES its canvas and that canvas is the actor's size, so the
 * scene can draw it at the size the game will — a 64-by-8 bar two tiles wide
 * beside a 32-pixel player, rather than fitted into the same square as
 * everything else.
 *
 * EVERY KIND SAYS NOW, sprite-backed ones included: a picture is fitted to a
 * tile and published like a drawing's canvas is, so the scene draws a 64-by-16
 * paddle as a tile by a quarter of one rather than as a square
 * (`ThumbnailsReadyMessage.sizes`, specs/ACTOR_SIZE.md).
 *
 * The nominal tile remains for a kind that still does not — one with no
 * appearance at all, or a picture the project never measured — which is the
 * same guess the engine makes in the same case.
 */
export const drawnSize = (
  sizes: KindSizes,
  type: string,
  /**
   * This placement's own size, where it has one — a Label made wider than
   * its kind is drawn, outlined and hit at the width it was made
   * (`ThumbnailsReadyMessage.placementSizes`). Wins over the kind's outright,
   * as an override does in the game.
   */
  own?: {width: number; height: number},
): {width: number; height: number} =>
  own ?? sizes?.[type] ?? {width: DRAW_SIZE, height: DRAW_SIZE};

/** What a placement was last drawn as: its picture, and the size it had. */
export interface Remembered<I> {
  image: I;
  size?: {width: number; height: number};
}

/**
 * The picture to draw for a placement, while its own may be on the way.
 *
 * A placement's picture is keyed by its CONTENT, so the first keystroke in the
 * inspector gives it a key nothing has painted yet — and drawing the kind's
 * picture in the meantime made every edit flash to the default and snap back
 * a second later. So the stage remembers, per placement id, the last picture
 * it drew for that placement and keeps drawing it until the new one arrives.
 *
 * `own` is the picture for the placement's current key, if it has arrived:
 * remembered and returned. Without one, the memory answers. A placement with
 * NO key — nothing overridden, or nothing but where it stands — is its kind's
 * picture and forgets what it had, so clearing a Label's words shows the
 * kind's words rather than the last ones typed.
 */
export function rememberedPicture<I>(
  memory: Map<string, Remembered<I>>,
  id: string,
  key: string | undefined,
  own: Remembered<I> | undefined,
): Remembered<I> | undefined {
  if (!key) {
    memory.delete(id);
    return undefined;
  }
  if (own) {
    memory.set(id, own);
    return own;
  }
  return memory.get(id);
}

/** Sizes of particular placements, by `placementKey` — see `drawnSize`. */
export type PlacementSizes =
  | Record<string, {width: number; height: number}>
  | undefined;

/** The size a placement is drawn at: its own if it has one, else its kind's. */
export const placementSize = (
  actor: Placement,
  sizes: KindSizes,
  placementSizes: PlacementSizes = undefined,
): {width: number; height: number} => {
  const key = placementKey(actor.type, actor.properties);
  return drawnSize(sizes, actor.type, key ? placementSizes?.[key] : undefined);
};

/**
 * A world point in an actor's own frame — where it would be if the actor were
 * drawn unmoved, unsheared, unrotated and unscaled at the origin.
 *
 * The draw transform is translate → skew → rotate → scale (the Phaser
 * driver's T·shear·R·S), so this undoes it in the opposite order: un-shift,
 * un-shear (y −= tan(skew)·x), un-rotate, un-scale. A hit area computed this
 * way tracks the skewed, turned sprite rather than a box where it would sit
 * if it were neither.
 */
export function toLocalFrame(world: Vec, t: Transform): Vec {
  const dx = world.x - t.pos.x;
  const dy = world.y - t.pos.y - Math.tan(t.skew * DEG2RAD) * dx;
  const a = t.rotation * DEG2RAD;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return {
    x: (dx * cos + dy * sin) / (t.scale.x || 1),
    y: (-dx * sin + dy * cos) / (t.scale.y || 1),
  };
}

/**
 * The topmost placed actor under a world point, or none.
 *
 * Actors draw in array order, so the LAST one drawn is on top and the search
 * runs back to front. The hit area is the kind's drawn size through its own
 * transform, never thinner than `MIN_HIT_SIZE`. A placement with no position
 * is not on the canvas and cannot be hit.
 */
export function hitTest(
  actors: readonly Placement[],
  world: Vec,
  sizes: KindSizes,
  scales: KindScales = undefined,
  placementSizes: PlacementSizes = undefined,
  // Which placements count, when not all do: the brush asks only after its
  // own kind. The whole list is still what each one's transform is read
  // through, since a parent of another kind still carries its children.
  accept: (actor: Placement) => boolean = () => true,
): Placement | undefined {
  for (let i = actors.length - 1; i >= 0; i--) {
    const actor = actors[i];
    if (!positionOf(actor) || !accept(actor)) {
      continue;
    }
    const local = toLocalFrame(world, worldTransformOf(actor, actors, scales));
    const box = placementSize(actor, sizes, placementSizes);
    const hw = Math.max(box.width, MIN_HIT_SIZE) / 2;
    const hh = Math.max(box.height, MIN_HIT_SIZE) / 2;
    if (Math.abs(local.x) <= hw && Math.abs(local.y) <= hh) {
      return actor;
    }
  }
  return undefined;
}

/** A rectangle on the scene, by its edges. */
export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The upright rectangle around a placement as drawn, through its own
 * transform; none for one with no position, which is not on the canvas.
 */
export function boundsOf(
  actor: Placement,
  actors: readonly Placement[],
  sizes: KindSizes,
  scales: KindScales = undefined,
  placementSizes: PlacementSizes = undefined,
): Bounds | undefined {
  if (!positionOf(actor)) {
    return undefined;
  }
  const t = worldTransformOf(actor, actors, scales);
  const box = placementSize(actor, sizes, placementSizes);
  const a = t.rotation * DEG2RAD;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const shear = Math.tan(t.skew * DEG2RAD);
  // `toLocalFrame` run forwards: scale, rotate, shear, shift.
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => {
    const x = ((sx * box.width) / 2) * t.scale.x;
    const y = ((sy * box.height) / 2) * t.scale.y;
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    return {x: t.pos.x + rx, y: t.pos.y + ry + shear * rx};
  });
  const xs = corners.map(corner => corner.x);
  const ys = corners.map(corner => corner.y);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

/** Whether two rectangles share any area; touching edges do not. */
export const boundsOverlap = (a: Bounds, b: Bounds): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * The points a brush stroke passes through between two pointer samples,
 * `from` excluded and `to` included (specs/SHELL_PLAN.md, step 3).
 *
 * A fast drag reports samples tiles apart, and painting only where the
 * pointer was reported would leave gaps in the line. Half a tile apart, no
 * cell the segment crosses through its middle is missed.
 */
export function strokePoints(from: Vec, to: Vec, tile: Tile): Vec[] {
  const step = Math.min(tile.width, tile.height) / 2;
  const count = Math.max(
    1,
    Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step),
  );
  return Array.from({length: count}, (_, at) => ({
    x: from.x + ((to.x - from.x) * (at + 1)) / count,
    y: from.y + ((to.y - from.y) * (at + 1)) / count,
  }));
}

/**
 * The camera that shows `pos` comfortably, or nothing if this one already
 * does.
 *
 * Comfortably is inside a margin of the pane's edge: a point on the last
 * pixel is technically on screen and practically lost. When it has to move
 * the camera centers the point and keeps the zoom — a keyboard cycling the
 * selection should not also change how big everything is.
 */
export function panIntoView(
  view: View,
  size: Size,
  pos: Vec,
): View | undefined {
  if (size.w === 0 || size.h === 0) {
    return undefined;
  }
  const on = worldToScreen(view, pos);
  const mx = size.w * VISIBLE_MARGIN;
  const my = size.h * VISIBLE_MARGIN;
  if (on.x >= mx && on.x <= size.w - mx && on.y >= my && on.y <= size.h - my) {
    return undefined;
  }
  return {
    ...view,
    x: size.w / 2 - pos.x * view.scale,
    y: size.h / 2 - pos.y * view.scale,
  };
}

/**
 * The next (`+1`) or previous (`−1`) placed actor after the selected one, in
 * placement order and wrapping round.
 *
 * With nothing selected, `+1` starts at the first actor and `−1` at the last.
 * Only actors with a position take part — one without is not on the canvas,
 * and cycling onto it would select something nobody can see.
 */
export function nextSelection(
  actors: readonly Placement[],
  selectedId: string | null,
  dir: 1 | -1,
): Placement | undefined {
  const placed = actors.filter(actor => positionOf(actor));
  if (placed.length === 0) {
    return undefined;
  }
  const at = placed.findIndex(actor => actor.id === selectedId);
  const next =
    at === -1
      ? dir === 1
        ? 0
        : placed.length - 1
      : (at + dir + placed.length) % placed.length;
  return placed[next];
}

/**
 * Where the selection's Script button goes, in stage pixels: its top-left.
 *
 * Just outside the corner of the selection that is furthest up and to the
 * right ON SCREEN — the top-right corner, or for a turned box whichever corner
 * has come round to stand there — and `gap` pixels clear of it both ways, so
 * it covers neither the corner's grip nor the turn grip on its stalk above the
 * middle of the top edge. Then kept inside the stage, so a placement at the
 * edge of the view does not push its own button out of sight.
 *
 * `corners` are the selection's corners already in stage pixels; the caller
 * owns the box and the view, and this owns only where a button goes.
 */
export function scriptButtonAt(
  corners: readonly Vec[],
  button: Size,
  stage: Size,
  gap: number,
): Vec {
  // A turn of exactly 45° leaves two corners tied; the one further right is
  // the one further from the turn grip, which stands off the top edge.
  const reach = (at: Vec) => at.x - at.y;
  const corner = corners.reduce((best, at) =>
    reach(at) > reach(best) || (reach(at) === reach(best) && at.x > best.x)
      ? at
      : best,
  );
  return {
    x: clamp(corner.x + gap, gap, Math.max(gap, stage.w - button.w - gap)),
    y: clamp(
      corner.y - gap - button.h,
      gap,
      Math.max(gap, stage.h - button.h - gap),
    ),
  };
}
