// "Carries what stands on it" — the moving platform, from the platform's end.
//
// Solid Bodies stops a body ending up inside a solid one and Gravity rests a
// faller on what it landed on, so a platform holds a player up perfectly and
// slides out from under them: neither rule ever says the platform is GOING
// anywhere (`rules/stock/carry`).
//
// TWO ACTORS, ONE ROW EACH. `Carries` is the platform and `Rides` is whatever
// should go along with it. This row makes only the platform; the passenger
// takes "Rides moving platforms" (`enhance/rides`), and until something does,
// the platform's trait hints that nothing can ride it yet.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

export const CARRIES = 'Carrying#CarriesTrait';
export const RIDES = 'Carrying#RidesTrait';

export const carriesEnhancement: Enhancement = {
  id: 'carries',
  subject: 'actor',
  name: 'Carries what stands on it',
  description:
    'Makes this actor a moving platform: whatever is standing on it goes along with it. A lift, a raft, a log on a river. Without this a platform holds a player up perfectly and slides out from under them, because nothing else in the library ever says the platform is going anywhere. Whatever should go along takes “Rides moving platforms”.',
  brings: ['Carries'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), CARRIES);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Carrying']);
    return editActor(current, target, data => electTraits(data, [CARRIES]));
  },
};
