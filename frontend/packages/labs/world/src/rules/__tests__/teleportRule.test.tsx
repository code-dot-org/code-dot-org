// Where a traveler stands after a pad has moved it.
//
// A TELEPORT IS A DISCONTINUITY, and one rule in the library resolves overlaps
// by asking where a body came from. Physics writes `position before` down in
// `sense`, before anything moves; the pad sets the traveler down in `push`;
// Solid reads that record in `settle` to decide which face to push a body out
// through. So on the frame it lands, a traveler looks to Solid like something
// that has just traveled in a straight line from the pad it left — and gets
// pushed out along that line, which for the pair in the jetpack level means
// down through the floor it was supposed to arrive on.
//
// Only bodies that come to rest on something show it. A rocket flies past and
// Solid's pass never bites, which is why the same trip looked right for one
// actor and wrong for another.

import {beforeAll, describe, expect, it} from 'vitest';

import {parseRuleMeta} from '../../blockly/ruleMeta';
import {ActorBuilder, WorldBuilder, Vector, type World} from '../../engine';
import {DEFAULT_LAYER_ID} from '../../engine/core/Layer';
import {PositionProperty} from '../../engine/rules/spatial';

import {
  ALL_STOCK_SOURCES,
  compileStockRules,
  type RuleModule,
} from './support/compileStockRules';

let modules: Record<string, RuleModule>;
const of = (path: string, name: string) => modules[path][name] as never;
const rule = (path: string) => modules[path].default as never;

const run = (world: World, seconds: number): void => {
  for (let frame = 0; frame < Math.round(seconds * 60); frame++) {
    world.tick(1 / 60);
  }
};

beforeAll(async () => {
  modules = await compileStockRules(ALL_STOCK_SOURCES);
}, 30000);

/**
 * A floor with a pad standing on it, a second pad far away with its own floor,
 * and a traveler. The two pads are the same color, so they are one place.
 */
const stage = (falls: boolean, farLayer?: string) => {
  const builder = new WorldBuilder({id: 'w', name: 'W'});
  if (farLayer) {
    builder.defineLayer({id: farLayer, name: 'Back', depth: 2});
    builder.defineLayer({id: DEFAULT_LAYER_ID});
  }
  const world = builder
    .useRules([
      rule('rules/motion'),
      rule('rules/gravity'),
      rule('rules/collisions'),
      rule('rules/solid'),
      rule('rules/teleport'),
    ])
    .instantiate();

  const floor = (id: string, at: Vector, layer?: string) =>
    world.addActor(
      new ActorBuilder({id, name: id})
        .useTraits([
          of('rules/gravity', 'ActsAsGroundTrait'),
          of('rules/collisions', 'CanCollideTrait'),
          of('rules/isSolid', 'SolidTrait'),
        ])
        .set(PositionProperty, at)
        .instantiate(id),
      layer,
    );
  const pad = (id: string, at: Vector, layer?: string) =>
    world.addActor(
      new ActorBuilder({id, name: id})
        .useTraits([
          of('rules/collisions', 'CanCollideTrait'),
          of('rules/teleport', 'IsATeleportPadTrait'),
        ])
        .set(PositionProperty, at)
        .instantiate(id),
      layer,
    );

  // The near end: a pad sitting on a floor, low and to the right.
  floor('floorNear', new Vector(400, 432));
  const near = pad('padNear', new Vector(400, 400));
  // The far end: a pad one tile above its own floor, high and to the left.
  floor('floorFar', new Vector(100, 132), farLayer);
  const far = pad('padFar', new Vector(100, 100), farLayer);

  const traveler = world.addActor(
    new ActorBuilder({id: 'walker', name: 'walker'})
      .useTraits([
        of('rules/motion', 'CanMoveTrait'),
        of('rules/collisions', 'CanCollideTrait'),
        ...(falls ? [of('rules/gravity', 'AffectedByGravityTrait')] : []),
        of('rules/teleport', 'UsesTeleportPadsTrait'),
      ])
      .set(PositionProperty, new Vector(400, 400))
      // The enemy's way through a pad rather than the player's: standing on
      // one is enough. It avoids calling the action, which is the same trip.
      .set(of('rules/teleport', 'TakesAnyPadItTouchesProperty'), true)
      .instantiate('walker'),
  );
  return {world, traveler, near, far};
};

describe('a traveler that comes to rest', () => {
  it('tells both the traveler and the pads about a trip', () => {
    // TWO SIDES, DELIBERATELY, and the same pair `Collection` declares. A
    // traveler's `starts traveling` is about the BODY, so a handler for it
    // lives with the body — and what a trip LOOKS like is not the body's
    // business, it is the pad's, which is the thing doing something to
    // whatever steps on it. Hung on the traveler, the jetpack's fade was
    // written into five actor files and a sixth traveler would have arrived
    // with no fade and nothing saying why.
    //
    // The pad's side reaches the traveler as `object actor`, so one handler on
    // one pad covers every traveler there will ever be.
    const meta = parseRuleMeta(
      'rules/teleport',
      ALL_STOCK_SOURCES['rules/teleport'],
    )!;
    const named = (trait: string) =>
      meta.events
        .filter(event => event.ownerTraitId === trait)
        .map(event => event.name)
        .sort();

    expect(named('Uses_Teleport_Pads')).toEqual([
      'arrives',
      'starts traveling',
    ]);
    expect(named('Is_a_Teleport_Pad')).toEqual(['receives', 'sends']);
  });

  it('lands on the far pad instead of falling through its floor', () => {
    const {world, traveler, far} = stage(true);
    run(world, 2);

    const at = traveler.get(PositionProperty) as Vector;
    const there = (far as {get(p: unknown): Vector}).get(PositionProperty);

    // Where it was sent, not somewhere along the line from where it left.
    expect(Math.abs(at.x - there.x)).toBeLessThan(4);
    // Resting on the far floor: at the pad or a little above it, never below.
    // Before `forget how … got here`, this was 1256 and still falling:
    // Solid pushed it out along the line from the pad it had left.
    expect(at.y).toBeLessThanOrEqual(there.y + 4);
    expect(at.y).toBeGreaterThan(there.y - 40);
  });

  it('is the same trip a rocket always made correctly', () => {
    // THE CONTRAST THAT NAMES THE BUG. Solid only pushes a body out of
    // something it is inside, so a traveler that never comes to rest never
    // met the broken pass — the same journey looked right for one actor and
    // wrong for another, which is what pointed at Solid rather than at the
    // arithmetic of the arrival.
    const {world, traveler, far} = stage(false);
    run(world, 2);

    const at = traveler.get(PositionProperty) as Vector;
    const there = (far as {get(p: unknown): Vector}).get(PositionProperty);

    expect(Math.abs(at.x - there.x)).toBeLessThan(4);
    expect(Math.abs(at.y - there.y)).toBeLessThan(4);
  });
});

describe('a pad on another layer', () => {
  it('carries the traveler onto that layer, to stand on its floor', () => {
    // A traveler touches only what is on its own layer, so one set down on the
    // far pad but left on the near layer would fall through the far floor.
    const {world, traveler, far} = stage(true, 'back');
    run(world, 2);

    const at = traveler.get(PositionProperty) as Vector;
    const there = (far as {get(p: unknown): Vector}).get(PositionProperty);

    expect(traveler.layer).toBe('back');
    expect(world.layerOf(traveler)).toBe('Back');
    expect(Math.abs(at.x - there.x)).toBeLessThan(4);
    expect(at.y).toBeLessThanOrEqual(there.y + 4);
    expect(at.y).toBeGreaterThan(there.y - 40);
  });
});
