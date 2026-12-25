import {
  arrowSetFor,
  GAME_KEY_CODES,
  sendGameKey,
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
    expect(GAME_KEY_CODES).toEqual({
      left: 37,
      up: 38,
      right: 39,
      down: 40,
      space: 32,
    });
  });
});

describe('sendGameKey', () => {
  const sink = () => ({
    notifyKeyCodeDown: jest.fn(),
    notifyKeyCodeUp: jest.fn(),
  });

  it('presses and releases the key by its legacy code', () => {
    const p5 = sink();
    sendGameKey(p5, 'left', true);
    expect(p5.notifyKeyCodeDown.mock.calls).toEqual([[37]]);
    expect(p5.notifyKeyCodeUp).not.toHaveBeenCalled();
    sendGameKey(p5, 'up', false);
    expect(p5.notifyKeyCodeUp.mock.calls).toEqual([[38]]);
    expect(p5.notifyKeyCodeDown).toHaveBeenCalledTimes(1);
  });

  it('does nothing while there is no game', () => {
    expect(() => sendGameKey(undefined, 'left', true)).not.toThrow();
    expect(() => sendGameKey(null, 'left', false)).not.toThrow();
  });
});
