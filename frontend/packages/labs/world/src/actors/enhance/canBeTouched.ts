import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const CAN_COLLIDE = 'Collisions#CanCollideTrait';

export const canBeTouchedEnhancement: Enhancement = {
  id: 'can-be-touched',
  subject: 'actor',
  name: 'Can be touched',
  description:
    'Makes this actor something others can run into: a switch, a bell, a trap. Nothing happens on its own; “starts touching” and “stops touching” say when, and your code says what it does.',
  brings: ['Can Collide'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), CAN_COLLIDE);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Collisions']);
    return editActor(current, target, data => electTraits(data, [CAN_COLLIDE]));
  },
};
