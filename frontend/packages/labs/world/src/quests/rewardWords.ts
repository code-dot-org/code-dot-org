import {stockActorById} from '../actors/stock';
import {stockSprite} from '../appearance/stock';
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

export interface RewardPicture {
  name: string;
  url: string;
  /** The first cell, when the picture is a sheet of them. */
  cell?: {width: number; height: number; inset: number};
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
    const sprite = actor?.sprites?.[0] && stockSprite(actor.sprites[0]);
    if (!actor || !sprite) {
      return [];
    }
    return [
      {
        name: actor.name,
        url: sprite.dataUrl,
        ...(sprite.sheet
          ? {
              cell: {
                ...sprite.sheet.cell,
                inset: Math.max(0, sprite.sheet.padding ?? 0),
              },
            }
          : {}),
      },
    ];
  });
}
