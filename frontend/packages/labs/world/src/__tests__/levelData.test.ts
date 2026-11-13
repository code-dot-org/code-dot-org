// A level's switches, and what each is when the level says nothing.

import {describe, expect, it} from 'vitest';

import {showsChipStacks} from '../levelData';

describe('chip stacks', () => {
  it('are on unless the level turns them off', () => {
    expect(showsChipStacks(undefined)).toBe(true);
    expect(showsChipStacks({levelData: {}} as never)).toBe(true);
    expect(showsChipStacks({levelData: {chipStacks: false}} as never)).toBe(
      false,
    );
  });
});
