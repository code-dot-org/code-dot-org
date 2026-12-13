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
  });
});
