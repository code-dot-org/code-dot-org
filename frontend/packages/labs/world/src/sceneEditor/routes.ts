// A placement's route: the points a "Follows a Route" actor walks, as the
// scene editor draws and edits them.
//
// The points are offsets from where the actor is placed, so the actor's own
// spot is the route's start and is never one of them. A route always keeps
// one point: the rule walks nowhere without it, and a route of none would
// have no handle left to drag back out.

import type {ActorSchema, PropertySchema} from '../runtime/messages';

import {propValue, type Placement} from './sceneModel';

export interface Vec {
  x: number;
  y: number;
}

/** A placement's route, and where its kind keeps it. */
export interface Route {
  ownerId: string;
  propId: string;
  /** Offsets from the placement, in order. */
  points: Vec[];
  /** Whether the last point walks on to the start. */
  loops: boolean;
}

const isVec = (one: unknown): one is Vec =>
  typeof one === 'object' &&
  one !== null &&
  typeof (one as Vec).x === 'number' &&
  typeof (one as Vec).y === 'number';

const vecsOf = (held: unknown): Vec[] | undefined =>
  Array.isArray(held) && held.every(isVec)
    ? held.map(one => ({x: one.x, y: one.y}))
    : undefined;

/** The schema's property that holds a route, if the kind has one. */
export function routePropertyOf(
  schema: ActorSchema | undefined,
): PropertySchema | undefined {
  return (schema ?? [])
    .flatMap(group => group.props)
    .find(prop => prop.type === 'points' && prop.path);
}

/** The placement's own route, else its kind's, else nothing. */
export function routeOf(
  actor: Placement,
  schema: ActorSchema | undefined,
): Route | undefined {
  const prop = routePropertyOf(schema);
  if (!prop) {
    return undefined;
  }
  const points =
    vecsOf(propValue(actor, prop.ownerId, prop.propId)) ??
    vecsOf(prop.default) ??
    [];
  if (!points.length) {
    return undefined;
  }
  const loopsName = prop.path?.loops;
  const loopsProp = loopsName
    ? (schema ?? [])
        .flatMap(group => group.props)
        .find(one => one.ownerId === prop.ownerId && one.name === loopsName)
    : undefined;
  const own = loopsProp
    ? propValue(actor, loopsProp.ownerId, loopsProp.propId)
    : undefined;
  const loops = typeof own === 'boolean' ? own : loopsProp?.default === true;
  return {ownerId: prop.ownerId, propId: prop.propId, points, loops};
}

/** Where each point is in the scene, the start first. */
export const spotsOf = (start: Vec, points: readonly Vec[]): Vec[] => [
  start,
  ...points.map(one => ({x: start.x + one.x, y: start.y + one.y})),
];

/** The legs drawn, as pairs of spot indices: back to the start if it loops. */
export function legsOf(count: number, loops: boolean): Array<[number, number]> {
  const legs: Array<[number, number]> = [];
  for (let at = 0; at < count - 1; at++) {
    legs.push([at, at + 1]);
  }
  if (loops && count > 2) {
    legs.push([count - 1, 0]);
  }
  return legs;
}

const distanceToLeg = (at: Vec, from: Vec, to: Vec): number => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = dx * dx + dy * dy;
  const along =
    length === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((at.x - from.x) * dx + (at.y - from.y) * dy) / length),
        );
  return Math.hypot(at.x - (from.x + along * dx), at.y - (from.y + along * dy));
};

/** The point (1 is the first, never the start) under `at`, if one is near. */
export function pointNear(
  spots: readonly Vec[],
  at: Vec,
  reach: number,
): number | undefined {
  for (let index = spots.length - 1; index >= 1; index--) {
    const spot = spots[index];
    if (Math.abs(spot.x - at.x) <= reach && Math.abs(spot.y - at.y) <= reach) {
      return index;
    }
  }
  return undefined;
}

/** The leg nearest `at` within `reach`, as the spot it starts from. */
export function legNear(
  spots: readonly Vec[],
  loops: boolean,
  at: Vec,
  reach: number,
): [number, number] | undefined {
  let best: [number, number] | undefined;
  let bestDistance = reach;
  for (const leg of legsOf(spots.length, loops)) {
    const distance = distanceToLeg(at, spots[leg[0]], spots[leg[1]]);
    if (distance <= bestDistance) {
      best = leg;
      bestDistance = distance;
    }
  }
  return best;
}

/** Point `index` (1-based, as `pointNear` gives it) moved to `offset`. */
export const withPointAt = (
  points: readonly Vec[],
  index: number,
  offset: Vec,
): Vec[] => points.map((one, at) => (at === index - 1 ? offset : one));

/**
 * A point added on the leg `leg`, at `offset`. On the closing leg of a loop
 * it goes last, which is where that leg begins.
 */
export function withPointOn(
  points: readonly Vec[],
  leg: [number, number],
  offset: Vec,
): Vec[] {
  const after = leg[1] === 0 ? points.length : leg[0];
  return [...points.slice(0, after), offset, ...points.slice(after)];
}

/** Point `index` taken away, unless it is the only one. */
export const withoutPoint = (points: readonly Vec[], index: number): Vec[] =>
  points.length <= 1 ? [...points] : points.filter((_, at) => at !== index - 1);
