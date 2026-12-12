// "Is a ladder" — the Climbing rule's Can Be Climbed as a row, with Acts as
// Ground so a climber can stand on the top of it (`stock/ladder`).

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

export const CLIMBABLE = 'Climbing#CanBeClimbedTrait';
const GROUND = 'Gravity#ActsAsGroundTrait';

export const isALadderEnhancement: Enhancement = {
  id: 'is-a-ladder',
  subject: 'actor',
  name: 'Is a ladder',
  description:
    'Makes this actor something to climb: whatever climbs goes up and down it, and can stand on its top. A column of them is one tall ladder.',
  brings: ['Can Be Climbed', 'Acts as Ground'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), CLIMBABLE);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Climbing', 'Gravity']);
    return editActor(current, target, data =>
      electTraits(data, [CLIMBABLE, GROUND]),
    );
  },
};
