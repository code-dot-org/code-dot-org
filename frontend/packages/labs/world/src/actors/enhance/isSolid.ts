// "Is solid" — nothing passes through it, in any kind of game.
//
// One trait out of Solid's own small rule, which every movement rule reads: a
// body moving by a speed is pushed back out of it (Solid Bodies, which those
// rules bring), and a grid step onto its square is refused (Grid).

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const SOLID = 'Solid#SolidTrait';

export const isSolidEnhancement: Enhancement = {
  id: 'is-solid',
  subject: 'actor',
  name: 'Is solid',
  description:
    'Makes this actor something nothing passes through: a wall, a door, a rock. Whatever runs or steps into it is stopped, and it hears “is bumped by” as they arrive.',
  brings: ['Solid'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), SOLID);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Solid']);
    return editActor(current, target, data => electTraits(data, [SOLID]));
  },
};
