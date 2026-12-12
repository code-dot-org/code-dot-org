// "Door" — a wall with a door's picture: nothing walks through it until a
// game's code takes it away, as `when ⟨Hero⟩ starts touching ⟨Door⟩: if
// ⟨Hero⟩ has a ⟨Key⟩?, ⟨Hero⟩ spends a ⟨Key⟩ and the Door is removed`.

import {actorDocument} from '../actorDocument';

/** The picture, and so the sprite the import must bring. */
export const DOOR_SPRITE = 'door';

export const doorActor = actorDocument({
  name: 'Door',
  traits: ['Solid Bodies#SolidTrait'],
  sprite: `${DOOR_SPRITE}.png`,
});
