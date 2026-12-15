// "Has Stomping" — something comes down on top of another and bounces off.
//
// The stomper starts above and well clear, so the recording shows the fall,
// the landing and the bounce back up. It falls under its own speed rather
// than gravity, which would bring a rule the demo is not about.

import {ActorBuilder, PositionProperty, Vector} from '../../engine';

import {demoWorld, type RuleDemo, type RuleModules} from './types';

export const stompingDemo: RuleDemo = {
  rules: [
    'rules/motion',
    'rules/collisions',
    'rules/isSolid',
    'rules/solid',
    'rules/gravity',
    'rules/health',
    'rules/stomping',
  ],
  seconds: 2,
  build(modules: RuleModules) {
    const of = (path: string, name: string) => modules[path][name] as never;
    const world = demoWorld('stomping', modules, stompingDemo.rules);
    const stomper = new ActorBuilder({id: 'stomper', name: 'stomper'})
      .useTraits([
        of('rules/stomping', 'StompsTrait'),
        of('rules/gravity', 'AffectedByGravityTrait'),
      ])
      .set(PositionProperty, new Vector(96, 16))
      .set(of('rules/collisions', 'SizeProperty'), new Vector(16, 16))
      .instantiate('stomper');
    world.addActor(stomper);
    const blob = new ActorBuilder({id: 'blob', name: 'blob'})
      .useTraits([of('rules/stomping', 'CanBeStompedTrait')])
      .set(PositionProperty, new Vector(96, 100))
      .set(of('rules/collisions', 'SizeProperty'), new Vector(24, 16))
      .instantiate('blob');
    world.addActor(blob);
    return {world, cast: {stomper, blob}};
  },
  look(id: string) {
    return id === 'blob'
      ? {width: 24, height: 16, color: '#c678dd'}
      : {width: 16, height: 16, color: '#61afef'};
  },
};
