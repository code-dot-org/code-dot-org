import {describe, expect, it} from 'vitest';

import {propValue, type Placement} from '../sceneModel';
import {
  starterFacingOf,
  starterSizeOf,
  withQuarterTurn,
  withStarterFacing,
  withStarterSize,
  STARTER_SCENE_SIZES,
  starterSceneSizeOf,
} from '../starterChoices';

const placed = (positional: Record<string, unknown> = {}): Placement => ({
  type: 'actors/player',
  id: 'player1',
  properties: {positional: {position: {x: 10, y: 20}, ...positional}},
});
const scaleOf = (actor: Placement) => propValue(actor, 'positional', 'scale');

describe('a starter level’s choices about a placement', () => {
  it('reads one that says nothing as medium, facing right', () => {
    expect(starterSizeOf(placed())).toBe('medium');
    expect(starterFacingOf(placed())).toBe('right');
  });

  it('writes a size as a scale the inspector could have typed', () => {
    const big = withStarterSize(placed(), 'big');
    expect(scaleOf(big)).toEqual({x: 2, y: 2});
    expect(starterSizeOf(big)).toBe('big');
    expect(scaleOf(withStarterSize(big, 'small'))).toEqual({x: 0.5, y: 0.5});
  });

  it('measures a size against the kind’s own scale', () => {
    const kind = {x: 2, y: 2};
    expect(starterSizeOf(placed(), kind)).toBe('medium');
    expect(scaleOf(withStarterSize(placed(), 'big', kind))).toEqual({
      x: 4,
      y: 4,
    });
  });

  it('mirrors to face left, and keeps the size', () => {
    const left = withStarterFacing(withStarterSize(placed(), 'big'), 'left');
    expect(scaleOf(left)).toEqual({x: -2, y: 2});
    expect(starterFacingOf(left)).toBe('left');
    expect(starterSizeOf(left)).toBe('big');
    // …and a size chosen after keeps the facing.
    expect(scaleOf(withStarterSize(left, 'small'))).toEqual({x: -0.5, y: 0.5});
    expect(withStarterFacing(left, 'left')).toBe(left);
  });

  it('reads a scale none of the three names as no size', () => {
    expect(starterSizeOf(placed({scale: {x: 1.3, y: 1.3}}))).toBeUndefined();
    expect(starterSizeOf(placed({scale: {x: 2, y: 1}}))).toBeUndefined();
  });

  it('turns a quarter at a time, from the nearest quarter', () => {
    expect(propValue(withQuarterTurn(placed()), 'positional', 'rotation')).toBe(
      90,
    );
    expect(
      propValue(
        withQuarterTurn(placed({rotation: 270})),
        'positional',
        'rotation',
      ),
    ).toBe(0);
    expect(
      propValue(
        withQuarterTurn(placed({rotation: 20})),
        'positional',
        'rotation',
      ),
    ).toBe(90);
  });
});

describe('a starter level’s scene sizes', () => {
  it('are one screen, and two and three across', () => {
    expect(STARTER_SCENE_SIZES).toEqual({small: 10, medium: 20, large: 30});
  });

  it('read a square scene at one of them, and nothing else', () => {
    expect(starterSceneSizeOf({width: 20, height: 20})).toBe('medium');
    expect(starterSceneSizeOf({width: 20, height: 10})).toBeUndefined();
    expect(starterSceneSizeOf({width: 16, height: 16})).toBeUndefined();
  });
});
