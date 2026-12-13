import {stockActorById} from '../actors/stock';
import type {UnlockTarget} from '../progression/types';

/** A reward as a learner reads it: "Ruby, Emerald and Treasure Chest". */
export function rewardWords(reward: readonly UnlockTarget[]): string {
  const names = reward.map(target =>
    target.kind === 'actor'
      ? (stockActorById(target.id)?.name ?? target.id)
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
