// The two route rows: what they write on the walker, and that the walker
// they make really walks its first point when the project is compiled.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../../__tests__/support/compileProject';
import {levelScreen} from '../../../__tests__/support/levelScreen';
import {PositionProperty} from '../../../engine';
import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {fileIdAt, projectFiles} from '../../../runtime/projectFiles';
import {actorDataOf} from '../../actorData';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {patrolsEnhancement, walksALoopEnhancement} from '../patrols';

const COIN = {kind: 'actor' as const, path: 'actors/coin', name: 'Coin'};
type Source = typeof EMPTY_APP_PROJECT;

const project = (): Source =>
  importStockActor(EMPTY_APP_PROJECT, stockActorById('coin')!).source;

const coinOf = (source: Source) =>
  actorDataOf(source.files[fileIdAt(source, 'actors/coin.actor')!].contents);

const value = (source: Source, setter: string) =>
  coinOf(source)?.values?.find(one => one.setter === setter);

describe('the route rows', () => {
  it('give the walker one point and say which way round it goes', () => {
    const out = patrolsEnhancement.apply(project(), COIN);
    expect(value(out, 'world_set_Routes_PathProperty')).toEqual({
      setter: 'world_set_Routes_PathProperty',
      type: 'points',
      value: [{x: 96, y: 0}],
    });
    expect(value(out, 'world_set_Routes_GoesRoundProperty')?.value).toBe(false);
    const round = walksALoopEnhancement.apply(project(), COIN);
    expect(value(round, 'world_set_Routes_GoesRoundProperty')?.value).toBe(
      true,
    );
  });

  it('are one or the other, and keep the points when switched', () => {
    const out = patrolsEnhancement.apply(project(), COIN);
    expect(patrolsEnhancement.applied(out, COIN)).toBe(true);
    expect(walksALoopEnhancement.applied(out, COIN)).toBe(false);
    const round = walksALoopEnhancement.apply(out, COIN);
    expect(patrolsEnhancement.applied(round, COIN)).toBe(false);
    expect(walksALoopEnhancement.applied(round, COIN)).toBe(true);
    expect(value(round, 'world_set_Routes_PathProperty')?.value).toEqual([
      {x: 96, y: 0},
    ]);
  });

  it('make a walker that walks to its point once compiled', async () => {
    const source = patrolsEnhancement.apply(project(), COIN);
    const world = Object.values(source.files).find(
      file => file.name === 'main.screen',
    )!;
    const placed: Source = {
      ...source,
      files: {
        ...source.files,
        [world.id]: {
          ...world,
          contents: levelScreen({
            blocks: {
              blocks: [
                {
                  type: 'world_on_screen_loads',
                  x: 20,
                  y: 20,
                  next: {
                    block: {
                      type: 'world_add_actor',
                      fields: {ACTOR: 'actors/coin'},
                      inputs: {
                        DO: {
                          block: {
                            type: 'world_set_position',
                            inputs: {
                              ACTOR: {block: {type: 'world_this_actor'}},
                              X: {
                                block: {type: 'math_number', fields: {NUM: 64}},
                              },
                              Y: {
                                block: {type: 'math_number', fields: {NUM: 64}},
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              ],
            },
          }),
        },
      },
    };
    const {world: game} = await compileProject(projectFiles(placed));
    const coin = [...game.actors].find(actor =>
      String(actor.type).includes('coin'),
    )!;
    let furthest = 0;
    for (let frame = 0; frame < 240; frame++) {
      game.tick(1 / 60);
      furthest = Math.max(furthest, coin.get(PositionProperty).x);
    }
    // Turned on its point, so seen a step short of it after the frame.
    expect(furthest).toBeGreaterThan(64 + 96 - 3);
    expect(furthest).toBeLessThanOrEqual(64 + 96);
  });
});
