import {describe, expect, it} from 'vitest';

import type {ActorSchema} from '../../runtime/messages';
import {
  legNear,
  legsOf,
  pointNear,
  routeOf,
  spotsOf,
  withPointAt,
  withPointOn,
  withoutPoint,
} from '../routes';
import type {Placement} from '../sceneModel';

const OWNER = 'Routes#FollowsARouteTrait';
const schema = (loops: boolean): ActorSchema =>
  [
    {
      trait: OWNER,
      name: 'Follows a Route',
      props: [
        {
          ownerId: OWNER,
          propId: 'path',
          name: 'path',
          type: 'points',
          path: {loops: 'goes round'},
          default: [{x: 96, y: 0}],
        },
        {
          ownerId: OWNER,
          propId: 'goesRound',
          name: 'goes round',
          type: 'boolean',
          default: loops,
        },
      ],
    },
  ] as unknown as ActorSchema;

const placed = (properties?: Placement['properties']): Placement =>
  ({id: 'bat1', type: 'actors/bat', properties}) as Placement;

describe('a placement route', () => {
  it("is the kind's until the placement has its own", () => {
    expect(routeOf(placed(), schema(false))).toEqual({
      ownerId: OWNER,
      propId: 'path',
      points: [{x: 96, y: 0}],
      loops: false,
    });
    const own = placed({
      [OWNER]: {path: [{x: 0, y: 64}], goesRound: true},
    });
    expect(routeOf(own, schema(false))?.points).toEqual([{x: 0, y: 64}]);
    expect(routeOf(own, schema(false))?.loops).toBe(true);
  });

  it('is nothing on a kind without one', () => {
    expect(routeOf(placed(), [])).toBeUndefined();
  });

  it('closes back to the start only when it loops and has a corner', () => {
    expect(legsOf(2, true)).toEqual([[0, 1]]);
    expect(legsOf(3, false)).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(legsOf(3, true)).toEqual([
      [0, 1],
      [1, 2],
      [2, 0],
    ]);
  });

  it('finds a point and a leg under the pointer, never the start', () => {
    const spots = spotsOf({x: 32, y: 32}, [
      {x: 64, y: 0},
      {x: 64, y: 64},
    ]);
    expect(pointNear(spots, {x: 32, y: 32}, 8)).toBeUndefined();
    expect(pointNear(spots, {x: 98, y: 94}, 8)).toBe(2);
    expect(legNear(spots, false, {x: 60, y: 34}, 6)).toEqual([0, 1]);
    expect(legNear(spots, false, {x: 60, y: 60}, 6)).toBeUndefined();
    expect(legNear(spots, true, {x: 64, y: 64}, 6)).toEqual([2, 0]);
  });

  it('adds a point between two, or last on the closing leg', () => {
    const points = [
      {x: 64, y: 0},
      {x: 64, y: 64},
    ];
    expect(withPointOn(points, [0, 1], {x: 32, y: 0})).toEqual([
      {x: 32, y: 0},
      ...points,
    ]);
    expect(withPointOn(points, [2, 0], {x: 0, y: 64})).toEqual([
      ...points,
      {x: 0, y: 64},
    ]);
  });

  it('moves one point, and never takes away the last', () => {
    expect(withPointAt([{x: 1, y: 1}], 1, {x: 5, y: 5})).toEqual([
      {x: 5, y: 5},
    ]);
    expect(withoutPoint([{x: 1, y: 1}], 1)).toEqual([{x: 1, y: 1}]);
    expect(
      withoutPoint(
        [
          {x: 1, y: 1},
          {x: 2, y: 2},
        ],
        1,
      ),
    ).toEqual([{x: 2, y: 2}]);
  });
});
