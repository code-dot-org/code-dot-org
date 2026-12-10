// What a starter level's card writes when a picture is chosen: the actor's
// Main, as one still picture (specs/STARTER_MODE_PLAN.md).

import {isActorData, withLookOf, type ActorData} from '../actors/actorData';
import type {PickedSprite} from '../appearance/SpritePickerDialog';

/**
 * The actor file looking like `picked`: a whole picture, or one cell of a
 * sheet. Whatever its Main was, moving or still, this replaces it.
 */
export const withPicture = (contents: string, picked: PickedSprite): string => {
  let data: ActorData;
  try {
    const held = JSON.parse(contents) as unknown;
    if (!isActorData(held)) {
      return contents;
    }
    data = held;
  } catch {
    return contents;
  }
  const still = withLookOf(data, {sprite: picked.sprite});
  const next = picked.rect
    ? {
        ...still,
        animations: {
          ...still.animations,
          Main: {
            loop: true,
            tracks: {
              sprite: [
                {at: 0, value: {sprite: picked.sprite, cell: picked.rect}},
              ],
            },
          },
        },
      }
    : still;
  return JSON.stringify(next, null, 2);
};
