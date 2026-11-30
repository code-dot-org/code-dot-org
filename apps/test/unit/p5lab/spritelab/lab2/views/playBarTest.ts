import {
  arrowSetFor,
  GAME_KEY_CODES,
} from '@cdo/apps/p5lab/spritelab/lab2/views/playBar';

describe('arrowSetFor', () => {
  it('offers Jump in a platform scene with gravity, either way up', () => {
    expect(arrowSetFor({platformer: true, gravity: 0.75})).toBe('jump');
    expect(arrowSetFor({platformer: true, gravity: -0.75})).toBe('jumpDown');
  });

  it('steers up and down when weightless', () => {
    expect(arrowSetFor({platformer: true, gravity: 0})).toBe('steer');
  });

  it('offers no arrows in a story scene', () => {
    expect(arrowSetFor({platformer: false, gravity: 0.75})).toBe('none');
  });
});

describe('GAME_KEY_CODES', () => {
  it('names each game key by the legacy code p5 reads', () => {
    expect(GAME_KEY_CODES).toEqual({left: 37, up: 38, right: 39, down: 40});
  });
});
