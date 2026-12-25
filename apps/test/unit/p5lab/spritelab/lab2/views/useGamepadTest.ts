import {renderHook} from '@testing-library/react-hooks';

import {GamepadState} from '@cdo/apps/p5lab/spritelab/lab2/views/gamepad';
import useGamepad from '@cdo/apps/p5lab/spritelab/lab2/views/useGamepad';

const pad = (axes: number[], pressed: number[] = []): GamepadState => ({
  mapping: 'standard',
  axes,
  buttons: Array.from({length: 17}, (_, index) => ({
    pressed: pressed.includes(index),
  })),
});

describe('useGamepad', () => {
  let pads: (GamepadState | null)[];
  let frames: Map<number, FrameRequestCallback>;
  let lastFrameId: number;
  const onGameKey = jest.fn();
  const getGamepads = jest.fn(() => pads);
  const nextFrame = () => {
    const due = [...frames.values()];
    frames.clear();
    due.forEach(frame => frame(0));
  };
  const connect = () => window.dispatchEvent(new Event('gamepadconnected'));

  beforeEach(() => {
    pads = [];
    frames = new Map();
    lastFrameId = 0;
    onGameKey.mockClear();
    getGamepads.mockClear();
    Object.defineProperty(navigator, 'getGamepads', {
      value: getGamepads,
      configurable: true,
    });
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      frames.set(++lastFrameId, callback);
      return lastFrameId;
    });
    jest
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation(id => void frames.delete(id));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (navigator as {getGamepads?: unknown}).getGamepads;
  });

  it('reads nothing until a gamepad is connected', () => {
    renderHook(() => useGamepad(true, onGameKey));
    expect(frames.size).toBe(0);
    pads = [pad([1, 0])];
    connect();
    expect(onGameKey.mock.calls).toEqual([['right', true, false]]);
    expect(frames.size).toBe(1);
  });

  it('sends a held key on every read, as a repeat after the first', () => {
    pads = [pad([0, 0], [0])];
    renderHook(() => useGamepad(true, onGameKey));
    nextFrame();
    nextFrame();
    expect(onGameKey.mock.calls).toEqual([
      ['space', true, false],
      ['space', true, true],
      ['space', true, true],
    ]);
  });

  it('releases a key once when it is let go', () => {
    pads = [pad([0, 0], [0])];
    renderHook(() => useGamepad(true, onGameKey));
    pads = [pad([-1, 0])];
    nextFrame();
    pads = [pad([0, 0])];
    nextFrame();
    nextFrame();
    expect(onGameKey.mock.calls).toEqual([
      ['space', true, false],
      ['left', true, false],
      ['space', false, false],
      ['left', false, false],
    ]);
  });

  it('releases what is held when the gamepad goes away, and stops reading', () => {
    pads = [pad([1, 0])];
    renderHook(() => useGamepad(true, onGameKey));
    pads = [null];
    nextFrame();
    expect(onGameKey.mock.calls).toEqual([
      ['right', true, false],
      ['right', false, false],
    ]);
    expect(frames.size).toBe(0);
  });

  it('releases what is held when it is turned off', () => {
    pads = [pad([1, 0])];
    const view = renderHook(({enabled}) => useGamepad(enabled, onGameKey), {
      initialProps: {enabled: true},
    });
    view.rerender({enabled: false});
    expect(onGameKey.mock.calls).toEqual([
      ['right', true, false],
      ['right', false, false],
    ]);
    expect(frames.size).toBe(0);
    pads = [pad([-1, 0])];
    connect();
    expect(onGameKey).toHaveBeenCalledTimes(2);
  });

  it('releases what is held when it unmounts', () => {
    pads = [pad([1, 0])];
    const view = renderHook(() => useGamepad(true, onGameKey));
    view.unmount();
    expect(onGameKey.mock.calls).toEqual([
      ['right', true, false],
      ['right', false, false],
    ]);
    expect(frames.size).toBe(0);
  });

  it('does not read while turned off', () => {
    pads = [pad([1, 0])];
    renderHook(() => useGamepad(false, onGameKey));
    connect();
    expect(getGamepads).not.toHaveBeenCalled();
    expect(onGameKey).not.toHaveBeenCalled();
  });

  it('uses the newest handler without releasing a held key', () => {
    pads = [pad([1, 0])];
    const later = jest.fn();
    const view = renderHook(({handler}) => useGamepad(true, handler), {
      initialProps: {handler: onGameKey},
    });
    view.rerender({handler: later});
    expect(onGameKey.mock.calls).toEqual([['right', true, false]]);
    pads = [pad([0, 0])];
    nextFrame();
    expect(later.mock.calls).toEqual([['right', false, false]]);
  });

  it('holds nothing where the page may not read gamepads', () => {
    getGamepads.mockImplementation(() => {
      throw new DOMException('not allowed', 'SecurityError');
    });
    renderHook(() => useGamepad(true, onGameKey));
    expect(onGameKey).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it('holds nothing in a browser without gamepads', () => {
    delete (navigator as {getGamepads?: unknown}).getGamepads;
    expect(() => renderHook(() => useGamepad(true, onGameKey))).not.toThrow();
    expect(onGameKey).not.toHaveBeenCalled();
  });
});
