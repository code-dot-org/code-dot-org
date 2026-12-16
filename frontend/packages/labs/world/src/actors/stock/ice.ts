// "Ice" — floor that holds things up and cannot be stopped or turned on.

import {actorDocument} from '../actorDocument';

/** The picture, and so the sprite the import must bring. */
export const ICE_SPRITE = 'ice';

export const iceActor = actorDocument({
  name: 'Ice',
  traits: [
    'Gravity#ActsAsGroundTrait',
    'Solid#SolidTrait',
    'Surfaces#SlipperyTrait',
  ],
  sprite: `${ICE_SPRITE}.png`,
});
