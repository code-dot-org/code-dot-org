import {describe, expect, it, vi} from 'vitest';

import type {Blockly} from '@code-dot-org/blockly';

import {
  clearAddButtons,
  drawAddButtons,
  drawAddEventBox,
} from '../addSectionButtons';

const workspaceWith = (canvas: SVGGElement) =>
  ({
    getCanvas: () => canvas,
    getRenderer: () => ({
      getConstants: () => ({
        CORNER_RADIUS: 8,
        NOTCH_OFFSET_LEFT: 15,
        NOTCH_WIDTH: 15,
        NOTCH: {pathRight: 'l -6,4 -3,0 -6,-4'},
      }),
    }),
  }) as unknown as Blockly.WorkspaceSvg;

const canvas = () =>
  document.createElementNS('http://www.w3.org/2000/svg', 'g');

describe('the way to add an event', () => {
  it('is one box in a starter level, with a dimple in its foot', () => {
    const into = canvas();
    const onPress = vi.fn();
    drawAddEventBox(workspaceWith(into), 120, onPress);
    const buttons = into.querySelectorAll('[role="button"]');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute('aria-label')).toBe('Add Event');
    expect(into.querySelector('path')?.getAttribute('d')).toContain(
      'H 30 l -6,4 -3,0 -6,-4',
    );
    expect(into.querySelector('i')?.className).toBe('fa-solid fa-plus');
    expect(into.textContent).toBe('Add Event');
  });

  it('opens the list for its gap, by pointer or key', () => {
    const into = canvas();
    const onPress = vi.fn();
    drawAddEventBox(workspaceWith(into), 120, onPress);
    const button = into.querySelector('[role="button"]')!;
    button.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    button.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onPress.mock.calls.map(call => call[0])).toEqual([120, 120]);
  });

  it('replaces the "+" in every gap, and goes when cleared', () => {
    const into = canvas();
    const workspace = workspaceWith(into);
    drawAddButtons(workspace, [10, 60, 110], vi.fn());
    expect(into.querySelectorAll('[role="button"]')).toHaveLength(3);
    drawAddEventBox(workspace, 110, vi.fn());
    expect(into.querySelectorAll('[role="button"]')).toHaveLength(1);
    clearAddButtons(workspace);
    expect(into.childElementCount).toBe(0);
  });
});
