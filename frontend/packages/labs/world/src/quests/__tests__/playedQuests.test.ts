// Four quests on a game that is played, each with the code its steps ask for.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {PositionProperty, type World} from '../../engine';
import {keyName} from '../../engine/core/keys';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';
import {questById} from '../catalogue';
import {readGame} from '../game';
import {gameIs, judge} from '../judge';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const GEM = {kind: 'actor' as const, path: 'actors/gem', name: 'Gem'};
const WALL = {kind: 'actor' as const, path: 'actors/wall', name: 'Wall'};
const MAIN = 'screens/main.screen';

type Source = typeof COLLECTOR_SOURCE;
type Given = [typeof HERO, string];

const game = (
  given: Given[],
  blocks: (files: Record<string, string>) => unknown[],
) => {
  const source = given.reduce<Source>(
    (now, [who, verb]) => withStarterVerb(now, who, verb),
    COLLECTOR_SOURCE,
  );
  const bare = projectFiles(source);
  const files = {
    ...bare,
    [MAIN]: JSON.stringify({
      ...JSON.parse(bare[MAIN]),
      blocks: {blocks: {languageVersion: 0, blocks: blocks(bare)}},
    }),
  };
  return {bare, files};
};

const started = async (files: Record<string, string>) => {
  const {world} = await compileProject(files);
  world.tick(1 / 60);
  const of = (path: string) => {
    const ref = refFor(files, path);
    return [...world.actors].filter(one => one.type === ref);
  };
  return {world, of, player: of('actors/hero')[0]};
};

const play = (world: World, frames: number, keys: string[] = []) => {
  for (let frame = 0; frame < frames; frame++) {
    world.setInput(keys.map(keyName));
    world.tick(1 / 60);
  }
};

const subject = {block: {type: 'world_subject_actor'}};

describe('Squash', () => {
  const QUEST = questById('squash')!;
  const {bare, files} = game(
    [
      [HERO, 'stomps'],
      [GEM, 'can-be-stomped'],
    ],
    now => [
      {
        type: 'world_on_Stomping_IsStompedByEvent',
        fields: {SUBJECT: refFor(now, 'actors/gem')},
        next: {block: {type: 'world_remove_actor', inputs: {ACTOR: subject}}},
      },
    ],
  );

  it('unlocks with a stomper, and reads the code', () => {
    expect(gameIs(readGame(projectFiles(COLLECTOR_SOURCE)), QUEST.unlock)).toBe(
      false,
    );
    expect(gameIs(readGame(bare), QUEST.unlock)).toBe(true);
    expect(judge(QUEST, readGame(bare), []).ticked).toBe(1);
    expect(judge(QUEST, readGame(files), []).ticked).toBe(3);
  });

  it('is completed by landing on one', async () => {
    const {world, of, player} = await started(files);
    const gems = of('actors/gem').length;
    const under = of('actors/gem')[0].get(PositionProperty);
    player.set(PositionProperty, {x: under.x, y: under.y - 26} as never);
    play(world, 4);
    expect(of('actors/gem')).toHaveLength(gems - 1);
    expect(judge(QUEST, readGame(files), world.runCounts())).toEqual({
      ticked: 4,
      complete: true,
    });
  });
});

describe('Secret passage', () => {
  const QUEST = questById('secret-passage')!;
  const {bare, files} = game(
    [
      // A plate is pressed only by what has a way of moving.
      [HERO, 'top-down-controls'],
      [GEM, 'is-a-switch'],
      [WALL, 'is-a-switched-wall'],
    ],
    now => [
      {
        type: 'world_on_Switches_IsSwitchedOnEvent',
        fields: {SUBJECT: refFor(now, 'actors/gem')},
        next: {block: {type: 'world_remove_actor', inputs: {ACTOR: subject}}},
      },
    ],
  );

  it('unlocks with a switch, and reads the code', () => {
    expect(gameIs(readGame(bare), QUEST.unlock)).toBe(true);
    expect(judge(QUEST, readGame(bare), []).ticked).toBe(2);
    expect(judge(QUEST, readGame(files), []).ticked).toBe(3);
  });

  it('is completed by stepping on the switch', async () => {
    const {world, of, player} = await started(files);
    player.set(PositionProperty, of('actors/gem')[0].get(PositionProperty));
    play(world, 6);
    expect(judge(QUEST, readGame(files), world.runCounts())).toEqual({
      ticked: 4,
      complete: true,
    });
  });
});

describe('There and back', () => {
  const QUEST = questById('there-and-back')!;
  const {bare, files} = game(
    [
      [GEM, 'teleport-pad'],
      [HERO, 'uses-teleport-pads'],
    ],
    () => [],
  );

  it('unlocks with a pad', () => {
    expect(gameIs(readGame(bare), QUEST.unlock)).toBe(true);
    expect(judge(QUEST, readGame(bare), []).ticked).toBe(1);
  });

  it('is completed by going and coming back, and not by going', async () => {
    const {world, of, player} = await started(files);
    player.set(PositionProperty, of('actors/gem')[0].get(PositionProperty));
    play(world, 4);
    play(world, 2, ['e']);
    play(world, 90);
    expect(judge(QUEST, readGame(files), world.runCounts()).complete).toBe(
      false,
    );
    // A press is a choice, so the pad it arrived at takes it straight back.
    play(world, 2, ['e']);
    play(world, 90);
    expect(judge(QUEST, readGame(files), world.runCounts())).toEqual({
      ticked: 2,
      complete: true,
    });
  });
});

describe('Ouch', () => {
  const QUEST = questById('ouch')!;
  const {bare, files} = game(
    [
      [HERO, 'health'],
      [GEM, 'deals-damage'],
    ],
    now => [
      {
        type: 'world_on_Health_IsDamagedEvent',
        fields: {SUBJECT: refFor(now, 'actors/hero')},
        next: {
          block: {
            type: 'world_play_effect',
            fields: {EFFECT: 'flash'},
            inputs: {ACTOR: subject},
          },
        },
      },
    ],
  );

  it('unlocks with health, and reads the code', () => {
    expect(gameIs(readGame(projectFiles(COLLECTOR_SOURCE)), QUEST.unlock)).toBe(
      false,
    );
    expect(gameIs(readGame(bare), QUEST.unlock)).toBe(true);
    expect(judge(QUEST, readGame(files), []).ticked).toBe(2);
  });

  it('is completed by being hurt', async () => {
    const {world, of, player} = await started(files);
    player.set(PositionProperty, of('actors/gem')[0].get(PositionProperty));
    play(world, 4);
    expect(player.effects().map(one => one.path)).toEqual([
      'stock/effects/flash',
    ]);
    expect(judge(QUEST, readGame(files), world.runCounts())).toEqual({
      ticked: 3,
      complete: true,
    });
  });
});

describe('going to the next scene', () => {
  it('keeps the same hero, and what is in its bag', async () => {
    const {bare} = game(
      [
        [HERO, 'collects'],
        [HERO, 'goes-to-next-scene'],
      ],
      () => [],
    );
    const main = JSON.parse(bare['scenes/main.scene']);
    const files = {
      ...bare,
      'scenes/main.scene': JSON.stringify({...main, order: 0}),
      'scenes/two.scene': JSON.stringify({...main, order: 1}),
    };
    const {world, player} = await started(files);
    const id = player.id;
    expect(player.has).toBeDefined();
    expect(world.startNextScene()).toBe(true);
    world.tick(1 / 60);
    const now = [...world.actors].filter(one => one.type === player.type);
    expect(now).toHaveLength(1);
    expect(now[0]).toBe(player);
    expect(now[0].id).toBe(id);
  });
});
