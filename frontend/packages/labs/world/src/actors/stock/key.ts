// "Key" — something picked up and kept to use: walked into, it goes in the
// bag of whatever collects it, and a door asks for it there (`has a ⟨Key⟩?`,
// `spends a ⟨Key⟩`). Collection takes it off the floor and Inventory keeps
// it (`enhance/bag`).

import {actorDocument} from '../actorDocument';

/** The picture, and so the sprite the import must bring. */
export const KEY_SPRITE = 'key';

export const keyActor = actorDocument({
  name: 'Key',
  traits: ['Collection#CanBeCollectedTrait', 'Inventory#CanBeCarriedTrait'],
  sprite: `${KEY_SPRITE}.png`,
});
