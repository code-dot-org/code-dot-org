// "Teleport Pad" — a way across a room that is not a way through it: a
// traveler that uses it comes out of another pad on its channel
// (`rules/stock/teleport`). Two of these placed are already a pair.

import {actorDocument} from '../actorDocument';

/** The picture, and so the sprite the import must bring. */
export const TELEPORT_PAD_SPRITE = 'teleportPad';

export const teleportPadActor = actorDocument({
  name: 'Teleport Pad',
  traits: ['Teleport#IsATeleportPadTrait'],
  sprite: `${TELEPORT_PAD_SPRITE}.png`,
});
