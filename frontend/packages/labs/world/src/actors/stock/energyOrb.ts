// The Energy Orb: what an enemy sends when it shoots at somebody.
//
// The Zapping rule owns how often a thing may fire and nothing about what it
// fires (`rules/stock/zaps`): a property cannot hold an actor template, so a
// rule cannot name the thing sent, and the project has to. Both shooting rows
// ask which actor to send, and a project that has no bullet yet has nothing
// to answer with — so this is the bullet, on the import shelf.
//
// A glowing ball, which reads as a shot whichever way it flies. The file is
// the learner's once it is imported, to repaint or give another picture.
//
// IT WEARS WHAT A SHOT NEEDS, which is the list the shooting rows elect on
// whatever they are told to send, plus one thing: a way of moving, something to
// hit with, a few seconds to live so the room does not fill with shots nobody
// can see — and it hurts, because an enemy's shot that does nothing is a
// decoy. Damage is dealt by one actor and felt by another (`enhance/
// dealsDamage`): a player with no health walks through one unharmed.

import {actorDocument} from '../actorDocument';

export const ENERGY_ORB_SPRITE = 'energyOrb';

/** How long a shot lives, in seconds. Long enough to cross a screen. */
const LIFETIME = 3;

export const energyOrbActor = actorDocument({
  name: 'Energy Orb',
  traits: [
    'Physics#CanMoveTrait',
    'Collisions#CanCollideTrait',
    'Expiry#ExpiresTrait',
    'Health#DealsDamageTrait',
  ],
  values: [
    {
      setter: 'world_set_Expiry_LifetimeProperty',
      type: 'number',
      value: LIFETIME,
    },
  ],
  sprite: `${ENERGY_ORB_SPRITE}.png`,
});
