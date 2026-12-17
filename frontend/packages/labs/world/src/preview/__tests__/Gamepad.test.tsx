// The gamepad under the preview: what it shows, and what a press holds.

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {Gamepad} from '../Gamepad';

const layout = {
  dpad: {up: false, down: false, left: true, right: true},
  jump: 'space',
  action: 'e',
};

describe('the gamepad', () => {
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

  it('keeps the browser menu shut through a long press', () => {
    render(<Gamepad layout={layout} onKey={vi.fn()} />);
    const jump = screen.getByRole('button', {name: 'Jump, Space'});

    fireEvent.pointerDown(jump, {pointerId: 1});
    // fireEvent says false when the event was cancelled.
    expect(fireEvent.contextMenu(jump)).toBe(false);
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

  it('puts the arrows on the side asked, and a joystick in their place', () => {
    const {container, unmount} = render(
      <Gamepad layout={layout} onKey={() => {}} side="right" />,
    );
    expect(container.querySelector('section')?.className).toMatch(/mirrored/);
    unmount();
    render(<Gamepad layout={layout} onKey={() => {}} stick />);
    expect(screen.getByRole('group', {name: 'Joystick'})).toBeInTheDocument();
    expect(screen.queryByRole('group', {name: 'Arrows'})).toBeNull();
  });

  it('holds the arrow a joystick is dragged toward, one at a time', () => {
    // jsdom has no PointerEvent, and a fired one keeps no coordinates
    // without it.
    if (!('PointerEvent' in window)) {
      class StandIn extends MouseEvent {
        pointerId: number;
        constructor(type: string, init: PointerEventInit = {}) {
          super(type, init);
          this.pointerId = init.pointerId ?? 0;
        }
      }
      Object.assign(window, {PointerEvent: StandIn});
    }
    const onKey = vi.fn();
    render(<Gamepad layout={layout} onKey={onKey} stick />);
    const stick = screen.getByRole('group', {name: 'Joystick'});
    // jsdom lays nothing out, so the stick's middle is at the origin.
    fireEvent.pointerDown(stick, {pointerId: 1, clientX: -30, clientY: 4});
    expect(onKey.mock.calls).toEqual([['left arrow', true]]);
    // Upward, which this game does not read: let go, hold nothing.
    fireEvent.pointerMove(stick, {pointerId: 1, clientX: 0, clientY: -30});
    fireEvent.pointerUp(stick, {pointerId: 1});
    expect(onKey.mock.calls).toEqual([
      ['left arrow', true],
      ['left arrow', false],
    ]);
  });

  it('is no wider than it is told, and fills its row told nothing', () => {
    const {rerender} = render(<Gamepad layout={layout} onKey={vi.fn()} />);
    const pad = screen.getByRole('region', {name: 'Gamepad'})
      .firstElementChild as HTMLElement;
    expect(pad.style.maxWidth).toBe('');
    rerender(<Gamepad layout={layout} onKey={vi.fn()} maxWidth={640} />);
    expect(pad.style.maxWidth).toBe('640px');
  });

  it('shows only what there is', () => {
    render(<Gamepad layout={{jump: 'space'}} onKey={() => {}} />);
    expect(screen.queryByRole('group', {name: 'Arrows'})).toBeNull();
    expect(screen.queryByRole('button', {name: /^Action/})).toBeNull();
  });
});
