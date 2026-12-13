// Every starter ability is sorted (specs/STARTER_OPENING_PLAN.md).

import {describe, expect, it} from 'vitest';

import {ABILITY_TAGS, GAME_KINDS, suitsKind} from '../gameKind';
import {STARTER_VERBS} from '../starterMode';

describe('the abilities’ tags', () => {
  it('cover every starter ability, and nothing else', () => {
    expect(Object.keys(ABILITY_TAGS).sort()).toEqual(
      [...new Set(STARTER_VERBS.map(verb => verb.id))].sort(),
    );
  });

  it('give each kind of game a way to move', () => {
    for (const kind of GAME_KINDS) {
      expect(
        STARTER_VERBS.some(
          verb =>
            ABILITY_TAGS[verb.id].group === 'moving' &&
            ABILITY_TAGS[verb.id].suits.length === 1 &&
            suitsKind(verb.id, kind),
        ),
      ).toBe(true);
    }
  });
});
