import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const STACKS = 'Gravity#StacksTrait';

export const canStackEnhancement: Enhancement = {
  id: 'can-stack',
  subject: 'actor',
  name: 'Can stack',
  description:
    'Comes to rest on top of anything else that can stack, as coins pile up or blocks in a falling-block puzzle do. Only landing counts: what stacks is not pushed sideways, and an actor that cannot stack passes through it.',
  brings: ['Stacks'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), STACKS);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Gravity']);
    return editActor(current, target, data => electTraits(data, [STACKS]));
  },
};
