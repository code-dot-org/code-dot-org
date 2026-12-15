// "Goes to the next scene" — the same actor in the next scene, with its
// health and its bag (specs/SCENE_TRANSITIONS_PLAN.md). The trait is a
// foundation one, so there is no rule to bring.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const GOES = 'Carry Over#GoesToTheNextSceneTrait';

export const goesToNextSceneEnhancement: Enhancement = {
  id: 'goes-to-next-scene',
  subject: 'actor',
  name: 'Goes to the next scene',
  description:
    'Keeps this actor when the game moves on to another scene: the same one, with what it carries, standing where that scene puts one of its kind.',
  brings: [],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), GOES);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    return editActor(source, target, data => electTraits(data, [GOES]));
  },
};
