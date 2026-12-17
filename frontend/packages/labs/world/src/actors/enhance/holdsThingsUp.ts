// "Holds things up" — the floor: what falls lands on it.
//
// The other half of `enhance/falls`: an actor that falls with nothing
// underneath drops out of the world.
//
// ONE TRAIT. `Acts as Ground` stops only what comes down onto it from above,
// so on its own this is a platform you jump up through and land on. A floor
// that also stops you from below or the side is Solid as well, which is
// "Is solid" (`enhance/isSolid`); the Ground the library ships wears both.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const GROUND = 'Gravity#ActsAsGroundTrait';
const TRAITS = [GROUND];

export const holdsThingsUpEnhancement: Enhancement = {
  id: 'holds-things-up',
  subject: 'actor',
  name: 'Holds things up',
  description:
    'Makes this actor something others can stand on — a floor, a ledge, a platform. Anything that falls comes to rest on it instead of dropping past. On its own it can be jumped up through from below; add “Is solid” as well to stop that.',
  brings: ['Acts as Ground'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return TRAITS.every(trait => wears(actor, trait));
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Gravity']);
    return editActor(current, target, data => electTraits(data, TRAITS));
  },
};
