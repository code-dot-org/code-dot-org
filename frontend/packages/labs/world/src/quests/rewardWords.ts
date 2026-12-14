import {stockActorById} from '../actors/stock';
import {stockEffect} from '../effect/stock';

import type {QuestReward} from './types';

/** A reward as a learner reads it: "Ruby, Emerald and Treasure Chest". */
export function rewardWords(reward: readonly QuestReward[]): string {
  const names = reward.map(target =>
    target.kind === 'actor'
      ? (stockActorById(target.id)?.name ?? target.id)
      : target.kind === 'effect'
        ? (stockEffect(target.id)?.document.name ?? target.id)
        : 'id' in target
          ? String(target.id)
          : 'type' in target
            ? target.type
            : target.name,
  );
  return names.length > 1
    ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    : (names[0] ?? '');
}
