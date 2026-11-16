// A slider's step, made fine enough that its minimum is on the grid.

import {describe, expect, it} from 'vitest';

import {withinRange} from '../../../actors/editor/actorEdits';
import {alignedStep, niceStep} from '../FieldSlider';

describe('a slider step', () => {
  it('is the nice step when the minimum is already on it', () => {
    expect(alignedStep(0, 12)).toBe(niceStep(0, 12));
    expect(alignedStep(0, 1)).toBe(0.01);
  });

  it('is finer when the minimum is between its steps', () => {
    // 0.25 to 6 is a 0.1 step, which from 0.25 never reaches 1.
    expect(niceStep(0.25, 6)).toBe(0.1);
    expect(alignedStep(0.25, 6)).toBe(0.05);
  });

  it('lets a value on a round number be set', () => {
    const range = {min: 0.25, max: 6, step: alignedStep(0.25, 6)};
    expect(withinRange(1, range)).toBe(1);
    expect(withinRange(0.25, range)).toBe(0.25);
    expect(withinRange(5.99, range)).toBe(6);
  });
});
