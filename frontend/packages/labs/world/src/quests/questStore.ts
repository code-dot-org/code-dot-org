// Where a learner's quests are kept, for now: the browser, as lesson
// progress is (`progression/progressStore`). The account is the real answer.

import {NO_QUESTS, type QuestRecord} from './record';

const KEY = 'world-lab.quests';
/** Raised when a stored record can no longer be read as it was written. */
const VERSION = 1;

interface Stored extends QuestRecord {
  version: number;
}

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((one): one is string => typeof one === 'string')
    : [];

const times = (value: unknown): Record<string, number> =>
  value && typeof value === 'object'
    ? Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, number] => typeof entry[1] === 'number',
        ),
      )
    : {};

/** Whatever was stored, or nothing. Never throws. */
export const loadQuests = (): QuestRecord => {
  try {
    const raw = window.localStorage.getItem(KEY);
    const stored = raw ? (JSON.parse(raw) as Partial<Stored>) : undefined;
    if (!stored || stored.version !== VERSION) {
      return NO_QUESTS;
    }
    return {
      unlocked: times(stored.unlocked),
      opened: strings(stored.opened),
      completed: times(stored.completed),
      accepted: strings(stored.accepted),
      ...(typeof stored.active === 'string' ? {active: stored.active} : {}),
    };
  } catch {
    return NO_QUESTS;
  }
};

/** Write it back. Never throws. */
export const saveQuests = (record: QuestRecord): void => {
  try {
    const stored: Stored = {...record, version: VERSION};
    window.localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // A private-mode browser or a full quota is no reason to stop a game.
  }
};

export const clearQuests = (): void => {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // As above.
  }
};
