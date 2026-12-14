import {createContext, useContext} from 'react';

import type {QuestState} from './record';

export interface QuestsValue {
  /** Every quest but the hidden, as the panel lists them. */
  states: readonly QuestState[];
  /** The active quest, while it is not yet paid out. */
  active?: QuestState;
  /** What waits in the panel, in words: "1 new", "1 reward". */
  badge?: string;
  /** Whether a stock actor is offered: not a reward, or one accepted. */
  holdsActor: (id: string) => boolean;
  /** The same, of a stock effect. */
  holdsEffect: (id: string) => boolean;
  /** A request to show the Quests tab; a new object each time it is asked. */
  requestedTab?: {id: string};
  /** Show the Quests tab. */
  open: () => void;
  /** The panel is on show: nothing in it is new any more. */
  seen: () => void;
  activate: (id: string | undefined) => void;
  accept: (id: string) => void;
}

export const QUESTS_TAB = 'quests';

export const QuestsContext = createContext<QuestsValue | undefined>(undefined);

/** The quests, or undefined on a level that has none. */
export const useQuests = (): QuestsValue | undefined =>
  useContext(QuestsContext);

const HOLDS_ALL = () => true;

/** Whether a stock actor is offered here. Every one, on a level with no quests. */
export const useQuestHoldsActor = (): ((id: string) => boolean) =>
  useContext(QuestsContext)?.holdsActor ?? HOLDS_ALL;

/** Whether a stock effect is offered here. Every one, on a level with no quests. */
export const useQuestHoldsEffect = (): ((id: string) => boolean) =>
  useContext(QuestsContext)?.holdsEffect ?? HOLDS_ALL;
