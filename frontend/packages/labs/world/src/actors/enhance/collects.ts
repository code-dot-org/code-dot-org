// "Collects things": an actor that takes whatever it touches that says it
// can be taken (`enhance/canBeCollected` is the other end).
//
// THE TRAIT AND NOTHING ELSE. What taking one is worth, or sounds like, is a
// handler of `collects` or of the item's `is collected by`, and is the
// learner's to write. This once wrote `add ⟨10⟩ to the score` there for
// them. It was taken out (2026-12-10): collecting is not scoring, and a
// handler nobody asked for is one a learner on a starter level cannot see.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import {CARRIES, carriedSomewhere} from './bag';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const COLLECTS = 'Collection#CollectsTrait';

export const collectsEnhancement: Enhancement = {
  id: 'collects',
  subject: 'actor',
  name: 'Collects things',
  description:
    'Lets this actor pick up anything that can be collected, a Coin, say, by touching it. What happens then is yours to say: handle “collects” in this actor, or “is collected by” in the thing taken, to add to the score or play a sound.',
  brings: ['Collects Things'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), COLLECTS);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    // …and a bag, where something already goes in one, so what it collects
    // that can be carried is kept to spend (`bag`).
    const bagged = carriedSomewhere(source);
    const current = importRules(
      source,
      bagged ? ['Collection', 'Inventory'] : ['Collection'],
    );
    return editActor(current, target, data =>
      electTraits(data, bagged ? [COLLECTS, CARRIES] : [COLLECTS]),
    );
  },
};
