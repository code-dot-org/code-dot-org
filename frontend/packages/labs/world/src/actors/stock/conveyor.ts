// "Conveyor Belt" — floor that carries along whatever stands on it.

import {actorDocument} from '../actorDocument';

/** The picture, and so the sprite the import must bring. */
export const CONVEYOR_SPRITE = 'conveyor';

export const conveyorActor = actorDocument({
  name: 'Conveyor Belt',
  traits: [
    'Gravity#ActsAsGroundTrait',
    'Solid#SolidTrait',
    'Surfaces#ConveysTrait',
  ],
  sprite: `${CONVEYOR_SPRITE}.png`,
});
