// A grid step on a played game: the picture glides, the box jumps on arrival.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {PositionProperty, type Actor, type World} from '../../engine';
import {keyName} from '../../engine/core/keys';
import {DrawnOffsetProperty} from '../../engine/rules/animation';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const GEM = {kind: 'actor' as const, path: 'actors/gem', name: 'Gem'};
const TILE = 32;

const started = async () => {
  const files = projectFiles(
    (
      [
        [HERO, 'grid-controls'],
        [HERO, 'collects'],
        [GEM, 'can-be-collected'],
      ] as const
    ).reduce<typeof COLLECTOR_SOURCE>(
      (now, [who, verb]) => withStarterVerb(now, who, verb),
      COLLECTOR_SOURCE,
    ),
  );
  const {world} = await compileProject(files);
  world.tick(1 / 60);
  const of = (path: string) => {
    const ref = refFor(files, path);
    return [...world.actors].filter(one => one.type === ref);
  };
  const hero = of('actors/hero')[0];
  const gems = () => of('actors/gem');
  const walls = of('actors/wall');
  for (const wall of walls) {
    wall.set(PositionProperty, {x: -900, y: -900} as never);
  }
  return {world, hero, gems};
};

const frame = (world: World, keys: string[] = []) => {
  world.setInput(keys.map(keyName));
  world.tick(1 / 60);
};

const put = (who: Actor, x: number, y: number) =>
  who.set(PositionProperty, {x, y} as never);

describe('a grid step', () => {
  it('keeps the actor on its square while the picture crosses', async () => {
    const {world, hero, gems} = await started();
    for (const gem of gems()) {
      put(gem, -900, 900);
    }
    put(hero, 320, 320);
    frame(world, ['up arrow']);
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      frame(world);
      expect(hero.get(PositionProperty).y).toBe(320);
      seen.push(hero.get(DrawnOffsetProperty).y);
    }
    expect(seen.every(y => y < 0 && y > -TILE)).toBe(true);
    expect([...seen].sort((a, b) => b - a)).toEqual(seen);
    for (let i = 0; i < 12; i++) {
      frame(world);
    }
    expect(hero.get(PositionProperty).y).toBe(320 - TILE);
    expect(hero.get(DrawnOffsetProperty).y).toBe(0);
  });

  it('touches nothing two squares on, and the next square on arrival', async () => {
    const {world, hero, gems} = await started();
    const [gem, ...rest] = gems();
    for (const other of rest) {
      put(other, -900, 900);
    }
    put(hero, 320, 320);
    put(gem, 320, 320 - 2 * TILE);
    const count = gems().length;
    frame(world, ['up arrow']);
    for (let i = 0; i < 20; i++) {
      frame(world);
    }
    expect(hero.get(PositionProperty).y).toBe(320 - TILE);
    expect(gems().length).toBe(count);

    frame(world, ['up arrow']);
    for (let i = 0; i < 4; i++) {
      frame(world);
      expect(gems().length).toBe(count);
    }
    for (let i = 0; i < 16; i++) {
      frame(world);
    }
    expect(gems().length).toBe(count - 1);
  });
});
