import {describe, expect, it} from 'vitest';

import type {Raster} from '../../../imageEditor/tools';
import {
  cropRaster,
  flattenRaster,
  pictureName,
  squareRaster,
  stripOf,
} from '../buildPicture';
import {findOpaqueBounds, keyOutBackground, keyOutColor} from '../keyOut';
import {characterPrompt, picturePrompt, posePrompt} from '../prompts';

type RGBA = [number, number, number, number];

/** A raster of `width` by `height`, painted by `at`. */
const raster = (
  width: number,
  height: number,
  at: (x: number, y: number) => RGBA,
): Raster => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(at(x, y), (y * width + x) * 4);
    }
  }
  return {width, height, data};
};
const alphaAt = (r: Raster, x: number, y: number) =>
  r.data[(y * r.width + x) * 4 + 3];

const MAGENTA: RGBA = [255, 0, 255, 255];
const BLUE: RGBA = [0, 0, 200, 255];
const CLEAR: RGBA = [0, 0, 0, 0];

describe('keying a backdrop out', () => {
  it('clears what joins the corner, and keeps the subject', () => {
    // A blue square on magenta, with magenta inside it the fill cannot reach.
    const r = raster(6, 6, (x, y) =>
      x >= 1 && x <= 4 && y >= 1 && y <= 4
        ? x === 2 && y === 2
          ? MAGENTA
          : BLUE
        : MAGENTA,
    );
    keyOutBackground(r.data, r.width, r.height);
    expect(alphaAt(r, 0, 0)).toBe(0);
    expect(alphaAt(r, 1, 1)).toBe(255);
    expect(alphaAt(r, 2, 2)).toBe(255);
  });

  it('clears a named colour everywhere, enclosed or not', () => {
    const r = raster(6, 6, (x, y) =>
      x >= 1 && x <= 4 && y >= 1 && y <= 4
        ? x === 2 && y === 2
          ? MAGENTA
          : BLUE
        : MAGENTA,
    );
    keyOutColor(r.data, r.width, r.height, [255, 0, 255]);
    expect(alphaAt(r, 0, 0)).toBe(0);
    expect(alphaAt(r, 2, 2)).toBe(0);
    expect(alphaAt(r, 4, 4)).toBe(255);
  });
});

describe('what is left', () => {
  it('is cropped to what it draws', () => {
    const r = raster(5, 5, (x, y) =>
      x >= 1 && x <= 2 && y === 3 ? BLUE : CLEAR,
    );
    const out = cropRaster(r);
    expect([out.width, out.height]).toEqual([2, 1]);
  });

  it('is stretched to a square of its longer side when it is a block', () => {
    const RED: RGBA = [255, 0, 0, 255];
    const wide = raster(4, 2, (_x, y) => (y === 0 ? BLUE : RED));
    const out = squareRaster(wide);
    expect([out.width, out.height]).toEqual([4, 4]);
    const rowColor = (y: number) => [...out.data.slice(y * 16, y * 16 + 4)];
    expect([0, 1, 2, 3].map(rowColor)).toEqual([BLUE, BLUE, RED, RED]);
    const square = raster(3, 3, () => BLUE);
    expect(squareRaster(square)).toBe(square);
  });

  it('is laid on the ground when it is a place', () => {
    const out = flattenRaster(
      raster(1, 1, () => CLEAR),
      [0, 0, 0],
    );
    expect([...out.data]).toEqual([0, 0, 0, 255]);
  });
});

describe('a character’s strip', () => {
  /** A frame with a blue box at the given columns and rows. */
  const frame = (left: number, right: number, top: number, bottom: number) =>
    raster(10, 10, (x, y) =>
      x >= left && x <= right && y >= top && y <= bottom ? BLUE : CLEAR,
    );

  it('crops every frame alike and stands each on its cell’s floor', () => {
    const frames = [
      frame(3, 5, 2, 7),
      frame(3, 5, 2, 7),
      frame(2, 6, 2, 7),
      // A jump: higher, and its toes below the floor are not the floor.
      frame(3, 5, 0, 8),
      frame(3, 5, 1, 6),
    ];
    const {raster: strip, cell} = stripOf(frames);
    // Across 2..6 (5 wide), down 0..7 (8 tall): a cell of 8.
    expect(cell).toBe(8);
    expect([strip.width, strip.height]).toEqual([40, 8]);
    // The standing frame's feet are on the cell's bottom row.
    const bounds = findOpaqueBounds(strip.data, strip.width, strip.height);
    expect(bounds?.bottom).toBe(7);
  });
});

describe('names and prompts', () => {
  it('names a picture by its words', () => {
    expect(pictureName('character', {creature: 'cat'})).toBe('cat');
    expect(
      pictureName('character', {
        adjective: 'spooky',
        creature: 'cat',
        clothing: 'hat',
      }),
    ).toBe('spooky-cat-hat');
    expect(pictureName('object', {thing: 'coin'})).toBe('coin');
  });

  it('shows what the model was asked for one picture', () => {
    const asked = picturePrompt('A fiery coin', 'object');
    expect(asked).toMatch(/^A fiery coin\. Render as crisp pixel art/);
    expect(asked).toContain('32x32 pixel grid');
    expect(picturePrompt('A block of slimy magma', 'block')).toContain(
      'one square of solid ground',
    );
  });

  it('shows the key colour a character was drawn on', () => {
    expect(characterPrompt('A cat')).toContain('pure magenta');
    expect(characterPrompt('A green-skinned witch')).toContain('pure magenta');
    expect(characterPrompt('A pink robot')).toContain('pure bright green');
    expect(posePrompt('A cat')).toContain('[pose]');
  });
});
