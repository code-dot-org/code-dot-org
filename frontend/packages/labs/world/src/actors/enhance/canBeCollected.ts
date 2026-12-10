// "Can be collected": the other end of Collects things. The trait is all of
// it: a collector takes whatever it touches that says it can be taken.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const CAN_BE_COLLECTED = 'Collection#CanBeCollectedTrait';

export const canBeCollectedEnhancement: Enhancement = {
  id: 'can-be-collected',
  subject: 'actor',
  name: 'Can be collected',
  description:
    'Makes this actor something a collector picks up: a coin, a gem, a key. Anything that collects things takes it on touching it, and it is gone. What it is worth is the collector’s to say.',
  brings: ['Can Be Collected'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), CAN_BE_COLLECTED);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Collection']);
    return editActor(current, target, data =>
      electTraits(data, [CAN_BE_COLLECTED]),
    );
  },
};
