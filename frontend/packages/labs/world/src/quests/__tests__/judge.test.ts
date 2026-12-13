import {describe, expect, it} from 'vitest';

import type {RunCount} from '../../engine/core/World';
import type {Game, GameKind} from '../game';
import {gameIs, judge} from '../judge';
import type {Quest} from '../types';

const kind = (id: string, traits: string[], placed = 0): GameKind => ({
  id,
  path: `actors/${id}`,
  traits: new Set(traits),
  placed,
});

const quest = (over: Partial<Quest>): Quest => ({
  id: 'q',
  title: 'Q',
  says: '',
  unlock: {kind: {wears: 'opens'}},
  needs: '',
  roles: {},
  steps: [],
  reward: [],
  rewardSays: '',
  ...over,
});

const ran = (id: string, kinds: string[], count = 1): RunCount => ({
  what: 'block',
  owner: 'world',
  id,
  kinds,
  count,
});

const DOORS: Quest = quest({
  roles: {player: {wears: 'moves'}, door: {wears: 'opens'}},
  steps: [
    {says: 'Place a door', has: 'door', placed: 1},
    {
      says: 'Hear the touch',
      block: {type: 'touch', names: ['player', 'door']},
    },
    {
      says: 'Remove it',
      ran: {what: 'block', owner: 'world', id: 'remove actor', on: ['door']},
    },
  ],
});

describe('judging a quest', () => {
  const game = (blocks: Game['blocks'], placedB = 1): Game => ({
    kinds: [
      kind('hero', ['moves']),
      kind('doorA', ['opens'], 1),
      kind('doorB', ['opens'], placedB),
    ],
    blocks,
  });
  const touching = (door: string) => ({
    type: 'touch',
    under: [],
    names: new Set(['hero', door]),
  });

  it('ticks nothing when a role cannot be filled', () => {
    expect(
      judge(DOORS, {kinds: [kind('hero', ['moves'])], blocks: []}, []),
    ).toEqual({ticked: 0, complete: false});
  });

  it('finds the door that fits the later step, not the first found', () => {
    expect(judge(DOORS, game([touching('doorB')]), [])).toEqual({
      ticked: 2,
      complete: false,
    });
  });

  it('does not join one door’s block to another door’s removal', () => {
    const runs = [ran('remove actor', ['doorA'])];
    expect(judge(DOORS, game([touching('doorB')]), runs).ticked).toBe(2);
    expect(judge(DOORS, game([touching('doorA')]), runs)).toEqual({
      ticked: 3,
      complete: true,
    });
  });

  it('does not tick a step ahead of the one before it', () => {
    const runs = [ran('remove actor', ['doorA'])];
    expect(judge(DOORS, game([]), runs).ticked).toBe(1);
  });

  it('never gives two roles one kind', () => {
    const twins = quest({
      roles: {one: {wears: 'opens'}, other: {wears: 'opens'}},
      steps: [
        {says: '', has: 'one'},
        {says: '', has: 'other'},
      ],
    });
    expect(
      judge(twins, {kinds: [kind('doorA', ['opens'])], blocks: []}, []).ticked,
    ).toBe(0);
    expect(judge(twins, game([]), []).complete).toBe(true);
  });

  it('adds up the runs that fit, and wants them under a block where told', () => {
    const many = quest({
      roles: {door: {wears: 'opens'}},
      steps: [
        {says: '', block: {type: 'add', under: 'repeat'}},
        {
          says: '',
          ran: {what: 'block', owner: 'world', id: 'add actor', times: 3},
        },
      ],
    });
    const loose = {type: 'add', under: ['hat'], names: new Set<string>()};
    const looped = {...loose, under: ['repeat', 'hat']};
    const runs = [ran('add actor', ['doorA'], 2), ran('add actor', ['hero'])];
    expect(judge(many, game([loose]), runs).ticked).toBe(0);
    expect(judge(many, game([looped]), runs).complete).toBe(true);
    expect(judge(many, game([looped]), runs.slice(0, 1)).ticked).toBe(1);
  });

  it('reads an unlock from the kinds and the blocks', () => {
    expect(gameIs(game([]), {kind: {wears: 'opens'}})).toBe(true);
    expect(gameIs(game([]), {kind: {wears: 'flies'}})).toBe(false);
    expect(
      gameIs(game([]), {kind: {all: [{wears: 'opens'}, {placed: 2}]}}),
    ).toBe(false);
    expect(gameIs(game([touching('doorA')]), {block: 'touch'})).toBe(true);
    expect(
      gameIs(game([]), {any: [{block: 'touch'}, {kind: {not: {placed: 1}}}]}),
    ).toBe(true);
  });
});
