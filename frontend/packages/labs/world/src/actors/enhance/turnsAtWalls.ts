// "Turns round at walls" — Turning's one trait as a row: it goes the way it
// faces and turns back when something solid stops it (`rules/stock/turning`).
// Unlike walking a beat, which turns on a timer, how far it goes is the
// room's to say.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const TURNS = 'Turning#TurnsWhenItHitsSomethingTrait';

export const turnsAtWallsEnhancement: Enhancement = {
  id: 'turns-at-walls',
  subject: 'actor',
  name: 'Turns round at walls',
  description:
    'Sends this actor the way it is facing until something solid stops it, and then back the other way. Which way it sets off, how fast, and how far it turns are blocks in its file.',
  brings: ['Turns When It Hits Something'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), TURNS);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Turning']);
    return editActor(current, target, data => electTraits(data, [TURNS]));
  },
};
