// A quest: something a learner is asked to make their own game do, judged
// from the game's files and from what runs when they play it
// (specs/QUESTS_PLAN.md).

import type {UnlockTarget} from '../progression/types';

/** What a kind of actor must be to fill a role. */
export type KindCondition =
  /** Wears the trait, as `Rule#Trait`, its own or one it requires. */
  | {wears: string}
  /** Is placed in a scene at least this many times. */
  | {placed: number}
  | {all: readonly KindCondition[]}
  | {any: readonly KindCondition[]}
  | {not: KindCondition};

/** What a game must have for a quest to unlock. Read from the files alone. */
export type GameCondition =
  /** Some kind of actor is this. */
  | {kind: KindCondition}
  /** A block of this type is somewhere in the game's code. */
  | {block: string}
  | {all: readonly GameCondition[]}
  | {any: readonly GameCondition[]};

/** The game has the role's kind, placed at least `placed` times. */
export interface HasEvidence {
  has: string;
  placed?: number;
}

/** A block exists. */
export interface BlockEvidence {
  block: {
    /** Any one of several, where blocks differ only in shape. */
    type: string | readonly string[];
    /** A block type it sits under: a hat, a loop. */
    under?: string;
    /** Roles whose kinds it names: its hat's subject, a kind it picks. */
    names?: readonly string[];
  };
}

/** A block ran or an event was raised, in the play last begun. */
export interface RanEvidence {
  ran: {
    what: 'block' | 'event';
    /**
     * Whose it is as the engine has it: a rule's id for an event or a
     * rule's own action, a trait's id for an action on a trait, `world`
     * for `add actor` and `remove actor`.
     */
    owner: string;
    id: string;
    /** The kinds it ran on, in order, by role; null is any kind. */
    on?: readonly (string | null)[];
    /** At least this many times. One when absent. */
    times?: number;
  };
}

/** Some scene has an effect of its own. */
export interface SceneEffectEvidence {
  sceneEffect: true;
}

export type Evidence =
  | HasEvidence
  | BlockEvidence
  | RanEvidence
  | SceneEffectEvidence;

/**
 * What a quest pays: stock actors as a lesson unlocks them, or a stock
 * effect by its id (specs/SIMPLE_EFFECTS_PLAN.md).
 */
export type QuestReward = UnlockTarget | {kind: 'effect'; id: string};

export type Step = Evidence & {
  /** The step as the learner reads it. */
  says: string;
};

export interface Quest {
  id: string;
  title: string;
  says: string;
  unlock: GameCondition;
  /** What a locked quest says it needs. */
  needs: string;
  /** Not listed while locked. */
  hidden?: true;
  /** The kinds of actor the steps talk about. No two are the same kind. */
  roles: Readonly<Record<string, KindCondition>>;
  steps: readonly Step[];
  reward: readonly QuestReward[];
  rewardSays: string;
}
