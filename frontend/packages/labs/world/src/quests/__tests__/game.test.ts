import {describe, expect, it} from 'vitest';

import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';
import {readGame} from '../game';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};

const withBlocks = (contents: string, blocks: unknown[]): string =>
  JSON.stringify({
    ...JSON.parse(contents),
    blocks: {blocks: {languageVersion: 0, blocks}},
  });

describe('reading a game for its quests', () => {
  const files = projectFiles(
    withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects'),
  );
  const hero = refFor(files, 'actors/hero');
  const gem = refFor(files, 'actors/gem');
  const wall = refFor(files, 'actors/wall');

  it('says each kind’s traits and how many are placed', () => {
    const {kinds} = readGame(files);
    const read = (id: string) => kinds.find(kind => kind.id === id)!;
    expect(read(hero).traits.has('Collection#CollectsTrait')).toBe(true);
    // Collects requires it.
    expect(read(hero).traits.has('Collisions#CanCollideTrait')).toBe(true);
    expect(read(hero).placed).toBe(1);
    expect(read(wall).placed).toBeGreaterThan(4);
  });

  it('says what a hat in the game’s code names, and what is under it', () => {
    const game = readGame({
      ...files,
      'screens/main.screen': withBlocks(files['screens/main.screen'], [
        {
          type: 'world_on_Collection_CollectsEvent',
          fields: {SUBJECT: hero, FILTER0: gem},
          next: {
            block: {
              type: 'controls_repeat_ext',
              inputs: {
                DO: {
                  block: {
                    type: 'world_remove_actor',
                    inputs: {ACTOR: {block: {type: 'world_object_actor'}}},
                  },
                },
              },
              next: {
                block: {
                  type: 'world_do_Motion_StopAction',
                  inputs: {ACTOR: {block: {type: 'world_subject_actor'}}},
                },
              },
            },
          },
        },
      ]),
    });
    const read = (type: string) => game.blocks.find(one => one.type === type)!;
    expect([...read('world_on_Collection_CollectsEvent').names].sort()).toEqual(
      [hero, gem].sort(),
    );
    expect(read('world_remove_actor').under).toEqual([
      'controls_repeat_ext',
      'world_on_Collection_CollectsEvent',
    ]);
    expect([...read('world_remove_actor').names]).toEqual([gem]);
    // Beside the loop, not inside it.
    expect(read('world_do_Motion_StopAction').under).toEqual([
      'world_on_Collection_CollectsEvent',
    ]);
    expect([...read('world_do_Motion_StopAction').names]).toEqual([hero]);
  });

  it('does not read an actor’s own code', () => {
    const game = readGame({
      ...files,
      'actors/hero.actor': withBlocks(files['actors/hero.actor'], [
        {type: 'world_on_Collection_CollectsEvent', fields: {FILTER0: gem}},
      ]),
    });
    expect(game.blocks).toEqual([]);
  });

  it('does not count an orphan, or a hat the file cannot hold', () => {
    const game = readGame({
      ...files,
      'screens/main.screen': withBlocks(files['screens/main.screen'], [
        {
          type: 'world_remove_actor',
          disabledReasons: ['ORPHANED'],
          inputs: {ACTOR: {block: {type: 'world_object_actor'}}},
        },
        {
          type: 'world_on_Collection_CollectsEvent',
          disabledReasons: ['MISPLACED'],
          fields: {SUBJECT: hero, FILTER0: gem},
        },
      ]),
    });
    expect(game.blocks).toEqual([]);
  });

  it('reads the subject a hat in the game’s code picks', () => {
    const game = readGame({
      ...files,
      'screens/main.screen': withBlocks(files['screens/main.screen'], [
        {
          type: 'world_on_Collisions_StartsTouchingEvent',
          fields: {SUBJECT: wall, FILTER0: hero},
          next: {
            block: {
              type: 'world_remove_actor',
              inputs: {ACTOR: {block: {type: 'world_subject_actor'}}},
            },
          },
        },
      ]),
    });
    const removal = game.blocks.find(one => one.type === 'world_remove_actor')!;
    expect([...removal.names]).toEqual([wall]);
  });
});
