// "Can stack" — three blocks dropped in a column come to rest on one
// another, and a ball that does not stack falls through them to the floor.

import {ActorBuilder, PositionProperty, Vector} from '../../engine';

import {demoWorld, type RuleDemo, type RuleModules} from './types';

export const stacksDemo: RuleDemo = {
  rules: ['rules/motion', 'rules/collisions', 'rules/solid', 'rules/gravity'],
  seconds: 2,
  build(modules: RuleModules) {
    const of = (path: string, name: string) => modules[path][name] as never;
    const world = demoWorld('stacks', modules, stacksDemo.rules);
    const falls = of('rules/gravity', 'AffectedByGravityTrait');
    const stacks = of('rules/gravity', 'StacksTrait');
    const blocks = [16, -24, -64].map((y, index) => {
      const block = new ActorBuilder({id: 'block', name: 'block'})
        .useTraits([falls, stacks])
        .set(PositionProperty, new Vector(80, y))
        .instantiate(`block${index + 1}`);
      world.addActor(block);
      return block;
    });
    const ball = new ActorBuilder({id: 'ball', name: 'ball'})
      .useTraits([falls])
      .set(PositionProperty, new Vector(80, -100))
      .instantiate('ball');
    world.addActor(ball);
    const ground = new ActorBuilder({id: 'ground', name: 'ground'})
      .useTraits([
        of('rules/gravity', 'ActsAsGroundTrait'),
        of('rules/isSolid', 'SolidTrait'),
      ])
      .set(PositionProperty, new Vector(96, 112))
      .set(of('rules/collisions', 'SizeProperty'), new Vector(150, 16))
      .instantiate('ground');
    world.addActor(ground);
    const [first, second, third] = blocks;
    return {world, cast: {first, second, third, ball, ground}};
  },

  look(id: string) {
    return id === 'ground'
      ? {width: 160, height: 16, color: '#5a7d5a'}
      : id === 'ball'
        ? {width: 12, height: 12, color: '#f6c453'}
        : {width: 16, height: 16, color: '#7aa2e3'};
  },
};
