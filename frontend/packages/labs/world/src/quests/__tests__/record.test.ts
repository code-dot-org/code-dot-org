import {beforeEach, describe, expect, it} from 'vitest';

import type {RunCount} from '../../engine/core/World';
import type {Game} from '../game';
import {clearQuests, loadQuests, saveQuests} from '../questStore';
import {
  accepted,
  activated,
  advance,
  NO_QUESTS,
  opened,
  questStates,
} from '../record';
import type {Quest} from '../types';

const QUEST: Quest = {
  id: 'doors',
  title: 'Doors',
  says: '',
  unlock: {kind: {wears: 'opens'}},
  needs: 'Make a door.',
  roles: {door: {wears: 'opens'}},
  steps: [
    {says: 'Place it', has: 'door', placed: 1},
    {
      says: 'Remove it',
      ran: {what: 'block', owner: 'world', id: 'remove actor', on: ['door']},
    },
  ],
  reward: [],
  rewardSays: '',
};
const SECRET: Quest = {
  ...QUEST,
  id: 'secret',
  hidden: true,
  unlock: {block: 'repeat'},
};
const QUESTS = [QUEST, SECRET];

const game = (placed: number): Game => ({
  kinds: [
    {id: 'door', path: 'actors/door', traits: new Set(['opens']), placed},
  ],
  blocks: [],
});
const NONE: Game = {kinds: [], blocks: []};
const REMOVED: RunCount[] = [
  {
    what: 'block',
    owner: 'world',
    id: 'remove actor',
    kinds: ['door'],
    count: 1,
  },
];

describe('a learner’s quests', () => {
  it('lists a locked quest, and not a hidden one', () => {
    expect(
      questStates(NO_QUESTS, QUESTS, NONE, []).map(state => state.status),
    ).toEqual(['locked', 'hidden']);
  });

  it('unlocks on the game, and is the same record when nothing changes', () => {
    expect(advance(NO_QUESTS, QUESTS, NONE, [], 5)).toBe(NO_QUESTS);
    const record = advance(NO_QUESTS, QUESTS, game(0), [], 5);
    expect(record.unlocked).toEqual({doors: 5});
    expect(advance(record, QUESTS, game(0), [], 9)).toBe(record);
    const [state] = questStates(record, QUESTS, game(1), []);
    expect(state).toMatchObject({
      status: 'unlocked',
      isNew: true,
      ticked: 1,
      unlockedAt: 5,
    });
  });

  it('stays unlocked when the game stops fitting', () => {
    const record = advance(NO_QUESTS, QUESTS, game(0), [], 5);
    expect(questStates(record, QUESTS, NONE, [])[0].status).toBe('unlocked');
  });

  it('completes once, and stays complete with its steps all ticked', () => {
    const record = advance(NO_QUESTS, QUESTS, game(1), REMOVED, 7);
    expect(record.completed).toEqual({doors: 7});
    const [state] = questStates(record, QUESTS, NONE, []);
    expect(state).toMatchObject({
      status: 'complete',
      ticked: 2,
      completedAt: 7,
    });
    expect(advance(record, QUESTS, NONE, [], 9)).toBe(record);
  });

  it('opens, activates one at a time, and accepts a reward once', () => {
    let record = advance(NO_QUESTS, QUESTS, game(1), [], 1);
    record = opened(record, ['doors']);
    expect(opened(record, ['doors'])).toBe(record);
    expect(questStates(record, QUESTS, game(1), [])[0].isNew).toBe(false);
    record = activated(record, 'doors');
    expect(questStates(record, QUESTS, game(1), [])[0].active).toBe(true);
    expect(accepted(record, 'doors')).toBe(record);
    record = accepted(advance(record, QUESTS, game(1), REMOVED, 2), 'doors');
    expect(record.active).toBeUndefined();
    expect(questStates(record, QUESTS, NONE, [])[0].status).toBe('accepted');
    expect(accepted(record, 'doors')).toBe(record);
  });
});

describe('keeping the quests', () => {
  beforeEach(clearQuests);

  it('reads back what it wrote', () => {
    const record = {
      unlocked: {doors: 5},
      opened: ['doors'],
      active: 'doors',
      completed: {doors: 9},
      accepted: [],
    };
    saveQuests(record);
    expect(loadQuests()).toEqual(record);
  });

  it('answers nothing for nothing, and for what it cannot read', () => {
    expect(loadQuests()).toBe(NO_QUESTS);
    window.localStorage.setItem('world-lab.quests', '{"version":0}');
    expect(loadQuests()).toBe(NO_QUESTS);
    window.localStorage.setItem('world-lab.quests', 'not json');
    expect(loadQuests()).toBe(NO_QUESTS);
  });
});
