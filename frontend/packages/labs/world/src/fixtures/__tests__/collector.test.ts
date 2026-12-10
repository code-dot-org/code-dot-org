// Collector, the project written for the starter mode: nothing in it does
// anything, and the card's verbs are enough to make it a game.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {purposeOf} from '../../actors/actorPurpose';
import {PositionProperty} from '../../engine';
import {keyName} from '../../engine/core/keys';
import {starterVerbsFor, withStarterVerb} from '../../mapEditor/starterVerbs';
import {filePath, projectFiles} from '../../runtime/projectFiles';
import {COLLECTOR_SOURCE} from '../collector';

const target = (stem: string, name: string) => ({
  kind: 'actor' as const,
  path: `actors/${stem}`,
  name,
});
const HERO = target('hero', 'Hero');
const BAT = target('bat', 'Bat');

/**
 * The actors the palette lists: those for a game. The Viewport and the Label
 * it acts like are the lab's, for an interface, and are left out.
 */
const actors = Object.entries(COLLECTOR_SOURCE.files).filter(
  ([id, file]) =>
    (filePath(COLLECTOR_SOURCE, id) ?? '').endsWith('.actor') &&
    purposeOf(file.contents) === 'game',
);

describe('Collector', () => {
  it('holds four actors for the stage, none with code or a verb', () => {
    expect(actors.map(([, file]) => file.name).sort()).toEqual([
      'bat.actor',
      'gem.actor',
      'hero.actor',
      'wall.actor',
    ]);
    for (const [, file] of actors) {
      const roots =
        JSON.parse(file.contents ?? '{}').blocks?.blocks?.blocks ?? [];
      expect(roots, file.name).toEqual([]);
    }
    for (const one of [HERO, BAT]) {
      const verbs = starterVerbsFor(COLLECTOR_SOURCE, one);
      expect(
        verbs.filter(verb => verb.has),
        one.name,
      ).toEqual([]);
      expect(verbs.length, one.name).toBeGreaterThan(5);
    }
  });

  it('lets a Hero that walks and jumps jump from the wall it lands on', async () => {
    const source = withStarterVerb(
      COLLECTOR_SOURCE,
      HERO,
      'platformer-controls',
    );
    const {world} = await compileProject(projectFiles(source));
    const hero = [...world.actors].find(actor => actor.id === 'hero')!;
    const play = (frames: number, keys: string[] = []) => {
      for (let frame = 0; frame < frames; frame++) {
        world.setInput(keys.map(keyName));
        world.tick(1 / 60);
      }
    };
    play(180);
    const floor = hero.get(PositionProperty).y;
    play(1, [' ']);
    let highest = floor;
    for (let frame = 0; frame < 60; frame++) {
      play(1);
      highest = Math.min(highest, hero.get(PositionProperty).y);
    }
    expect(highest).toBeLessThan(floor - 8);
  }, 60000);

  it('stands still as it is given', async () => {
    const {world} = await compileProject(projectFiles(COLLECTOR_SOURCE));
    const places = () =>
      [...world.actors].map(actor => ({...actor.get(PositionProperty)}));
    const before = places();
    for (let frame = 0; frame < 30; frame++) {
      world.tick(1 / 60);
    }
    expect(places()).toEqual(before);
  }, 60000);

  it('becomes a game by the card’s verbs alone', async () => {
    let source = COLLECTOR_SOURCE;
    source = withStarterVerb(source, HERO, 'top-down-controls');
    source = withStarterVerb(source, HERO, 'collects');
    source = withStarterVerb(source, HERO, 'health');
    source = withStarterVerb(source, target('gem', 'Gem'), 'can-be-collected');
    source = withStarterVerb(source, BAT, 'chases', 'actors/hero');
    source = withStarterVerb(source, BAT, 'deals-damage');
    expect(
      starterVerbsFor(source, BAT)
        .filter(verb => verb.has)
        .map(verb => verb.id),
    ).toEqual(['chases', 'deals-damage']);

    const {world} = await compileProject(projectFiles(source));
    const bat = [...world.actors].find(actor => actor.id === 'bat')!;
    const hero = [...world.actors].find(actor => actor.id === 'hero')!;
    const apart = () => {
      const a = bat.get(PositionProperty);
      const b = hero.get(PositionProperty);
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const was = apart();
    for (let frame = 0; frame < 30; frame++) {
      world.tick(1 / 60);
    }
    // The Bat has come after the Hero.
    expect(apart()).toBeLessThan(was);
  }, 60000);
});
