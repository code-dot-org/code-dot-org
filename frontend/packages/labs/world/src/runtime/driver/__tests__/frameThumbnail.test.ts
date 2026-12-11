import {describe, expect, it} from 'vitest';

import {fitInSquare, thumbnailArea} from '../../thumbnailFit';

describe('a picture in a thumbnail’s square', () => {
  it('fills a square picture’s square', () => {
    expect(fitInSquare(32, 32, 64)).toEqual({
      x: 0,
      y: 0,
      width: 64,
      height: 64,
    });
  });

  it('keeps a wide picture wide, centred down the square', () => {
    expect(fitInSquare(64, 16, 64)).toEqual({
      x: 0,
      y: 24,
      width: 64,
      height: 16,
    });
  });

  it('keeps a tall picture tall, centred across the square', () => {
    expect(fitInSquare(20, 40, 64)).toEqual({
      x: 16,
      y: 0,
      width: 32,
      height: 64,
    });
  });
});

describe('the picture taken back out of a thumbnail', () => {
  it('is the fitted part of a square thumbnail, for a box of its shape', () => {
    expect(
      thumbnailArea({width: 64, height: 64}, {width: 20, height: 32}),
    ).toEqual({x: 12, y: 0, width: 40, height: 64});
  });

  it('is all of a square thumbnail for a square box', () => {
    expect(
      thumbnailArea({width: 64, height: 64}, {width: 32, height: 32}),
    ).toEqual({x: 0, y: 0, width: 64, height: 64});
  });

  it('is all of a drawn actor’s thumbnail, which is its own shape', () => {
    expect(
      thumbnailArea({width: 96, height: 24}, {width: 96, height: 24}),
    ).toEqual({x: 0, y: 0, width: 96, height: 24});
  });
});
