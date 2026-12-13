// What a learner has done with the quests: which are unlocked, opened,
// completed and paid out, and which one is active. Kept for the learner, not
// for one game (specs/QUESTS_PLAN.md).

import type {RunCount} from '../engine/core/World';

import type {Game} from './game';
import {gameIs, judge} from './judge';
import type {Quest} from './types';

export interface QuestRecord {
  /** When each was unlocked, in milliseconds. */
  unlocked: Readonly<Record<string, number>>;
  /** Those seen in the panel: the rest are new. */
  opened: readonly string[];
  active?: string;
  /** When each was completed. */
  completed: Readonly<Record<string, number>>;
  /** Those whose reward was accepted. */
  accepted: readonly string[];
}

export const NO_QUESTS: QuestRecord = {
  unlocked: {},
  opened: [],
  completed: {},
  accepted: [],
};

export type QuestStatus =
  /** Locked, and not listed. */
  | 'hidden'
  | 'locked'
  | 'unlocked'
  /** Done, its reward not yet accepted. */
  | 'complete'
  | 'accepted';

export interface QuestState {
  quest: Quest;
  status: QuestStatus;
  /** Unlocked and never opened. */
  isNew: boolean;
  active: boolean;
  /** Steps ticked, from the first. All of them once complete. */
  ticked: number;
  unlockedAt?: number;
  completedAt?: number;
}

/**
 * The record after the game is looked at: what it unlocks, and what it
 * completes. The same record when it does neither.
 */
export function advance(
  record: QuestRecord,
  quests: readonly Quest[],
  game: Game,
  runs: readonly RunCount[],
  now: number,
): QuestRecord {
  let next = record;
  for (const quest of quests) {
    if (next.unlocked[quest.id] === undefined && gameIs(game, quest.unlock)) {
      next = {...next, unlocked: {...next.unlocked, [quest.id]: now}};
    }
    if (
      next.unlocked[quest.id] !== undefined &&
      next.completed[quest.id] === undefined &&
      judge(quest, game, runs).complete
    ) {
      next = {...next, completed: {...next.completed, [quest.id]: now}};
    }
  }
  return next;
}

export function questStates(
  record: QuestRecord,
  quests: readonly Quest[],
  game: Game,
  runs: readonly RunCount[],
): QuestState[] {
  return quests.map(quest => {
    const unlockedAt = record.unlocked[quest.id];
    const completedAt = record.completed[quest.id];
    const status: QuestStatus =
      completedAt !== undefined
        ? record.accepted.includes(quest.id)
          ? 'accepted'
          : 'complete'
        : unlockedAt !== undefined
          ? 'unlocked'
          : quest.hidden
            ? 'hidden'
            : 'locked';
    return {
      quest,
      status,
      isNew: status === 'unlocked' && !record.opened.includes(quest.id),
      active: record.active === quest.id && status !== 'accepted',
      ticked:
        status === 'unlocked'
          ? judge(quest, game, runs).ticked
          : completedAt !== undefined
            ? quest.steps.length
            : 0,
      unlockedAt,
      completedAt,
    };
  });
}

/** Mark quests as seen in the panel. */
export const opened = (
  record: QuestRecord,
  ids: readonly string[],
): QuestRecord => {
  const fresh = ids.filter(id => !record.opened.includes(id));
  return fresh.length
    ? {...record, opened: [...record.opened, ...fresh]}
    : record;
};

/** Make one quest the active one, or none. */
export const activated = (
  record: QuestRecord,
  id: string | undefined,
): QuestRecord => (record.active === id ? record : {...record, active: id});

/** Accept a completed quest's reward. */
export const accepted = (record: QuestRecord, id: string): QuestRecord =>
  record.completed[id] === undefined || record.accepted.includes(id)
    ? record
    : {
        ...record,
        accepted: [...record.accepted, id],
        active: record.active === id ? undefined : record.active,
      };
