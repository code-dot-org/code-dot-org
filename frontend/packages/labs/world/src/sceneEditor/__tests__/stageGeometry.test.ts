// The scene stage's arithmetic, asked the questions the handlers ask.
//
// None of this could be tested while it lived inside `SceneStage`: jsdom gives
// a canvas no size, so the camera never initialised and every gesture
// returned before doing anything. Each function here is a fact about a
// document, a camera and a point, and each test is one of those facts —
// most of them the one that was easy to get wrong and invisible when it was.

import {describe, expect, it} from 'vitest';

import {placementKey} from '../../blockly/scenePlacements';
import type {Placement, Transform, View} from '../sceneModel';
import {
  boundsOf,
  boundsOverlap,
  cellAt,
  cursorStep,
  drawnSize,
  fitView,
  hitTest,
  strokePoints,
  placementSize,
  rememberedPicture,
  scriptButtonAt,
  type Remembered,
  MAX_SCALE,
  MIN_HIT_SIZE,
  MIN_SCALE,
  nextSelection,
  panIntoView,
  screenToWorld,
  snapPoint,
  snapToTile,
  steppedBy,
  toLocalFrame,
  worldToScreen,
  zoomToward,
} from '../stageGeometry';

const TILE = {width: 32, height: 32};

/** A placement at a point, with whatever else the properties say. */
const at = (
  id: string,
  x: number,
  y: number,
  more: Record<string, unknown> = {},
  type = 'actors/coin',
): Placement => ({
  type,
  id,
  properties: {positional: {position: {x, y}, ...more}},
});

describe('fitView', () => {
  it('centers the scene with a rim of outside round it', () => {
    // 320 wide into 800 by 600: the height is the tighter fit, 600/320, and
    // the padding takes 8% off that. What is left over is split evenly.
    const view = fitView(800, 600, {w: 320, h: 320});
    expect(view.scale).toBeCloseTo((600 / 320) * 0.92, 6);
    expect(view.x).toBeCloseTo((800 - 320 * view.scale) / 2, 6);
    expect(view.y).toBeCloseTo((600 - 320 * view.scale) / 2, 6);
  });

  it('never zooms past the limits, however small or large the scene', () => {
    expect(fitView(800, 600, {w: 10, h: 10}).scale).toBe(MAX_SCALE);
    expect(fitView(800, 600, {w: 100_000, h: 100_000}).scale).toBe(MIN_SCALE);
  });
});

describe('the camera', () => {
  const view: View = {scale: 2, x: 100, y: 50};

  it('scenes screen to world and back', () => {
    const world = screenToWorld(view, 300, 250);
    expect(world).toEqual({x: 100, y: 100});
    expect(worldToScreen(view, world)).toEqual({x: 300, y: 250});
  });

  it('zooms toward the cursor, keeping what is under it where it is', () => {
    // THE PIN. A zoom that kept the origin fixed would slide whatever you were
    // looking at out from under the pointer. So: the world point under the
    // cursor before is the world point under it after, at any zoom.
    const before = screenToWorld(view, 640, 480);
    const zoomed = zoomToward(view, 640, 480, -300);
    expect(zoomed.scale).toBeGreaterThan(view.scale);
    const after = screenToWorld(zoomed, 640, 480);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it('stops at the zoom limits', () => {
    expect(zoomToward(view, 0, 0, -1e6).scale).toBe(MAX_SCALE);
    expect(zoomToward(view, 0, 0, 1e6).scale).toBe(MIN_SCALE);
  });
});

describe('snapToTile', () => {
  it('lands on the center of the cell, not its corner', () => {
    // An actor's position IS its center, so a snapped actor sits in one cell
    // rather than straddling four.
    expect(snapToTile({x: 33, y: 63}, TILE, false)).toEqual({x: 48, y: 48});
    expect(snapToTile({x: 0, y: 0}, TILE, false)).toEqual({x: 16, y: 16});
  });

  it('respects a tile that is not square', () => {
    expect(snapToTile({x: 70, y: 70}, {width: 64, height: 16}, false)).toEqual({
      x: 96,
      y: 72,
    });
  });

  it('is a whole pixel when freed', () => {
    expect(snapToTile({x: 33.4, y: 63.6}, TILE, true)).toEqual({x: 33, y: 64});
  });

  it('lands a BOX on the lines, not in a cell', () => {
    // A 96 by 32 Button on a 32 grid: three cells wide, one tall, with its
    // left edge on a line. Centred in a cell it would straddle four
    // (specs/BOXES_PLAN.md).
    const button = {width: 96, height: 32};
    expect(snapToTile({x: 50, y: 20}, TILE, false, button)).toEqual({
      x: 48,
      y: 16,
    });
  });

  it('keeps an odd-sized box on the lines by its EDGE', () => {
    // 48 wide on a 32 grid does not fit the grid, and is the case that makes
    // centring awkward: edges at 8 and 56 either way. Edge-snapped it starts
    // on a line and ends where it ends.
    const half = {width: 48, height: 48};
    const at = snapToTile({x: 40, y: 40}, TILE, false, half);
    expect(at).toEqual({x: 56, y: 56});
    expect(at.x - half.width / 2).toBe(32); // the left edge, on a line
  });

  it('goes to the NEAREST line, so a box one pixel off settles back', () => {
    const box = {width: 64, height: 64};
    expect(snapToTile({x: 65, y: 31}, TILE, false, box)).toEqual({
      x: 64,
      y: 32,
    });
  });

  it('lands a small thing with no box on the nearest quarter tile', () => {
    // 16 square on a 32 grid: a cell's quadrants (8, 24), its middle (16),
    // its edges and its corners (0, 32).
    const pebble = {width: 16, height: 16, middle: true} as const;
    expect(snapToTile({x: 9, y: 22}, TILE, false, pebble)).toEqual({
      x: 8,
      y: 24,
    });
    expect(snapToTile({x: 17, y: 45}, TILE, false, pebble)).toEqual({
      x: 16,
      y: 48,
    });
    expect(snapToTile({x: 30, y: 62}, TILE, false, pebble)).toEqual({
      x: 32,
      y: 64,
    });
  });

  it('quarters only the axis it is small along', () => {
    // A post 16 wide and a tile tall: by the quarter across, in a cell down.
    const post = {width: 16, height: 32, middle: true} as const;
    expect(snapToTile({x: 25, y: 30}, TILE, false, post)).toEqual({
      x: 24,
      y: 16,
    });
  });

  it('steps a small thing a quarter tile on an arrow', () => {
    const pebble = {width: 16, height: 16, middle: true} as const;
    expect(steppedBy({x: 16, y: 16}, TILE, 1, 0, false, pebble)).toEqual({
      x: 24,
      y: 16,
    });
  });

  it('leaves a box alone when freed, like anything else', () => {
    expect(
      snapToTile({x: 33.4, y: 63.6}, TILE, true, {
        width: 96,
        height: 32,
      }),
    ).toEqual({x: 33, y: 64});
  });
});

describe('snapPoint', () => {
  it('is the nearest crossing — where a resize handle lands', () => {
    expect(snapPoint({x: 33, y: 63}, TILE, false)).toEqual({x: 32, y: 64});
  });

  it('is a whole pixel when freed', () => {
    expect(snapPoint({x: 33.4, y: 63.6}, TILE, true)).toEqual({x: 33, y: 64});
  });
});

describe('a thing bigger than a tile', () => {
  const boulder = {width: 64, height: 64, middle: true as const};

  it('lands its middle on a grid crossing, or on a cell’s center', () => {
    // Two tiles across on a crossing covers four whole cells.
    expect(snapToTile({x: 30, y: 35}, TILE, false, boulder)).toEqual({
      x: 32,
      y: 32,
    });
    expect(snapToTile({x: 45, y: 50}, TILE, false, boulder)).toEqual({
      x: 48,
      y: 48,
    });
  });

  it('snaps each way by its own length', () => {
    const plank = {width: 64, height: 32, middle: true as const};
    expect(snapToTile({x: 30, y: 30}, TILE, false, plank)).toEqual({
      x: 32,
      y: 16,
    });
  });

  it('steps half a tile', () => {
    expect(steppedBy({x: 32, y: 32}, TILE, 1, 0, false, boulder)).toEqual({
      x: 48,
      y: 32,
    });
  });
});

describe('steppedBy', () => {
  it('moves a whole tile and stays on the grid', () => {
    expect(steppedBy({x: 48, y: 48}, TILE, 1, 0, false)).toEqual({
      x: 80,
      y: 48,
    });
    expect(steppedBy({x: 48, y: 48}, TILE, 0, -1, false)).toEqual({
      x: 48,
      y: 16,
    });
  });

  it('brings an off-grid actor onto it with its first step', () => {
    // Snapped after the move, not before: a nudge is a grid gesture.
    expect(steppedBy({x: 50, y: 41}, TILE, 1, 0, false)).toEqual({
      x: 80,
      y: 48,
    });
  });

  it('takes a box the same way a drag does', () => {
    // The keyboard's nudge and the pointer's drag are one gesture said twice,
    // so a Button steps a tile and keeps its left edge on a line either way
    // (specs/BOXES_PLAN.md).
    expect(
      steppedBy({x: 56, y: 16}, TILE, 1, 0, false, {
        width: 96,
        height: 32,
      }),
    ).toEqual({x: 80, y: 16});
  });

  it('is one pixel when freed, from wherever it was', () => {
    expect(steppedBy({x: 50, y: 41}, TILE, -1, 0, true)).toEqual({
      x: 49,
      y: 41,
    });
  });
});

describe('drawnSize', () => {
  it('is the kind’s declared size, or a tile when it declares none', () => {
    const sizes = {'actors/bar': {width: 64, height: 8}};
    expect(drawnSize(sizes, 'actors/bar')).toEqual({width: 64, height: 8});
    expect(drawnSize(sizes, 'actors/coin')).toEqual({width: 32, height: 32});
    expect(drawnSize(undefined, 'actors/coin')).toEqual({
      width: 32,
      height: 32,
    });
  });

  it('is the placement’s own size when it was made one', () => {
    // A Label made 200 wide in the inspector is a 200-wide Label in the game,
    // and was drawn at the kind's 96 here — which is what made the inspector's
    // width field look inert.
    const sizes = {'actors/label': {width: 96, height: 24}};
    expect(drawnSize(sizes, 'actors/label', {width: 200, height: 24})).toEqual({
      width: 200,
      height: 24,
    });
    expect(
      drawnSize(undefined, 'actors/label', {width: 200, height: 24}),
    ).toEqual({width: 200, height: 24});
  });
});

describe('placementSize', () => {
  const sizes = {'actors/label': {width: 96, height: 24}};

  it('is the kind’s size for a placement that overrides nothing', () => {
    const plain = at('a', 100, 100, {}, 'actors/label');
    expect(placementSize(plain, sizes)).toEqual({width: 96, height: 24});
    expect(placementSize(plain, sizes, {})).toEqual({width: 96, height: 24});
  });

  it('is its own size for a placement that has one, by its key', () => {
    const wide: Placement = {
      type: 'actors/label',
      id: 'w',
      properties: {
        positional: {position: {x: 100, y: 100}},
        hasABox: {width: 200},
      },
    };
    const key = placementKey(wide.type, wide.properties)!;
    expect(
      placementSize(wide, sizes, {[key]: {width: 200, height: 24}}),
    ).toEqual({width: 200, height: 24});
    // …and the kind's until the sandbox has answered for it.
    expect(placementSize(wide, sizes, {})).toEqual({width: 96, height: 24});
  });
});

describe('toLocalFrame', () => {
  const base: Transform = {
    pos: {x: 100, y: 100},
    scale: {x: 1, y: 1},
    rotation: 0,
    skew: 0,
  };

  it('is the offset from the actor when it is drawn plainly', () => {
    expect(toLocalFrame({x: 110, y: 95}, base)).toEqual({x: 10, y: -5});
  });

  it('undoes a rotation', () => {
    // A quarter turn: what is to the actor's right on screen was above it in
    // its own frame.
    const local = toLocalFrame({x: 110, y: 100}, {...base, rotation: 90});
    expect(local.x).toBeCloseTo(0, 9);
    expect(local.y).toBeCloseTo(-10, 9);
  });

  it('undoes a scale', () => {
    const local = toLocalFrame(
      {x: 120, y: 100},
      {...base, scale: {x: 2, y: 1}},
    );
    expect(local).toEqual({x: 10, y: 0});
  });

  it('undoes a skew, so the frame follows the sheared shape', () => {
    // A 45° vertical shear draws the point (10, 0) of the sprite at (10, 10)
    // on the canvas. Asking about (110, 110) must therefore answer (10, 0).
    const local = toLocalFrame({x: 110, y: 110}, {...base, skew: 45});
    expect(local.x).toBeCloseTo(10, 9);
    expect(local.y).toBeCloseTo(0, 9);
  });

  it('does not divide by a zero scale', () => {
    const local = toLocalFrame(
      {x: 110, y: 100},
      {...base, scale: {x: 0, y: 0}},
    );
    expect(Number.isFinite(local.x)).toBe(true);
  });
});

describe('hitTest', () => {
  it('finds the actor whose box the point is in', () => {
    const actors = [at('a', 48, 48), at('b', 144, 48)];
    expect(hitTest(actors, {x: 50, y: 40}, undefined)?.id).toBe('a');
    expect(hitTest(actors, {x: 140, y: 60}, undefined)?.id).toBe('b');
    expect(hitTest(actors, {x: 96, y: 48}, undefined)).toBeUndefined();
  });

  it('asks only after the ones it is told to', () => {
    // The brush: a coin under a ground block is still a coin to erase.
    const actors = [
      at('coin', 48, 48, {}, 'actors/coin'),
      at('ground', 48, 48, {}, 'actors/ground'),
    ];
    expect(hitTest(actors, {x: 48, y: 48}, undefined)?.id).toBe('ground');
    expect(
      hitTest(
        actors,
        {x: 48, y: 48},
        undefined,
        undefined,
        undefined,
        actor => actor.type === 'actors/coin',
      )?.id,
    ).toBe('coin');
  });

  it('prefers the one drawn last where two overlap', () => {
    // Actors draw in array order, so the last is on top and is the one a
    // click on the overlap should grab.
    const actors = [at('under', 48, 48), at('over', 56, 48)];
    expect(hitTest(actors, {x: 52, y: 48}, undefined)?.id).toBe('over');
  });

  it('reaches a little further than a thin actor is drawn', () => {
    // A bar eight pixels tall is an eight-pixel target otherwise. The reach
    // is MIN_HIT_SIZE; the drawn size is still eight.
    const sizes = {'actors/bar': {width: 64, height: 8}};
    const actors = [at('bar', 100, 100, {}, 'actors/bar')];
    const reach = MIN_HIT_SIZE / 2;
    expect(hitTest(actors, {x: 100, y: 100 + reach - 0.5}, sizes)?.id).toBe(
      'bar',
    );
    expect(
      hitTest(actors, {x: 100, y: 100 + reach + 0.5}, sizes),
    ).toBeUndefined();
  });

  it('reaches as far as the kind scales itself, not as far as one tile', () => {
    // THE REPORTED BUG, measured. An actor whose file says `set scale of this
    // to x 1 y 2` stores nothing under `positional.scale` — a placement holds
    // only what it overrides — so the editor filled in a scale of one and drew
    // a two-tile actor as a square.
    const sizes = {'actors/totem': {width: 32, height: 32}};
    const scales = {'actors/totem': {x: 1, y: 2}};
    const actors = [at('totem', 100, 100, {}, 'actors/totem')];

    // A point one tile below the middle is outside a square and inside a
    // two-tile actor.
    expect(hitTest(actors, {x: 100, y: 128}, sizes)).toBeUndefined();
    expect(hitTest(actors, {x: 100, y: 128}, sizes, scales)?.id).toBe('totem');
  });

  it('lets a placement override the kind, the way setting a property does', () => {
    // Setting a property REPLACES its value in the game rather than
    // multiplying it, so an override is the answer and not a factor over the
    // kind's own.
    const sizes = {'actors/totem': {width: 32, height: 32}};
    const scales = {'actors/totem': {x: 1, y: 2}};
    const actors = [
      at('totem', 100, 100, {scale: {x: 1, y: 1}}, 'actors/totem'),
    ];

    expect(hitTest(actors, {x: 100, y: 128}, sizes, scales)).toBeUndefined();
  });

  it('follows a skewed sprite rather than the box it would sit in unskewed', () => {
    // THE ONE THAT MOTIVATED THE INVERSION. Sheared 45° down to the right,
    // the sprite's top-right corner is drawn well below where an unskewed
    // box would put it. A point there is inside the sprite and outside the
    // naive box; a point at the naive box's top-right is outside the sprite.
    const actors = [at('s', 100, 100, {skew: 45})];
    expect(hitTest(actors, {x: 114, y: 114 + 14}, undefined)?.id).toBe('s');
    expect(hitTest(actors, {x: 114, y: 100 - 14}, undefined)).toBeUndefined();
  });

  it('follows a rotated sprite that is not square', () => {
    // A 64-by-8 bar turned upright: hittable up and down, not across.
    const sizes = {'actors/bar': {width: 64, height: 8}};
    const actors = [at('bar', 100, 100, {rotation: 90}, 'actors/bar')];
    expect(hitTest(actors, {x: 100, y: 128}, sizes)?.id).toBe('bar');
    expect(hitTest(actors, {x: 128, y: 100}, sizes)).toBeUndefined();
  });

  it('finds a child where its parent puts it', () => {
    // A child stores its place in its parent's frame; the canvas draws it
    // through the parent, and the hit test asks the same function.
    const dialog = at('Dialog', 100, 100);
    const ok: Placement = {
      type: 'actors/coin',
      id: 'OK',
      properties: {positional: {parent: 'Dialog', position: {x: 60, y: 30}}},
    };
    expect(hitTest([dialog, ok], {x: 160, y: 130}, undefined)?.id).toBe('OK');
    expect(hitTest([dialog, ok], {x: 60, y: 30}, undefined)).toBeUndefined();
  });

  it('cannot hit an actor with no position', () => {
    const ghost: Placement = {type: 'actors/coin', id: 'g', properties: {}};
    expect(hitTest([ghost], {x: 0, y: 0}, undefined)).toBeUndefined();
  });

  it('reaches as far as the placement was made, not as far as its kind', () => {
    // The same box the placement is drawn in: a Label made 200 wide is
    // clickable across all 200, and the kind's 96 would miss its ends.
    const sizes = {'actors/label': {width: 96, height: 24}};
    const wide: Placement = {
      type: 'actors/label',
      id: 'w',
      properties: {
        positional: {position: {x: 100, y: 100}},
        hasABox: {width: 200},
      },
    };
    const key = placementKey(wide.type, wide.properties)!;
    const own = {[key]: {width: 200, height: 24}};
    expect(hitTest([wide], {x: 190, y: 100}, sizes)).toBeUndefined();
    expect(hitTest([wide], {x: 190, y: 100}, sizes, undefined, own)?.id).toBe(
      'w',
    );
  });
});

describe('panIntoView', () => {
  const view: View = {scale: 1, x: 0, y: 0};
  const size = {w: 800, h: 600};

  it('leaves a camera alone that already shows the point comfortably', () => {
    expect(panIntoView(view, size, {x: 400, y: 300})).toBeUndefined();
    // Just inside the 15% margin still counts.
    expect(panIntoView(view, size, {x: 121, y: 91})).toBeUndefined();
  });

  it('centers a point in the margin or off the pane, keeping the zoom', () => {
    // On the last pixel is technically on screen and practically lost.
    const moved = panIntoView({...view, scale: 2}, size, {x: 1000, y: 10});
    expect(moved?.scale).toBe(2);
    expect(worldToScreen(moved!, {x: 1000, y: 10})).toEqual({x: 400, y: 300});
  });

  it('does nothing for a pane with no size yet', () => {
    expect(panIntoView(view, {w: 0, h: 0}, {x: 5000, y: 5000})).toBeUndefined();
  });
});

describe('nextSelection', () => {
  const actors = [
    at('a', 0, 0),
    {type: 'actors/coin', id: 'nowhere', properties: {}},
    at('b', 0, 0),
    at('c', 0, 0),
  ];

  it('walks forward and back, wrapping round', () => {
    expect(nextSelection(actors, 'a', 1)?.id).toBe('b');
    expect(nextSelection(actors, 'c', 1)?.id).toBe('a');
    expect(nextSelection(actors, 'a', -1)?.id).toBe('c');
  });

  it('starts at either end from nothing', () => {
    expect(nextSelection(actors, null, 1)?.id).toBe('a');
    expect(nextSelection(actors, null, -1)?.id).toBe('c');
  });

  it('never lands on an actor that is not on the canvas', () => {
    // `nowhere` has no position and is skipped in both directions.
    expect(nextSelection(actors, 'a', 1)?.id).toBe('b');
    expect(nextSelection(actors, 'b', -1)?.id).toBe('a');
  });

  it('is nothing for an empty scene', () => {
    expect(nextSelection([], null, 1)).toBeUndefined();
  });
});

describe('rememberedPicture', () => {
  // Pictures stand in for images here; the memory never looks inside one.
  const memory = () => new Map<string, Remembered<string>>();
  const picture = (image: string, width = 96): Remembered<string> => ({
    image,
    size: {width, height: 24},
  });

  it('draws the placement’s own picture, and keeps it', () => {
    const seen = memory();
    expect(rememberedPicture(seen, 'a', 'k1', picture('one'))).toEqual(
      picture('one'),
    );
    expect(seen.get('a')).toEqual(picture('one'));
  });

  it('keeps drawing the last picture while a new key has none', () => {
    // THE FLASH. The first keystroke gives the placement a key nothing has
    // painted yet; drawing the kind's picture meanwhile made every edit
    // revert to the default and snap back a second later.
    const seen = memory();
    rememberedPicture(seen, 'a', 'k1', picture('one'));
    expect(rememberedPicture(seen, 'a', 'k2', undefined)).toEqual(
      picture('one'),
    );
  });

  it('takes the new picture the moment it arrives', () => {
    const seen = memory();
    rememberedPicture(seen, 'a', 'k1', picture('one'));
    rememberedPicture(seen, 'a', 'k2', undefined);
    expect(rememberedPicture(seen, 'a', 'k2', picture('two', 200))).toEqual(
      picture('two', 200),
    );
    expect(seen.get('a')).toEqual(picture('two', 200));
  });

  it('is the kind’s picture, and forgets, for a placement with no key', () => {
    // Clearing a Label's words leaves it overriding nothing, and it should
    // show the kind's words rather than the last ones typed.
    const seen = memory();
    rememberedPicture(seen, 'a', 'k1', picture('one'));
    expect(rememberedPicture(seen, 'a', undefined, undefined)).toBeUndefined();
    expect(seen.has('a')).toBe(false);
  });

  it('has nothing for a placement it has never drawn', () => {
    expect(rememberedPicture(memory(), 'a', 'k1', undefined)).toBeUndefined();
  });

  it('remembers per placement, not per kind', () => {
    const seen = memory();
    rememberedPicture(seen, 'a', 'k1', picture('one'));
    expect(rememberedPicture(seen, 'b', 'k2', undefined)).toBeUndefined();
  });
});

describe('scriptButtonAt', () => {
  const button = {w: 60, h: 24};
  const stage = {w: 800, h: 600};
  // A box from (100,200) to (300,300), its corners in no particular order.
  const square = [
    {x: 100, y: 200},
    {x: 300, y: 200},
    {x: 300, y: 300},
    {x: 100, y: 300},
  ];

  it('sits just outside the top-right corner, clear of it both ways', () => {
    expect(scriptButtonAt(square, button, stage, 8)).toEqual({
      x: 308,
      y: 200 - 8 - 24,
    });
  });

  it('takes whichever corner a turn has brought to the top right', () => {
    // A diamond: a square turned 45°. Its right point is furthest up-and-right.
    const diamond = [
      {x: 200, y: 150},
      {x: 260, y: 210},
      {x: 200, y: 270},
      {x: 140, y: 210},
    ];
    expect(scriptButtonAt(diamond, button, stage, 8)).toEqual({
      x: 268,
      y: 210 - 8 - 24,
    });
  });

  it('stays inside the stage at its edges', () => {
    const atTopRight = square.map(at => ({x: at.x + 480, y: at.y - 200}));
    expect(scriptButtonAt(atTopRight, button, stage, 8)).toEqual({
      x: 800 - 60 - 8,
      y: 8,
    });
  });
});

describe('strokePoints', () => {
  const tile = {width: 32, height: 32};

  it('reaches every cell between two samples a fast drag reports', () => {
    const points = strokePoints({x: 16, y: 16}, {x: 16 + 32 * 3, y: 16}, tile);
    // Half a tile apart, the last where the pointer is, the first not where
    // it was.
    expect(points).toHaveLength(6);
    expect(points.at(-1)).toEqual({x: 112, y: 16});
    expect(points[0]).toEqual({x: 32, y: 16});
    const cells = new Set(points.map(point => Math.floor(point.x / 32)));
    expect([...cells]).toEqual([1, 2, 3]);
  });

  it('is the one point for a sample that did not move far', () => {
    expect(strokePoints({x: 0, y: 0}, {x: 3, y: 4}, tile)).toEqual([
      {x: 3, y: 4},
    ]);
  });
});

describe('the keyboard cursor, with an actor in hand', () => {
  const tile = {width: 32, height: 32};
  const extent = {w: 320, h: 320};

  it('starts in the middle of the scene, whichever arrow it was', () => {
    expect(cursorStep(null, tile, extent, 1, 0)).toEqual({x: 176, y: 176});
  });

  it('moves a cell, and never off the scene', () => {
    expect(cursorStep({x: 176, y: 176}, tile, extent, 1, 0)).toEqual({
      x: 208,
      y: 176,
    });
    expect(cursorStep({x: 16, y: 16}, tile, extent, -1, 0)).toEqual({
      x: 16,
      y: 16,
    });
    expect(cursorStep({x: 304, y: 304}, tile, extent, 0, 1)).toEqual({
      x: 304,
      y: 304,
    });
  });

  it('keeps a box inside the scene by its edges', () => {
    // A Button is 96 by 32: its middle can go no nearer the right edge than
    // half of it.
    const box = {width: 96, height: 32};
    expect(cursorStep({x: 272, y: 16}, tile, extent, 1, 0, box)).toEqual({
      x: 272,
      y: 16,
    });
  });

  it('names a cell from one, by its top left corner', () => {
    expect(cellAt({x: 16, y: 16}, tile)).toEqual({column: 1, row: 1});
    expect(cellAt({x: 80, y: 48}, tile, {width: 96, height: 32})).toEqual({
      column: 2,
      row: 2,
    });
  });
});

describe('boundsOf', () => {
  it('is the drawn box around the position, scaled', () => {
    const actors = [at('a', 100, 50, {scale: {x: 2, y: 1}})];
    expect(boundsOf(actors[0], actors, undefined)).toEqual({
      left: 68,
      top: 34,
      right: 132,
      bottom: 66,
    });
  });

  it('grows to hold a turned box', () => {
    const actors = [at('a', 0, 0, {rotation: 45})];
    const bounds = boundsOf(actors[0], actors, undefined)!;
    expect(bounds.right).toBeCloseTo(16 * Math.SQRT2);
    expect(bounds.top).toBeCloseTo(-16 * Math.SQRT2);
  });

  it('is nothing for a placement with no position', () => {
    const loose: Placement = {type: 'actors/coin', id: 'a'};
    expect(boundsOf(loose, [loose], undefined)).toBeUndefined();
  });
});

describe('boundsOverlap', () => {
  const box = (left: number, top: number) => ({
    left,
    top,
    right: left + 32,
    bottom: top + 32,
  });

  it('is true for shared area and false for edges that only touch', () => {
    expect(boundsOverlap(box(0, 0), box(16, 16))).toBe(true);
    expect(boundsOverlap(box(0, 0), box(32, 0))).toBe(false);
    expect(boundsOverlap(box(0, 0), box(0, 64))).toBe(false);
  });
});
