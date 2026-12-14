// Two of the first quests on a game that is played, with the code a learner
// would write in the game's code.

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
const GAME = {kind: 'game' as const, path: 'screens/main', name: 'The game'};
const MAIN = 'screens/main.screen';

const withCode = (
  files: Readonly<Record<string, string>>,
  blocks: unknown[],
): Record<string, string> => ({
  ...files,
  [MAIN]: JSON.stringify({
    ...JSON.parse(files[MAIN]),
    blocks: {blocks: {languageVersion: 0, blocks}},
  }),
});

const number = (value: number) => ({
  shadow: {type: 'math_number', fields: {NUM: value}},
});

describe('Locked door', () => {
  const QUEST = questById('locked-door')!;
  const bare = projectFiles(
    withStarterVerb(
      withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects'),
      GEM,
      'goes-in-the-bag',
    ),
  );
  const hero = refFor(bare, 'actors/hero');
  const gem = refFor(bare, 'actors/gem');
  const wall = refFor(bare, 'actors/wall');
  const subject = {block: {type: 'world_subject_actor'}};
  const files = withCode(bare, [
    {
      type: 'world_on_Collisions_StartsTouchingEvent',
      fields: {SUBJECT: hero, FILTER0: wall},
      next: {
        block: {
          type: 'controls_if',
          inputs: {
            IF0: {
              block: {
                type: 'world_query_Inventory_HasAQuery',
                fields: {WHAT: gem},
                inputs: {ACTOR: subject},
              },
            },
            DO0: {
              block: {
                type: 'world_do_Inventory_SpendsAAction',
                fields: {VALUE: gem},
                inputs: {ACTOR: subject},
                next: {
                  block: {
                    type: 'world_remove_actor',
                    inputs: {ACTOR: {block: {type: 'world_object_actor'}}},
                  },
                },
              },
            },
          },
        },
      },
    },
  ]);

  it('unlocks with something that goes in the bag, and reads the code', () => {
    expect(gameIs(readGame(projectFiles(COLLECTOR_SOURCE)), QUEST.unlock)).toBe(
      false,
    );
    expect(gameIs(readGame(bare), QUEST.unlock)).toBe(true);
    expect(judge(QUEST, readGame(bare), []).ticked).toBe(0);
    expect(judge(QUEST, readGame(files), []).ticked).toBe(3);
  });

  it('is completed by opening the door with a key, and not without one', async () => {
    const game = readGame(files);
    const {world} = await compileProject(files);
    world.tick(1 / 60);
    const of = (ref: string) =>
      [...world.actors].filter(one => one.type === ref);
    const [player] = of(hero);
    const go = (to: {get: (typeof player)['get']}) => {
      player.set(PositionProperty, to.get(PositionProperty));
      world.tick(1 / 60);
      world.tick(1 / 60);
    };
    const doors = of(wall).length;
    expect(doors).toBeGreaterThan(0);

    go(of(wall)[0]);
    expect(of(wall)).toHaveLength(doors);
    expect(judge(QUEST, game, world.runCounts()).ticked).toBe(3);

    player.set(PositionProperty, {x: -500, y: -500} as never);
    world.tick(1 / 60);
    go(of(gem)[0]);
    go(of(wall)[0]);
    expect(of(wall)).toHaveLength(doors - 1);
    expect(judge(QUEST, game, world.runCounts())).toEqual({
      ticked: 5,
      complete: true,
    });
  });
});

describe('Again and again', () => {
  const QUEST = questById('again-and-again')!;
  // The score's blocks are offered once the game has a score.
  const bare = projectFiles(
    withStarterVerb(COLLECTOR_SOURCE, GAME, 'hud-score'),
  );
  const repeat = (times: number) => [
    {
      type: 'world_on_a_scene_starts',
      next: {
        block: {
          type: 'controls_repeat_ext',
          inputs: {
            TIMES: number(times),
            DO: {
              block: {
                type: 'world_do_Scoring_AddToTheScoreAction',
                inputs: {VALUE: number(10)},
              },
            },
          },
        },
      },
    },
  ];

  it('is hidden until a repeat is in the game’s code', () => {
    expect(QUEST.hidden).toBe(true);
    expect(gameIs(readGame(bare), QUEST.unlock)).toBe(false);
    expect(gameIs(readGame(withCode(bare, repeat(5))), QUEST.unlock)).toBe(
      true,
    );
  });

  it.each([
    [3, false],
    [5, true],
  ])('repeating %i times completes it: %s', async (times, complete) => {
    const files = withCode(bare, repeat(times));
    const {world} = await compileProject(files);
    world.tick(1 / 60);
    world.tick(1 / 60);
    expect(judge(QUEST, readGame(files), world.runCounts())).toEqual({
      ticked: complete ? 2 : 1,
      complete,
    });
  });
});

describe('the quests that pay in effects', () => {
  it('ticks Set the scene when a scene has an effect', () => {
    const quest = questById('set-the-scene')!;
    const files = projectFiles(COLLECTOR_SOURCE);
    expect(judge(quest, readGame(files), []).complete).toBe(false);
    const scene = Object.keys(files).find(path => path.endsWith('.scene'))!;
    const lit = {
      ...files,
      [scene]: JSON.stringify({
        ...JSON.parse(files[scene]),
        effects: [{effect: 'effects/vignette', on: true}],
      }),
    };
    expect(judge(quest, readGame(lit), []).complete).toBe(true);
  });
});
