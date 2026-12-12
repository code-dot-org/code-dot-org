// The gamepad under the preview: what it shows, and what a press holds.

import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {Gamepad} from '../Gamepad';

const layout = {
  dpad: {up: false, down: false, left: true, right: true},
  jump: 'space',
  action: 'e',
};

describe('the gamepad', () => {
  beforeEach(() => window.localStorage.clear());

  it('holds a key while a button is held, and lets go after', () => {
    const onKey = vi.fn();
    render(<Gamepad layout={layout} onKey={onKey} />);
    const jump = screen.getByRole('button', {name: 'Jump, Space'});

    fireEvent.pointerDown(jump, {pointerId: 1});
    expect(onKey).toHaveBeenLastCalledWith('space', true);
    fireEvent.pointerUp(jump, {pointerId: 1});
    expect(onKey).toHaveBeenLastCalledWith('space', false);
    expect(onKey).toHaveBeenCalledTimes(2);
  });

  it('works from the keyboard too, by Enter or Space on a button', () => {
    const onKey = vi.fn();
    render(<Gamepad layout={layout} onKey={onKey} />);
    const action = screen.getByRole('button', {name: 'Action, E'});

    fireEvent.keyDown(action, {key: 'Enter'});
    fireEvent.keyUp(action, {key: 'Enter'});
    expect(onKey.mock.calls).toEqual([
      ['e', true],
      ['e', false],
    ]);
  });

  it('offers only the arrows the game reads', () => {
    render(<Gamepad layout={layout} onKey={() => {}} />);
    expect(screen.getByRole('button', {name: 'Left Arrow'})).toBeEnabled();
    expect(screen.getByRole('button', {name: 'Up Arrow'})).toBeDisabled();
  });

  it('swaps its sides, and remembers that it did', () => {
    const {unmount} = render(<Gamepad layout={layout} onKey={() => {}} />);
    const swap = screen.getByRole('button', {name: 'Swap sides'});
    expect(swap).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(swap);
    expect(swap).toHaveAttribute('aria-pressed', 'true');
    unmount();
    render(<Gamepad layout={layout} onKey={() => {}} />);
    expect(screen.getByRole('button', {name: 'Swap sides'})).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows only what there is: no swap without both sides', () => {
    render(<Gamepad layout={{jump: 'space'}} onKey={() => {}} />);
    expect(screen.queryByRole('button', {name: 'Swap sides'})).toBeNull();
    expect(screen.queryByRole('group', {name: 'Arrows'})).toBeNull();
  });
});
