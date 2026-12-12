// A starter level's HUD: a strip over the top of the game, laid out from
// what is on the Main Screen.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../../__tests__/support/compileProject';
import {COLLECTOR_SOURCE} from '../../../fixtures/collector';
import {projectFiles, refAt} from '../../../runtime/projectFiles';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {actorAt} from '../actorPatch';
import {enhanceWith, enhancementById} from '../enhancements';
import {withHudLaidOut} from '../hud';
import {rootsOf} from '../patch';
import {screenAt, type ScreenData} from '../screenPatch';
import {codeOf} from '../screenPatch';
import {hasEnhancement, withoutEnhancement} from '../unenhance';

const GAME = {kind: 'game' as const, path: 'screens/main', name: 'The game'};

type Placed = {
  id?: string;
  properties?: Record<string, Record<string, unknown>>;
};
const placed = (screen: ScreenData | undefined, id: string) =>
  (screen?.actors as Placed[] | undefined)?.find(one => one.id === id);
const at = (screen: ScreenData | undefined, id: string) =>
  placed(screen, id)?.properties?.positional?.position;

const scored = () =>
  enhanceWith(COLLECTOR_SOURCE, GAME, {picked: ['hud-score'], answers: {}});

describe('the HUD', () => {
  it('lays the score over the top left of the game, on a strip', () => {
    const source = scored();
    const screen = screenAt(source, GAME);
    expect(placed(screen, 'HUD')?.properties?.hasABox).toEqual({
      width: 320,
      height: 32,
    });
    expect(at(screen, 'HUD')).toEqual({x: 160, y: 16});
    expect(at(screen, 'Scoreboard')).toEqual({x: 8, y: 16});
    expect(placed(screen, 'Scoreboard')?.properties?.Label).toMatchObject({
      text_anchor: 'left',
    });
    // Over the game, in no region of the layout: the Viewport keeps it all.
    expect(screen?.layout).toEqual(screenAt(COLLECTOR_SOURCE, GAME)?.layout);
    // The strip is drawn over the game and under what is on it.
    const order = (screen?.actors ?? []).map(one => one.id);
    expect(order.indexOf('HUD')).toBeLessThan(order.indexOf('Scoreboard'));
    expect(order.indexOf('Game')).toBeLessThan(order.indexOf('HUD'));
  });

  it('stacks a second on a side beneath the first, and grows for a third', () => {
    const source = scored();
    const screen = screenAt(source, GAME)!;
    const board = refAt(source, 'actors/scoreboard');
    const two = withHudLaidOut(source, {
      ...screen,
      actors: [...(screen.actors ?? []), {type: board, id: 'Lives'}],
    });
    expect(at(two, 'Scoreboard')).toEqual({x: 8, y: 8});
    expect(at(two, 'Lives')).toEqual({x: 8, y: 24});
    expect(placed(two, 'HUD')?.properties?.hasABox).toMatchObject({height: 32});
    const three = withHudLaidOut(source, {
      ...two,
      actors: [...(two.actors ?? []), {type: board, id: 'Time'}],
    });
    expect(placed(three, 'HUD')?.properties?.hasABox).toMatchObject({
      height: 64,
    });
    expect(at(three, 'Scoreboard')).toEqual({x: 8, y: 16});
    expect(at(three, 'Time')).toEqual({x: 8, y: 48});
  });

  it('puts a bar on the screen at the top right, inside the margin', () => {
    const source = importStockActor(
      scored(),
      stockActorById('healthBar')!,
    ).source;
    const screen = screenAt(source, GAME)!;
    const laid = withHudLaidOut(source, {
      ...screen,
      actors: [
        ...(screen.actors ?? []),
        {type: refAt(source, 'actors/healthBar'), id: 'Health'},
      ],
    });
    expect(at(laid, 'Health')).toEqual({x: 320 - 8 - 56, y: 16});
    expect(placed(laid, 'Health')?.properties?.hasABox).toEqual({
      width: 112,
      height: 16,
    });
  });

  it('goes when nothing is on it', () => {
    const taken = withoutEnhancement(scored(), GAME, 'hud-score');
    const screen = screenAt(taken, GAME);
    expect(placed(screen, 'HUD')).toBeUndefined();
    expect(placed(screen, 'Scoreboard')).toBeUndefined();
  });
});

describe('health on the HUD', () => {
  const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
  const withHealth = () =>
    enhanceWith(COLLECTOR_SOURCE, HERO, {picked: ['health'], answers: {}});
  const shown = () =>
    enhanceWith(withHealth(), GAME, {
      picked: ['hud-health'],
      answers: {'hud-health': 'actors/hero'},
    });
  const ridingBar = (source: ReturnType<typeof shown>) =>
    rootsOf(actorAt(source, HERO)).some(
      root => root.type === 'world_on_Space_CreatedEvent',
    );

  it('puts a Health Bar at the top right, and no code in the game', () => {
    const source = shown();
    const screen = screenAt(source, GAME);
    expect(at(screen, 'Health')).toEqual({x: 320 - 8 - 56, y: 16});
    // The game's code is the learner's: the bar fills itself.
    expect(rootsOf(codeOf(screen))).toEqual(
      rootsOf(codeOf(screenAt(withHealth(), GAME))),
    );
    // …told whose health it shows in its own kind's code.
    const kind = actorAt(source, {
      kind: 'actor',
      path: 'actors/hudHealth',
      name: '',
    });
    expect(kind?.traits).toContain('Health#ShowsHealthTrait');
    expect(JSON.stringify(rootsOf(kind))).toContain(
      JSON.stringify(refAt(source, 'actors/hero')),
    );
  });

  it('takes the shown one’s bar off its head, and keeps its health', () => {
    expect(ridingBar(withHealth())).toBe(true);
    const source = shown();
    expect(ridingBar(source)).toBe(false);
    const health = enhancementById('health')!;
    expect(hasEnhancement(source, HERO, health)).toBe(true);
    expect(health.requiredBy?.(source, HERO)).toBe(
      'The game shows its health on the HUD',
    );
  });

  it('gives the bar back when it is taken away', () => {
    const taken = withoutEnhancement(shown(), GAME, 'hud-health');
    expect(ridingBar(taken)).toBe(true);
    const screen = screenAt(taken, GAME);
    expect(placed(screen, 'Health')).toBeUndefined();
    expect(placed(screen, 'HUD')).toBeUndefined();
    expect(rootsOf(codeOf(screen))).toHaveLength(
      rootsOf(codeOf(screenAt(withHealth(), GAME))).length,
    );
  });

  it('empties as the shown one is hurt, in the game itself', async () => {
    const {world, modules} = await compileProject(projectFiles(shown()));
    const health = modules['rules/health'] as unknown as {
      HasHealthTrait: never;
      TakeDamageAction: never;
    };
    world.tick(1 / 60);
    world.tick(1 / 60);
    const actors = [...world.actors];
    const hero = actors.find(one => one.has(health.HasHealthTrait))!;
    const bar = actors.find(one => /(^|:)Health$/.test(one.id))!;
    const filled = () => {
      const state = (
        world.renderSnapshot() as Array<{
          actor: unknown;
          drawing?: {commands: Array<{op: string; width?: number}>};
        }>
      ).find(one => one.actor === bar)!;
      return state.drawing!.commands[1].width!;
    };
    const whole = filled();
    expect(whole).toBeGreaterThan(0);
    hero.act(health.TakeDamageAction, 1);
    world.tick(1 / 60);
    expect(filled()).toBeLessThan(whole);
  }, 60000);
});
