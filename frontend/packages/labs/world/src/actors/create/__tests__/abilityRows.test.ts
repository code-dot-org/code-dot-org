import {describe, expect, it} from 'vitest';

import {
  NO_EDITS,
  withAdded,
  withTaken,
  withTold,
  type AbilityRow,
} from '../abilityRows';

const row = (id: string, choices?: string[]): AbilityRow => ({
  id,
  name: id,
  about: '',
  group: 'Things',
  has: false,
  fits: true,
  ...(choices
    ? {
        question: 'Whom?',
        choices: choices.map(value => ({value, name: value})),
      }
    : {}),
});

describe('ability edits', () => {
  it('adds a row told its first choice', () => {
    expect(withAdded(NO_EDITS, row('chases', ['actors/hero']))).toEqual({
      removed: [],
      picks: {picked: ['chases'], answers: {chases: 'actors/hero'}},
    });
  });

  it('takes an added row back off without marking it removed', () => {
    const added = withAdded(NO_EDITS, row('hops'));
    expect(withTaken(added, row('hops'))).toEqual(NO_EDITS);
  });

  it('marks a row the actor came with as removed', () => {
    expect(withTaken(NO_EDITS, row('hops')).removed).toEqual(['hops']);
  });

  it('tells a held row someone else by taking it off and adding it again', () => {
    const told = withTold(NO_EDITS, row('chases', ['a', 'b']), 'b');
    expect(told).toEqual({
      removed: ['chases'],
      picks: {picked: ['chases'], answers: {chases: 'b'}},
    });
  });
});
