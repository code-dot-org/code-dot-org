import {stockActorById} from '../actors/stock';
import {stockActorPicture, type StockPicture} from '../actors/stock/picture';
import {stockEffect} from '../effect/stock';
import {EFFECT_STILLS} from '../effect/stock/stills';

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

export interface RewardPicture extends StockPicture {
  name: string;
}

/** A picture for each reward that has one: an actor's sprite, an effect's still. */
export function rewardPictures(
  reward: readonly QuestReward[],
): RewardPicture[] {
  return reward.flatMap((target): RewardPicture[] => {
    if (target.kind === 'effect') {
      const url = EFFECT_STILLS[target.id];
      const name = stockEffect(target.id)?.document.name ?? target.id;
      return url ? [{name, url}] : [];
    }
    if (target.kind !== 'actor') {
      return [];
    }
    const actor = stockActorById(target.id);
    const picture = actor && stockActorPicture(actor);
    return actor && picture ? [{name: actor.name, ...picture}] : [];
  });
}
