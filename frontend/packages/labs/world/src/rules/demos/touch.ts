// "Can be touched" — a walker runs into a bell, and the bell lights.
//
// Touching does nothing on its own; the light is this demo's own answer to
// `starts touching`, standing in for a learner's code.

import {ActorBuilder, PositionProperty, Vector} from '../../engine';

import {demoWorld, type RuleDemo, type RuleModules} from './types';

export const touchDemo: RuleDemo = {
  rules: ['rules/motion', 'rules/collisions'],
  seconds: 2,
  build(modules: RuleModules) {
    const of = (path: string, name: string) => modules[path][name] as never;
    const world = demoWorld('touch', modules, touchDemo.rules);
    const collides = of('rules/collisions', 'CanCollideTrait');
    const walker = new ActorBuilder({id: 'walker', name: 'walker'})
      .useTraits([collides, of('rules/motion', 'CanMoveTrait')])
      .set(PositionProperty, new Vector(20, 64))
      .set(of('rules/motion', 'VelocityProperty'), new Vector(0.7, 0))
      .instantiate('walker');
    world.addActor(walker);
    const bell = new ActorBuilder({id: 'bell', name: 'bell'})
      .useTraits([collides])
      .set(PositionProperty, new Vector(110, 64))
      .instantiate('bell');
    world.addActor(bell);
    const cast: Record<string, unknown> = {walker, bell};
    bell.on(of('rules/collisions', 'StartsTouchingEvent'), () => {
      if (cast.lit) {
        return;
      }
      const lit = new ActorBuilder({id: 'lit', name: 'lit'})
        .set(PositionProperty, new Vector(110, 64))
        .instantiate('lit');
      world.addActor(lit);
      cast.lit = lit;
    });
    return {world, cast};
  },

  look(id: string) {
    return id === 'walker'
      ? {width: 16, height: 16, color: '#c678dd'}
      : id === 'lit'
        ? {width: 20, height: 20, color: '#f6c453'}
        : {width: 16, height: 16, color: '#7d8590'};
  },
};
