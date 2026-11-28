// Where the posed picture goes in the preview's box
// (specs/ANIMATION_EDITOR_PLAN.md, step 6).

import {describe, expect, it} from 'vitest';

import type {PlacementLook} from '../../../runtime/messages';
import {posePlacement} from '../posePaint';

const AT_REST: PlacementLook = {
  opacity: 1,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  effects: [],
};

describe('a posed picture’s place in the box', () => {
  it('is centred at rest, its longer side half the box', () => {
    expect(posePlacement(AT_REST, {width: 32, height: 16}, 200)).toEqual({
      x: 100,
      y: 100,
      width: 100,
      height: 50,
      scaleX: 1,
      scaleY: 1,
      turn: 0,
      opacity: 1,
    });
  });

  it('moves, scales and turns with the drawing, in the actor’s units', () => {
    const at = posePlacement(
      {...AT_REST, drawn: {x: 8, y: -16, scale: 2, turn: 45}},
      {width: 32, height: 32},
      128,
    );
    // Two box pixels to a world unit.
    expect(at).toMatchObject({x: 80, y: 32, scaleX: 2, scaleY: 2, turn: 45});
  });

  it('adds the actor’s own scale and turn, which a trait’s track moves', () => {
    const at = posePlacement(
      {
        ...AT_REST,
        scaleX: 2,
        scaleY: 0.5,
        rotation: 90,
        drawn: {x: 0, y: 0, scale: 2, turn: 10},
      },
      {width: 32, height: 32},
      128,
    );
    expect(at).toMatchObject({scaleX: 4, scaleY: 1, turn: 100});
  });

  it('keeps opacity between none and whole, and fits an unmeasured actor', () => {
    const at = posePlacement({...AT_REST, opacity: 1.5}, undefined, 100);
    expect(at).toMatchObject({opacity: 1, width: 50, height: 50});
    expect(
      posePlacement({...AT_REST, opacity: -1}, undefined, 100).opacity,
    ).toBe(0);
  });
});
