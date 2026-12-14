// `play ⟨Flash⟩ on ⟨actor⟩` in the game's code: what is below it waits.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {PositionProperty} from '../../engine';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';
import {questById} from '../catalogue';
import {readGame} from '../game';
import {judge} from '../judge';

const MAIN = 'screens/main.screen';

describe('play an effect, in the game’s code', () => {
  // Collecting is what gives the Hero something to touch with.
  const bare = projectFiles(
    withStarterVerb(
      COLLECTOR_SOURCE,
      {kind: 'actor', path: 'actors/hero', name: 'Hero'},
      'collects',
    ),
  );
  const hero = refFor(bare, 'actors/hero');
  const wall = refFor(bare, 'actors/wall');
  const files = {
    ...bare,
    [MAIN]: JSON.stringify({
      ...JSON.parse(bare[MAIN]),
      blocks: {
        blocks: {
          languageVersion: 0,
          blocks: [
            {
              type: 'world_on_Collisions_StartsTouchingEvent',
              fields: {SUBJECT: hero, FILTER0: wall},
              next: {
                block: {
                  type: 'world_play_effect',
                  fields: {EFFECT: 'flash'},
                  inputs: {ACTOR: {block: {type: 'world_object_actor'}}},
                  next: {
                    block: {
                      type: 'world_remove_actor',
                      inputs: {ACTOR: {block: {type: 'world_object_actor'}}},
                    },
                  },
                },
              },
            },
          ],
        },
      },
    }),
  };

  it('flashes the wall, and removes it when the flash is over', async () => {
    const {world} = await compileProject(files);
    world.tick(1 / 60);
    const of = (ref: string) =>
      [...world.actors].filter(one => one.type === ref);
    const walls = of(wall).length;
    const touched = of(wall)[0];
    of(hero)[0].set(PositionProperty, touched.get(PositionProperty));
    world.tick(1 / 60);
    world.tick(1 / 60);
    expect(touched.effects().map(one => one.path)).toEqual([
      'stock/effects/flash',
    ]);
    expect(of(wall)).toHaveLength(walls);
    for (let frame = 0; frame < 24; frame++) {
      world.tick(1 / 60);
    }
    expect(of(wall).length).toBeLessThan(walls);
    expect(
      judge(questById('gone-in-a-puff')!, readGame(files), world.runCounts())
        .complete,
    ).toBe(true);
    expect(world.runCounts().filter(run => run.what === 'block')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({id: 'play effect', kinds: [wall]}),
        expect.objectContaining({id: 'remove actor', kinds: [wall]}),
      ]),
    );
  });
});
