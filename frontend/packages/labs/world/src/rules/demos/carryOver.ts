// "Goes to the next scene" — the hero walks right, the scene changes under it,
// and it is the same hero in the next one, standing where that scene puts it.
//
// The coin is the first scene's and the gem the second's; the hero is in
// both and is never made twice.

import {
  ActorBuilder,
  GoesToTheNextSceneTrait,
  PositionProperty,
  Vector,
  type World,
} from '../../engine';

import {demoWorld, type RuleDemo} from './types';

const SIZE = {width: 6, height: 4};
const TILE = {width: 32, height: 32};
const at = (type: string, id: string, x: number, y: number) => ({
  type,
  id,
  properties: {positional: {position: {x, y}}},
});

/** When the second scene starts, in seconds. */
const SWITCH = 1;

export const carryOverDemo: RuleDemo = {
  rules: [],
  seconds: 2.5,
  build(modules) {
    const world = demoWorld('carryOver', modules, carryOverDemo.rules);
    world.define(
      'actors/hero',
      new ActorBuilder({id: 'hero', name: 'hero'}).useTraits([
        GoesToTheNextSceneTrait,
      ]),
    );
    world.define('actors/coin', new ActorBuilder({id: 'coin', name: 'coin'}));
    world.define('actors/gem', new ActorBuilder({id: 'gem', name: 'gem'}));
    world.defineScene(
      'scenes/one',
      {
        size: SIZE,
        tile: TILE,
        actors: [
          at('actors/hero', 'hero', 32, 80),
          at('actors/coin', 'coin', 144, 80),
        ],
      },
      'One',
      true,
    );
    world.defineScene(
      'scenes/two',
      {
        size: SIZE,
        tile: TILE,
        actors: [
          at('actors/hero', 'hero', 32, 48),
          at('actors/gem', 'gem', 144, 48),
        ],
      },
      'Two',
      true,
    );
    world.startScene('scenes/one');
    world.setCameraPosition(new Vector(96, 64));
    const [hero] = world.actors.ofType('actors/hero');
    return {world, cast: {hero}};
  },
  input(world: World, seconds: number) {
    const [hero] = world.actors.ofType('actors/hero');
    if (!hero) {
      return;
    }
    const was = hero.get(PositionProperty);
    hero.set(PositionProperty, new Vector(was.x + 1, was.y));
    if (seconds >= SWITCH && world.worldSceneIs('One')) {
      world.startScene('scenes/two');
      world.setCameraPosition(new Vector(96, 64));
    }
  },
  look(id: string) {
    return id === 'coin'
      ? {width: 16, height: 16, color: '#e5c07b'}
      : id === 'gem'
        ? {width: 16, height: 16, color: '#c678dd'}
        : {width: 16, height: 24, color: '#61afef'};
  },
};
