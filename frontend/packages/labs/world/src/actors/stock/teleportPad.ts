// "Teleport Pad" — a way across a room that is not a way through it: a
// traveler that uses it comes out of another pad on its channel
// (`rules/stock/teleport`). Two of these placed are already a pair.
//
// The trip's look is the PAD's, as Jetpack's pad has it: whatever kind steps
// on, the pad fades it out as it sends it and back in as it receives it, by a
// tween, since an animation belongs to one kind.

import {actorDocument} from '../actorDocument';

import {opacityTo, tweenOn} from './workspace';

/** The picture, and so the sprite the import must bring. */
export const TELEPORT_PAD_SPRITE = 'teleportPad';

const traveler = () => ({block: {type: 'world_object_actor'}});

/**
 * `when this pad ⟨sends|receives⟩ … → play a tween on ⟨traveler⟩ for its
 * travel seconds, to ⟨opacity⟩`: as long as the trip, however long it is.
 */
const fade = (event: 'Sends' | 'Receives', opacity: number) => {
  const tween = tweenOn(traveler(), 0, [opacityTo(opacity)]);
  return {
    type: `world_on_Teleport_${event}Event`,
    next: {
      block: {
        ...tween,
        inputs: {
          ...tween.inputs,
          SECONDS: {
            ...tween.inputs.SECONDS,
            block: {
              type: 'world_get_Teleport_TravelSecondsProperty',
              inputs: {ACTOR: traveler()},
            },
          },
        },
      },
    },
  };
};

/** A pad's own code: whoever it carries fades out, then in. */
export const teleportPadCode = () => [fade('Sends', 0), fade('Receives', 1)];

export const teleportPadActor = actorDocument({
  name: 'Teleport Pad',
  traits: ['Teleport#IsATeleportPadTrait'],
  sprite: `${TELEPORT_PAD_SPRITE}.png`,
  code: teleportPadCode(),
});
