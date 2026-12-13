// The first quest, on a game that is played: unlocked by the ability, ticked
// by the scene, completed by collecting.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {PositionProperty} from '../../engine';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';
import {questById} from '../catalogue';
import {readGame} from '../game';
import {gameIs, judge} from '../judge';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const GEM = {kind: 'actor' as const, path: 'actors/gem', name: 'Gem'};
const QUEST = questById('treasure-hunter')!;

describe('Treasure hunter', () => {
  it('is locked until something collects', () => {
    const bare = readGame(projectFiles(COLLECTOR_SOURCE));
    expect(gameIs(bare, QUEST.unlock)).toBe(false);
    const collecting = readGame(
      projectFiles(withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects')),
    );
    expect(gameIs(collecting, QUEST.unlock)).toBe(true);
    expect(judge(QUEST, collecting, []).ticked).toBe(0);
  });

  it('is completed by collecting three in one play', async () => {
    const files = projectFiles(
      withStarterVerb(
        withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects'),
        GEM,
        'can-be-collected',
      ),
    );
    const game = readGame(files);
    const {world} = await compileProject(files);
    world.tick(1 / 60);
    const of = (path: string) =>
      [...world.actors].filter(one => one.type === refFor(files, path));
    const [hero] = of('actors/hero');
    const gems = of('actors/gem');
    expect(gems.length).toBeGreaterThanOrEqual(3);
    expect(judge(QUEST, game, world.runCounts())).toEqual({
      ticked: 1,
      complete: false,
    });
    for (const [at, gem] of gems.slice(0, 3).entries()) {
      hero.set(PositionProperty, gem.get(PositionProperty));
      world.tick(1 / 60);
      world.tick(1 / 60);
      expect(judge(QUEST, game, world.runCounts()).complete).toBe(at === 2);
    }
    // Collection took the gems away; no block of the learner's did.
    expect(world.runCounts().some(run => run.what === 'block')).toBe(false);
  });

  it('counts a block in the game’s code as having run, and no other', async () => {
    const files = projectFiles(
      withStarterVerb(
        withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects'),
        GEM,
        'can-be-collected',
      ),
    );
    const bat = refFor(files, 'actors/bat');
    const gem = refFor(files, 'actors/gem');
    const withCode = (path: string, blocks: unknown[]) =>
      JSON.stringify({
        ...JSON.parse(files[path]),
        blocks: {blocks: {languageVersion: 0, blocks}},
      });
    const {world} = await compileProject({
      ...files,
      // An actor's own code is not the learner's in the simple lab.
      'actors/gem.actor': withCode('actors/gem.actor', [
        {
          type: 'world_on_Collection_IsCollectedByEvent',
          next: {
            block: {
              type: 'world_remove_actor',
              inputs: {ACTOR: {block: {type: 'world_this_actor'}}},
            },
          },
        },
      ]),
      'screens/main.screen': JSON.stringify({
        ...JSON.parse(files['screens/main.screen']),
        blocks: {
          blocks: {
            languageVersion: 0,
            blocks: [
              {
                type: 'world_on_Collection_CollectsEvent',
                fields: {SUBJECT: refFor(files, 'actors/hero')},
                next: {
                  block: {
                    type: 'world_remove_actor',
                    inputs: {
                      ACTOR: {
                        block: {type: 'world_actor_kind', fields: {ACTOR: bat}},
                      },
                    },
                  },
                },
              },
            ],
          },
        },
      }),
    });
    world.tick(1 / 60);
    const of = (path: string) =>
      [...world.actors].filter(one => one.type === refFor(files, path));
    of('actors/hero')[0].set(
      PositionProperty,
      of('actors/gem')[0].get(PositionProperty),
    );
    world.tick(1 / 60);
    world.tick(1 / 60);
    expect(of('actors/bat')).toEqual([]);
    expect(gem).toBeDefined();
    expect(world.runCounts().filter(run => run.what === 'block')).toEqual([
      {
        what: 'block',
        owner: 'world',
        id: 'remove actor',
        kinds: [bat],
        count: 1,
      },
    ]);
  });
});
