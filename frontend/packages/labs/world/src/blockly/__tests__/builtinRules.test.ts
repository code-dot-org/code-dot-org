import {describe, expect, it} from 'vitest';

import {FOUNDATION_RULES} from '../../engine/builders/WorldBuilder';
import {BUILTIN_RULES} from '../builtinMeta';

describe('the built-in rules', () => {
  // A trait an actor file names resolves only through this list; one left
  // off it elects nothing, silently.
  it('include every rule a world has without asking', () => {
    expect(BUILTIN_RULES.map(rule => rule.id).sort()).toEqual(
      FOUNDATION_RULES.map(rule => rule.id).sort(),
    );
  });
});
