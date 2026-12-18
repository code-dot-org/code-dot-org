import {
  gamepadKeys,
  GamepadState,
} from '@cdo/apps/p5lab/spritelab/lab2/views/gamepad';

function pad({
  axes = [0, 0],
  pressed = [],
  mapping = 'standard',
}: {
  axes?: number[];
  pressed?: number[];
  mapping?: string;
} = {}): GamepadState {
  return {
    mapping,
    axes,
    buttons: Array.from({length: 17}, (_, index) => ({
      pressed: pressed.includes(index),
    })),
  };
}

const keys = (...pads: (GamepadState | null)[]) =>
  Array.from(gamepadKeys(pads)).sort();

describe('gamepadKeys', () => {
  it('holds nothing for a gamepad at rest, or for none', () => {
    expect(keys(pad())).toEqual([]);
    expect(keys()).toEqual([]);
    expect(keys(null, null)).toEqual([]);
  });

  it('steers with the left stick once it is tilted halfway', () => {
    expect(keys(pad({axes: [-1, 0]}))).toEqual(['left']);
    expect(keys(pad({axes: [0.5, 0]}))).toEqual(['right']);
    expect(keys(pad({axes: [0, -0.8]}))).toEqual(['up']);
    expect(keys(pad({axes: [0, 0.8]}))).toEqual(['down']);
    expect(keys(pad({axes: [0.49, -0.49]}))).toEqual([]);
  });

  it('holds two keys for a diagonal', () => {
    expect(keys(pad({axes: [0.8, -0.8]}))).toEqual(['right', 'up']);
  });

  it('steers with the direction pad of a standard gamepad', () => {
    expect(keys(pad({pressed: [12]}))).toEqual(['up']);
    expect(keys(pad({pressed: [13]}))).toEqual(['down']);
    expect(keys(pad({pressed: [14]}))).toEqual(['left']);
    expect(keys(pad({pressed: [15]}))).toEqual(['right']);
  });

  it('presses space with the bottom face button', () => {
    expect(keys(pad({pressed: [0]}))).toEqual(['space']);
    expect(keys(pad({pressed: [1, 2, 3]}))).toEqual([]);
  });

  it('reads only the stick and first button of a gamepad with another layout', () => {
    const other = pad({axes: [-1, 0], pressed: [0, 12, 15], mapping: ''});
    expect(keys(other)).toEqual(['left', 'space']);
  });

  it('reads a gamepad with fewer axes and buttons than the standard', () => {
    expect(keys({mapping: '', axes: [], buttons: []})).toEqual([]);
  });

  it('holds the keys of every connected gamepad', () => {
    expect(keys(pad({axes: [1, 0]}), null, pad({pressed: [0]}))).toEqual([
      'right',
      'space',
    ]);
  });
});
