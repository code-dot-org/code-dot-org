// "Walks back and forth" and "Walks a loop" — a walker on three points.
//
// Out and back retraces the route; a loop runs on from the last point to the
// start, so the two differ only in the leg the loop adds.

import {ActorBuilder, PositionProperty, Vector} from '../../engine';

import {demoWorld, type RuleDemo, type RuleModules} from './types';

const routeDemo = (id: string, round: boolean): RuleDemo => {
  const demo: RuleDemo = {
    rules: ['rules/motion', 'rules/collisions', 'rules/solid', 'rules/routes'],
    seconds: 4,
    build(modules: RuleModules) {
      const of = (path: string, name: string) => modules[path][name] as never;
      const world = demoWorld(id, modules, demo.rules);
      const walker = new ActorBuilder({id: 'walker', name: 'walker'})
        .useTraits([of('rules/routes', 'FollowsARouteTrait')])
        .set(PositionProperty, new Vector(32, 32))
        .set(of('rules/routes', 'PathProperty'), [
          new Vector(128, 0),
          new Vector(128, 64),
        ])
        .set(of('rules/routes', 'GoesRoundProperty'), round)
        .set(of('rules/routes', 'RouteSpeedProperty'), 1.5)
        .instantiate('walker');
      world.addActor(walker);
      return {world, cast: {walker}};
    },
    look() {
      return {width: 16, height: 16, color: '#c678dd'};
    },
  };
  return demo;
};

export const routesDemo = routeDemo('routes', false);
export const routesLoopDemo = routeDemo('routesLoop', true);
