// "Door" — a wall with a door's picture: nothing walks through it until a
// game's code takes it away, as `when ⟨Door⟩ is bumped by ⟨Hero⟩: if ⟨Hero⟩
// has a ⟨Key⟩?, ⟨Hero⟩ spends a ⟨Key⟩ and the Door is removed`.

import {actorDocument} from '../actorDocument';

/** The picture, and so the sprite the import must bring. */
export const DOOR_SPRITE = 'door';

export const doorActor = actorDocument({
  name: 'Door',
  // Colliding too, so a real-time game's code can say `starts touching` it.
  traits: ['Solid#SolidTrait', 'Collisions#CanCollideTrait'],
  sprite: `${DOOR_SPRITE}.png`,
});
