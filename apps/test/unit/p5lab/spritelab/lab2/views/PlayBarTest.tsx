import {fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import {ArrowCross} from '@cdo/apps/p5lab/spritelab/lab2/views/components/PlayBar';
import {
  GAME_KEY_CODES,
  GameKey,
} from '@cdo/apps/p5lab/spritelab/lab2/views/playBar';

// Records each `onGameKey` call as a key event type and legacy key code,
// such as 'keydown:37'.
const keyEvents = () => {
  const seen: string[] = [];
  const onGameKey = (key: GameKey, down: boolean) =>
    seen.push(`${down ? 'keydown' : 'keyup'}:${GAME_KEY_CODES[key]}`);
  return {seen, onGameKey};
};

describe('ArrowCross keys', () => {
  let keys: ReturnType<typeof keyEvents>;
  beforeEach(() => {
    keys = keyEvents();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('holds the key from pointer down to pointer up', () => {
    render(<ArrowCross arrows="jump" onGameKey={keys.onGameKey} />);
    const jump = screen.getByRole('button', {name: 'Jump'});
    fireEvent.pointerDown(jump);
    fireEvent.pointerDown(jump);
    expect(keys.seen).toEqual(['keydown:38']);
    fireEvent.pointerUp(jump);
    expect(keys.seen).toEqual(['keydown:38', 'keyup:38']);
  });

  it('taps the key for a click with no press of its own', () => {
    jest.useFakeTimers();
    render(<ArrowCross arrows="steer" onGameKey={keys.onGameKey} />);
    const left = screen.getByRole('button', {name: 'Left'});
    fireEvent.click(left);
    expect(keys.seen).toEqual(['keydown:37']);
    jest.advanceTimersByTime(200);
    expect(keys.seen).toEqual(['keydown:37', 'keyup:37']);
    // The click after a real press adds nothing.
    fireEvent.pointerDown(left);
    fireEvent.pointerUp(left);
    fireEvent.click(left);
    jest.advanceTimersByTime(200);
    expect(keys.seen).toEqual([
      'keydown:37',
      'keyup:37',
      'keydown:37',
      'keyup:37',
    ]);
  });

  it('holds a tap until the timer and then two frames have passed', () => {
    jest.useFakeTimers();
    const frames: FrameRequestCallback[] = [];
    jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(cb => frames.push(cb));
    const runFrame = () => frames.shift()?.(0);
    render(<ArrowCross arrows="steer" onGameKey={keys.onGameKey} />);
    const left = screen.getByRole('button', {name: 'Left'});

    fireEvent.click(left);
    expect(keys.seen).toEqual(['keydown:37']);
    // Frames are not even asked for until the timer has passed.
    expect(frames).toHaveLength(0);
    jest.advanceTimersByTime(500);
    expect(keys.seen).toEqual(['keydown:37']);
    runFrame();
    expect(keys.seen).toEqual(['keydown:37']);
    runFrame();
    expect(keys.seen).toEqual(['keydown:37', 'keyup:37']);
  });

  it('lets a press that starts inside a tap keep the key', () => {
    jest.useFakeTimers();
    render(<ArrowCross arrows="steer" onGameKey={keys.onGameKey} />);
    const left = screen.getByRole('button', {name: 'Left'});
    fireEvent.click(left);
    jest.advanceTimersByTime(50);
    fireEvent.pointerDown(left);
    jest.advanceTimersByTime(500);
    expect(keys.seen).toEqual(['keydown:37']);
    fireEvent.pointerUp(left);
    expect(keys.seen).toEqual(['keydown:37', 'keyup:37']);
  });

  it('taps after a keyboard press, whose click never comes', () => {
    jest.useFakeTimers();
    render(<ArrowCross arrows="steer" onGameKey={keys.onGameKey} />);
    const left = screen.getByRole('button', {name: 'Left'});
    fireEvent.keyDown(left, {key: 'Enter'});
    fireEvent.keyUp(left, {key: 'Enter'});
    fireEvent.click(left);
    jest.advanceTimersByTime(200);
    expect(keys.seen).toEqual([
      'keydown:37',
      'keyup:37',
      'keydown:37',
      'keyup:37',
    ]);
  });

  it('holds the key from Enter down to up, and releases when it goes away', () => {
    const {rerender} = render(
      <ArrowCross arrows="steer" onGameKey={keys.onGameKey} />
    );
    const down = screen.getByRole('button', {name: 'Down'});
    fireEvent.keyDown(down, {key: 'Enter'});
    expect(keys.seen).toEqual(['keydown:40']);
    // The player gone mid-press: the cross goes with it.
    rerender(<ArrowCross arrows="none" onGameKey={keys.onGameKey} />);
    expect(keys.seen).toEqual(['keydown:40', 'keyup:40']);
  });

  it('keeps a key held when it is given a new handler', () => {
    const later: string[] = [];
    const {rerender} = render(
      <ArrowCross arrows="steer" onGameKey={keys.onGameKey} />
    );
    fireEvent.pointerDown(screen.getByRole('button', {name: 'Left'}));
    rerender(
      <ArrowCross
        arrows="steer"
        onGameKey={(key, down) => later.push(`${key}:${down}`)}
      />
    );
    expect(keys.seen).toEqual(['keydown:37']);
    fireEvent.pointerUp(screen.getByRole('button', {name: 'Left'}));
    expect(later).toEqual(['left:false']);
  });
});
