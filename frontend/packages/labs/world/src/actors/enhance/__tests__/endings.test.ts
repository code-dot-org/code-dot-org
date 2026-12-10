// The game's two endings, as edits and then as a game.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../../__tests__/support/compileProject';
import {PositionProperty, Vector} from '../../../engine';
import type {Actor, Property} from '../../../engine';
import {COLLECTOR_SOURCE} from '../../../fixtures/collector';
import {fileIdAt, projectFiles, refAt} from '../../../runtime/projectFiles';
import {bannerPath} from '../endings';
import {enhanceWith, enhancementById} from '../enhancements';
import {hasEnhancement, withoutEnhancement} from '../unenhance';

const GAME = {kind: 'game' as const, path: 'screens/main', name: 'Collector'};
const actor = (stem: string) => ({
  kind: 'actor' as const,
  path: `actors/${stem}`,
  name: stem,
});

type Source = typeof COLLECTOR_SOURCE;

const give = (
  source: Source,
  target: typeof GAME | ReturnType<typeof actor>,
  id: string,
  answer?: string,
) =>
  enhanceWith(source, target, {
    picked: [id],
    answers: answer ? {[id]: answer} : {},
  });

const screenOf = (source: Source) =>
  JSON.parse(source.files[fileIdAt(source, 'screens/main.screen')!].contents);

/** Collector made a game by the cards: a Hero to lose and Gems to take. */
const game = () => {
  let source = COLLECTOR_SOURCE;
  source = give(source, actor('hero'), 'collects');
  source = give(source, actor('hero'), 'health');
  source = give(source, actor('gem'), 'can-be-collected');
  source = give(source, actor('bat'), 'deals-damage');
  return source;
};

const LOST = enhancementById('lost-when-out')!;
const WON = enhancementById('won-when-collected')!;

describe('the endings, as edits', () => {
  it('ask about the kinds that can end a game that way, and no others', () => {
    expect(LOST.asks!.options(game(), GAME)).toEqual([
      {value: 'actors/hero', name: 'Hero'},
    ]);
    expect(WON.asks!.options(game(), GAME)).toEqual([
      {value: 'actors/gem', name: 'Gem'},
    ]);
    expect(LOST.asks!.options(COLLECTOR_SOURCE, GAME)).toEqual([]);
  });

  it('write a handler on the screen and put one Banner over it', () => {
    let source = give(game(), GAME, 'lost-when-out', 'actors/hero');
    source = give(source, GAME, 'won-when-collected', 'actors/gem');
    const screen = screenOf(source);

    expect(
      screen.blocks.blocks.blocks.map((root: {type: string}) => root.type),
    ).toEqual([
      'world_on_Health_RunsOutOfHealthEvent',
      'world_on_Collection_IsCollectedByEvent',
    ]);
    const banners = screen.actors.filter(
      (one: {type: string}) => one.type === refAt(source, bannerPath),
    );
    expect(banners).toHaveLength(1);
    // Over the middle, and in no region of the layout.
    expect(banners[0].properties.positional.position).toEqual({x: 160, y: 160});
    expect(screen.layout).toEqual({dock: 'Game'});
    expect(fileIdAt(source, 'rules/goals.rule')).toBeTruthy();

    expect(hasEnhancement(source, GAME, LOST)).toBe(true);
    expect(LOST.applied(source, GAME, 'actors/hero')).toBe(true);
    expect(LOST.applied(source, GAME, 'actors/bat')).toBe(false);
    // Asked twice, it is written once.
    expect(give(source, GAME, 'lost-when-out', 'actors/hero')).toEqual(source);
  });

  it('are taken back, the Banner going with the last of them', () => {
    const one = give(game(), GAME, 'lost-when-out', 'actors/hero');
    const both = give(one, GAME, 'won-when-collected', 'actors/gem');

    const lostOnly = withoutEnhancement(both, GAME, 'won-when-collected');
    expect(hasEnhancement(lostOnly, GAME, WON)).toBe(false);
    expect(hasEnhancement(lostOnly, GAME, LOST)).toBe(true);
    expect(screenOf(lostOnly).actors).toEqual(screenOf(one).actors);
    expect(screenOf(lostOnly).blocks.blocks.blocks).toEqual(
      screenOf(one).blocks.blocks.blocks,
    );

    const neither = withoutEnhancement(lostOnly, GAME, 'lost-when-out');
    expect(screenOf(neither).actors).toEqual(screenOf(game()).actors);
    expect(screenOf(neither).blocks.blocks.blocks).toEqual([]);
  });

  it('take the scoreboard back, and the bar it sat in', () => {
    const before = game();
    const scored = give(before, GAME, 'scoreboard');
    expect(screenOf(scored).layout.first).toEqual({dock: 'Scoreboard'});

    const after = withoutEnhancement(scored, GAME, 'scoreboard');
    expect(screenOf(after).layout).toEqual({dock: 'Game'});
    expect(screenOf(after).actors).toEqual(screenOf(before).actors);
  });
});

describe('the endings, played', () => {
  const played = async () => {
    let source = give(game(), GAME, 'lost-when-out', 'actors/hero');
    source = give(source, GAME, 'won-when-collected', 'actors/gem');
    const {world, modules} = await compileProject(projectFiles(source));
    const text = modules['actors/label'].TextProperty as Property<string>;
    const named = (id: string) =>
      [...world.actors].find(one => one.id === id) as Actor | undefined;
    const run = (frames: number) => {
      for (let frame = 0; frame < frames; frame++) {
        world.tick(1 / 60);
      }
    };
    return {world, text, named, run};
  };

  it('says nothing while the game is on', async () => {
    const {text, named, run} = await played();
    run(30);
    expect(named('Banner')!.get(text)).toBe('');
  }, 60000);

  it('is won when the last Gem is taken, two of them in one tick', async () => {
    const {text, named, run} = await played();
    const hero = named('hero')!;
    const onto = (id: string) =>
      named(id)!.set(
        PositionProperty,
        new Vector(0, 0).add(hero.get(PositionProperty)),
      );

    onto('gem1');
    run(5);
    expect(named('gem1')).toBeUndefined();
    expect(named('Banner')!.get(text)).toBe('');

    onto('gem2');
    onto('gem3');
    run(5);
    expect(named('Banner')!.get(text)).toBe('YOU WIN');
  }, 60000);

  it('is lost when the Hero is out of health, and the Hero goes', async () => {
    const {text, named, run} = await played();
    named('bat')!.set(PositionProperty, named('hero')!.get(PositionProperty));
    for (let second = 0; second < 60 && named('hero'); second++) {
      run(60);
    }
    expect(named('hero')).toBeUndefined();
    expect(named('Banner')!.get(text)).toBe('GAME OVER');
  }, 60000);
});
