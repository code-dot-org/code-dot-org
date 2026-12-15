// What goes to the next scene: the same actor, standing where that scene
// places one of its kind (specs/SCENE_TRANSITIONS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {ActorBuilder} from '../builders/ActorBuilder';
import {WorldBuilder} from '../builders/WorldBuilder';
import type {Actor} from '../core/Actor';
import {SceneStartsEvent} from '../core/sceneEvents';
import type {World, WorldScene} from '../core/World';
import {GoesToTheNextSceneTrait} from '../rules/carryOver';
import {PositionProperty} from '../rules/spatial';

const Hero = new ActorBuilder({id: 'hero', name: 'Hero'}).useTraits([
  GoesToTheNextSceneTrait,
]);
const Coin = new ActorBuilder({id: 'coin', name: 'Coin'});

const at = (type: string, x: number, y: number) => ({
  type,
  properties: {positional: {position: {x, y}}},
});

const makeWorld = (two: WorldScene['actors']) => {
  const world = new WorldBuilder({id: 'w', name: 'W'}).instantiate();
  world.define('actors/hero', Hero);
  world.define('actors/coin', Coin);
  world.defineScene(
    'scenes/one',
    {actors: [at('actors/hero', 10, 10), at('actors/coin', 20, 20)]},
    'One',
    true,
  );
  world.defineScene('scenes/two', {actors: two}, 'Two', true);
  return world;
};

const all = (world: World, type: string): Actor[] =>
  world.actors.ofType(type) as Actor[];

describe('going to the next scene', () => {
  it('keeps the same actor, at the place the next scene gives its kind', () => {
    const world = makeWorld([at('actors/hero', 50, 60)]);
    world.startScene('scenes/one');
    const [hero] = all(world, 'actors/hero');

    world.startScene('scenes/two');

    expect(all(world, 'actors/hero')).toEqual([hero]);
    expect(hero.get(PositionProperty)).toMatchObject({x: 50, y: 60});
  });

  it('leaves behind what does not go', () => {
    const world = makeWorld([at('actors/hero', 50, 60)]);
    world.startScene('scenes/one');

    world.startScene('scenes/two');

    expect(all(world, 'actors/coin')).toEqual([]);
  });

  it('stays where it was when the next scene places none of its kind', () => {
    const world = makeWorld([at('actors/coin', 5, 5)]);
    world.startScene('scenes/one');
    const [hero] = all(world, 'actors/hero');

    world.startScene('scenes/two');

    expect(all(world, 'actors/hero')).toEqual([hero]);
    expect(hero.get(PositionProperty)).toMatchObject({x: 10, y: 10});
  });

  it('is there already when the new scene says it has started', () => {
    const world = makeWorld([at('actors/hero', 50, 60)]);
    world.startScene('scenes/one');
    world.tick(0);
    const [hero] = all(world, 'actors/hero');
    const seen: Actor[][] = [];
    world.on(SceneStartsEvent, () => void seen.push(all(world, 'actors/hero')));

    world.startScene('scenes/two');
    world.tick(0);

    expect(seen).toEqual([[hero]]);
  });

  it('is made again when the same scene starts over', () => {
    const world = makeWorld([]);
    world.startScene('scenes/one');
    const [hero] = all(world, 'actors/hero');

    world.startScene('scenes/one');

    const [again] = all(world, 'actors/hero');
    expect(again).toBeDefined();
    expect(again).not.toBe(hero);
  });

  it('goes again from a scene it was not placed in', () => {
    const world = makeWorld([at('actors/coin', 5, 5)]);
    world.defineScene('scenes/three', {actors: []}, 'Three', true);
    world.startScene('scenes/one');
    const [hero] = all(world, 'actors/hero');

    world.startScene('scenes/two');
    world.startScene('scenes/three');

    expect(all(world, 'actors/hero')).toEqual([hero]);
  });
});
