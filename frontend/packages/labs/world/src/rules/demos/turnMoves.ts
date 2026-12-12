// "Moves on Its Turn" — two things on a grid, and what each does with a turn.
//
// The top one steps toward the box at the right, a square a turn, and stops
// against it: it has arrived, and every turn after is a bump. The bottom one
// walks a beat between two walls, a turn spent at each finding the way shut.
// The beat is Time's; in a game a turn is a step somebody finished.

import {ActorBuilder, PositionProperty, Vector} from '../../engine';

import {demoWorld, type RuleDemo, type RuleModules} from './types';

const TILE = 26;
const PERIOD = 0.3;

export const turnMovesDemo: RuleDemo = {
  rules: ['rules/time', 'rules/grid', 'rules/turns', 'rules/turnMoves'],
  seconds: 2.5,
  build(modules: RuleModules) {
    const of = (path: string, name: string) => modules[path][name] as never;
    const world = demoWorld('turnMoves', modules, turnMovesDemo.rules);
    const at = (column: number, row: number) =>
      new Vector(TILE * (column + 0.5), TILE * (row + 0.5));
    const put = (id: string, where: Vector, traits: readonly never[]) => {
      const actor = new ActorBuilder({id, name: id})
        .useTraits([...traits])
        .set(PositionProperty, where)
        .instantiate(id);
      world.addActor(actor);
      return actor;
    };
    const fills = of('rules/grid', 'FillsATileTrait');
    const onGrid = (actor: {set(p: never, v: never): void}) =>
      actor.set(of('rules/grid', 'TileSizeProperty'), TILE as never);

    const prey = put('prey', at(6, 1), [fills]);
    const hunter = put('hunter', at(0, 1), [
      of('rules/turnMoves', 'StepsTowardTrait'),
    ]);
    onGrid(hunter);
    hunter.set(of('rules/turnMoves', 'StepsTowardProperty'), [prey] as never);

    put('wallA', at(1, 3), [fills]);
    put('wallB', at(5, 3), [fills]);
    const guard = put('guard', at(2, 3), [
      of('rules/turnMoves', 'WalksABeatOnTheGridTrait'),
    ]);
    onGrid(guard);

    const clock = put('clock', at(0, 5), [of('rules/time', 'HasATimerTrait')]);
    clock.set(of('rules/time', 'TimerPeriodProperty'), PERIOD as never);
    clock.on(of('rules/time', 'TimerFiresEvent'), () =>
      world.act(of('rules/turns', 'EndTheTurnAction')),
    );

    return {world, cast: {hunter, prey, guard}};
  },
  look(id: string) {
    if (id === 'clock') {
      return {width: 0, height: 0, color: '#000000'};
    }
    if (id === 'hunter' || id === 'guard') {
      return {width: 18, height: 18, color: '#e06c75'};
    }
    return id === 'prey'
      ? {width: 18, height: 18, color: '#61afef'}
      : {width: 22, height: 22, color: '#5c6370'};
  },
};
