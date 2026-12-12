// "Lever" and "Plate" — the two switches (`rules/stock/switches`). A lever is
// flipped by whatever works levers, pressing E beside it, and its handle
// leans the other way; a plate is stepped on. Either opens and closes the
// walls on its channel.

import {actorDocument} from '../actorDocument';

/** The pictures, and so the sprites the imports must bring. */
export const LEVER_SPRITES = ['lever', 'leverOn'] as const;
export const PLATE_SPRITE = 'plate';

/** `when this actor is switched ⟨on|off⟩ → set sprite ⟨picture⟩`. */
const looks = (event: string, sprite: string) => ({
  type: `world_on_Switches_IsSwitched${event}Event`,
  next: {block: {type: 'world_set_sprite', fields: {SPRITE: `${sprite}.png`}}},
});

export const leverActor = actorDocument({
  name: 'Lever',
  traits: ['Switches#IsASwitchTrait'],
  values: [
    {
      setter: 'world_set_Switches_WorkedByAKeyProperty',
      type: 'boolean',
      value: true,
    },
  ],
  sprite: 'lever.png',
  code: [looks('On', 'leverOn'), looks('Off', 'lever')],
});

export const plateActor = actorDocument({
  name: 'Plate',
  traits: ['Switches#IsASwitchTrait'],
  sprite: `${PLATE_SPRITE}.png`,
});
