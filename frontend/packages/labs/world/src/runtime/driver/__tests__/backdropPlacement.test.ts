// Where a layer and its backdrop go once the camera has moved.
//
// The formulas would only restate themselves, so these check the
// relationships: a layer at depth `d` draws `d` times smaller about the view's
// middle and moves `1 ÷ d` as far as the camera, and a slot covers the view
// from every camera position at every depth.

import {describe, expect, it} from 'vitest';

import {VIEWPORT_HEIGHT, VIEWPORT_WIDTH} from '../../viewport';
import {
  layerTransform,
  coverSize,
  stretchedPlacement,
  tiledPlacement,
  type LayerMotion,
  type Shift,
} from '../backdropPlacement';

const VIEW = {x: VIEWPORT_WIDTH, y: VIEWPORT_HEIGHT};
const MIDDLE = {x: VIEWPORT_WIDTH / 2, y: VIEWPORT_HEIGHT / 2};
const NO_OFFSET = {x: 0, y: 0};
const at = (depth: number): LayerMotion => ({depth});

/** Where a layer's point lands on the screen, its camera never moving. */
const onScreen = (layer: LayerMotion | undefined, look: Shift, p: Shift) => {
  const pan = {x: look.x - MIDDLE.x, y: look.y - MIDDLE.y};
  const {scale, position} = layerTransform(layer, look, pan);
  return {x: position.x + p.x * scale, y: position.y + p.y * scale};
};

describe('layerTransform', () => {
  it('draws the point the camera looks at in the middle, at any depth', () => {
    const look = {x: 700, y: 300};
    for (const depth of [0.5, 1, 2, 4]) {
      expect(onScreen(at(depth), look, look)).toEqual(MIDDLE);
    }
  });

  it('draws a layer at depth 2 half size about the middle', () => {
    const look = {x: 700, y: 300};
    const p = {x: 800, y: 340};
    expect(onScreen(at(2), look, p)).toEqual({
      x: MIDDLE.x + 50,
      y: MIDDLE.y + 20,
    });
  });

  it('moves a layer at depth 2 half as far as the camera', () => {
    const p = {x: 400, y: 200};
    const before = onScreen(at(2), {x: 300, y: 200}, p);
    const after = onScreen(at(2), {x: 400, y: 260}, p);
    expect({x: after.x - before.x, y: after.y - before.y}).toEqual({
      x: -50,
      y: -30,
    });
  });

  it('is the camera’s own shift at depth 1', () => {
    expect(layerTransform(at(1), {x: 500, y: 300}, {x: 340, y: 140})).toEqual({
      scale: 1,
      position: {x: -340, y: -140},
    });
  });

  it('does not move a layer that is not there', () => {
    expect(layerTransform(undefined, {x: 500, y: 300}, {x: 9, y: 9})).toEqual({
      scale: 1,
      position: {x: 0, y: 0},
    });
  });
});

describe('a tiled slot', () => {
  it('covers exactly the view, wherever the camera looks, at any depth', () => {
    for (const depth of [0.5, 1, 2]) {
      for (const look of [MIDDLE, {x: 900, y: -400}]) {
        const {position, size} = tiledPlacement(
          at(depth),
          look,
          NO_OFFSET,
          VIEW,
        );
        const corner = onScreen(at(depth), look, {
          x: position.x - size.x / 2,
          y: position.y - size.y / 2,
        });
        expect(corner.x).toBeCloseTo(0);
        expect(corner.y).toBeCloseTo(0);
        expect(size.x / depth).toBeCloseTo(VIEW.x);
      }
    }
  });

  it('scrolls its picture with the world, and the author’s slide against it', () => {
    // A picture fixed to the layer: the texture point under the sprite's
    // corner is the layer point there, less the author's offset.
    const look = {x: MIDDLE.x + 80, y: MIDDLE.y + 40};
    expect(tiledPlacement(at(1), look, NO_OFFSET, VIEW).tile).toEqual({
      x: 80,
      y: 40,
    });
    expect(tiledPlacement(at(1), look, {x: 30, y: 10}, VIEW).tile).toEqual({
      x: 50,
      y: 30,
    });
  });

  it('is unmoved with a resting camera at depth 1, as it always was', () => {
    const {position, tile} = tiledPlacement(at(1), MIDDLE, NO_OFFSET, VIEW);
    expect(position).toEqual(MIDDLE);
    expect(tile).toEqual({x: 0, y: 0});
  });
});

describe('a stretched slot', () => {
  const SCENE = {x: VIEWPORT_WIDTH * 3, y: VIEWPORT_HEIGHT * 2};

  /** Camera positions whose view the picture fails to cover. */
  const uncovered = (
    depth: number,
    scene: Shift = SCENE,
    view: Shift = VIEW,
  ) => {
    const {position, size} = stretchedPlacement(
      at(depth),
      NO_OFFSET,
      scene,
      view,
    );
    const misses: string[] = [];
    for (let step = 0; step <= 20; step++) {
      const look = {
        x: view.x / 2 + (Math.max(0, scene.x - view.x) * step) / 20,
        y: view.y / 2 + (Math.max(0, scene.y - view.y) * step) / 20,
      };
      const pan = {x: look.x - view.x / 2, y: look.y - view.y / 2};
      const {scale, position: origin} = layerTransform(at(depth), look, pan);
      const left = origin.x + (position.x - size.x / 2) * scale;
      const top = origin.y + (position.y - size.y / 2) * scale;
      const right = left + size.x * scale;
      const bottom = top + size.y * scale;
      if (
        left > 1e-9 ||
        top > 1e-9 ||
        right < view.x - 1e-9 ||
        bottom < view.y - 1e-9
      ) {
        misses.push(`${look.x},${look.y}`);
      }
    }
    return misses;
  };

  it('stretches over the scene, centred on it, at depth 1', () => {
    const {position, size} = stretchedPlacement(at(1), NO_OFFSET, SCENE, VIEW);
    expect(size).toEqual(SCENE);
    expect(position).toEqual({x: SCENE.x / 2, y: SCENE.y / 2});
  });

  it('covers the view from every camera position, at every depth', () => {
    for (const depth of [0.5, 1, 2, 5]) {
      expect(uncovered(depth)).toEqual([]);
    }
  });

  it('covers a window of the world’s own size too', () => {
    const room = {x: 26 * 32, y: 16 * 32};
    for (const depth of [0.5, 1, 3]) {
      expect(uncovered(depth, {x: room.x * 2, y: room.y}, room)).toEqual([]);
    }
  });

  it('is one view at the view’s middle on a layer that is not there', () => {
    const {position, size} = stretchedPlacement(
      undefined,
      NO_OFFSET,
      SCENE,
      VIEW,
    );
    expect(size).toEqual(VIEW);
    expect(position).toEqual(MIDDLE);
  });

  it('still lets the author slide it off the edge', () => {
    const {position} = stretchedPlacement(at(1), {x: 30, y: 10}, SCENE, VIEW);
    expect(position).toEqual({x: SCENE.x / 2 + 30, y: SCENE.y / 2 + 10});
  });
});

describe('a picture covering a box', () => {
  it('fills a wide box across, and runs past it above and below', () => {
    expect(coverSize({x: 800, y: 400}, {x: 128, y: 128})).toEqual({
      x: 800,
      y: 800,
    });
  });

  it('fills a tall box up and down, and runs past it at the sides', () => {
    expect(coverSize({x: 300, y: 600}, {x: 200, y: 100})).toEqual({
      x: 1200,
      y: 600,
    });
  });

  it('is the box for a picture of the box’s shape, or of no size', () => {
    expect(coverSize({x: 640, y: 480}, {x: 320, y: 240})).toEqual({
      x: 640,
      y: 480,
    });
    expect(coverSize({x: 640, y: 480}, {x: 0, y: 0})).toEqual({
      x: 640,
      y: 480,
    });
  });
});
