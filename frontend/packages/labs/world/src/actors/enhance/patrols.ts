import type {MultiFileSource} from '@code-dot-org/core/api';

import type {ActorData, ActorValue} from '../actorData';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, valueOf, wears, withValue} from './patch';

const ROUTE = 'Routes#FollowsARouteTrait';
const PATH = 'world_set_Routes_PathProperty';
const ROUND = 'world_set_Routes_GoesRoundProperty';

/** One point, three tiles to the right: a route has at least one. */
const FIRST_POINT: ActorValue = {
  setter: PATH,
  type: 'points',
  value: [{x: 96, y: 0}],
};

const goesRound = (data: ActorData | undefined): boolean =>
  valueOf(data, ROUND)?.value === true;

const withRoute = (data: ActorData, round: boolean): ActorData => {
  const routed = electTraits(data, [ROUTE]);
  const pointed = valueOf(routed, PATH)
    ? routed
    : withValue(routed, FIRST_POINT);
  return withValue(pointed, {setter: ROUND, type: 'boolean', value: round});
};

const routeAbility = (
  id: string,
  name: string,
  description: string,
  round: boolean,
): Enhancement => ({
  id,
  // The walker's: its route is a fact about the thing that walks it.
  subject: 'actor',
  name,
  description,
  brings: ['Follows a Route'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return wears(actor, ROUTE) && goesRound(actor) === round;
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Routes']);
    return editActor(current, target, data => withRoute(data, round));
  },
});

export const patrolsEnhancement = routeAbility(
  'patrols',
  'Walks a beat',
  'Walks out along its points, from where it was placed, and back the way it came. Drag its points in the scene; double-click the line between two to add one.',
  false,
);

export const walksALoopEnhancement = routeAbility(
  'walks-a-loop',
  'Walks a loop',
  'Walks to each of its points, from where it was placed, and on from the last back to the start, round and round. Drag its points in the scene; double-click the line between two to add one.',
  true,
);
