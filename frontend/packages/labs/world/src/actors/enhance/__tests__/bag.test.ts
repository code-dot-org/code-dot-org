// Goes in the bag: a thing collected and kept to spend, with no code.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../../__tests__/support/compileProject';
import {PositionProperty} from '../../../engine';
import {COLLECTOR_SOURCE} from '../../../fixtures/collector';
import {projectFiles} from '../../../runtime/projectFiles';
import {
  starterVerbsFor,
  withStarterVerb,
} from '../../../sceneEditor/starterVerbs';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {actorAt} from '../actorPatch';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const GEM = {kind: 'actor' as const, path: 'actors/gem', name: 'Gem'};

/** The Hero collects; the Gem goes in the bag — in either order. */
const kept = (heroFirst: boolean) =>
  heroFirst
    ? withStarterVerb(
        withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects'),
        GEM,
        'goes-in-the-bag',
      )
    : withStarterVerb(
        withStarterVerb(COLLECTOR_SOURCE, GEM, 'goes-in-the-bag'),
        HERO,
        'collects',
      );

describe('going in the bag', () => {
  it('gives whatever collects a bag, whichever comes first', () => {
    for (const heroFirst of [true, false]) {
      const source = kept(heroFirst);
      expect(actorAt(source, HERO)?.traits).toContain('Inventory#CarriesTrait');
      expect(actorAt(source, GEM)?.traits).toEqual(
        expect.arrayContaining([
          'Collection#CanBeCollectedTrait',
          'Inventory#CanBeCarriedTrait',
        ]),
      );
      expect(
        starterVerbsFor(source, GEM).find(verb => verb.id === 'goes-in-the-bag')
          ?.has,
      ).toBe(true);
    }
  });

  it('puts what is walked into in the bag, once', async () => {
    const {world, modules} = await compileProject(projectFiles(kept(true)));
    const inventory = modules['rules/inventory'] as unknown as {
      ThingsProperty: never;
      SpendsAAction: never;
    };
    world.tick(1 / 60);
    const actors = [...world.actors];
    const hero = actors.find(one => /(^|:)hero$/i.test(one.id))!;
    const gem = actors.find(one => /(^|:)gem1$/.test(one.id))!;
    hero.set(PositionProperty, gem.get(PositionProperty));
    for (let frame = 0; frame < 5; frame++) {
      world.tick(1 / 60);
    }
    const things = () => hero.get(inventory.ThingsProperty) as unknown[];
    expect(things()).toHaveLength(1);
    expect(things()[0]).toBe(gem);
    // Spent, it stays spent: the record still holds it, and it is not kept
    // a second time.
    (hero as unknown as {act(action: never, ...rest: unknown[]): void}).act(
      inventory.SpendsAAction,
      gem.type,
    );
    for (let frame = 0; frame < 5; frame++) {
      world.tick(1 / 60);
    }
    expect(things()).toEqual([]);
  }, 60000);

  it('shows what is in the bag in the middle of the HUD', async () => {
    const GAME = {kind: 'game' as const, path: 'screens/main', name: ''};
    const shown = withStarterVerb(kept(true), GAME, 'hud-bag', 'actors/hero');
    const {world} = await compileProject(projectFiles(shown));
    world.tick(1 / 60);
    const actors = [...world.actors];
    const hero = actors.find(one => /(^|:)hero$/i.test(one.id))!;
    const gem = actors.find(one => /(^|:)gem1$/.test(one.id))!;
    const bag = actors.find(one => /(^|:)Bag$/.test(one.id))!;
    const images = () =>
      (
        world.renderSnapshot() as Array<{
          actor: unknown;
          drawing?: {commands: Array<{op: string; sprite?: string}>};
        }>
      )
        .find(one => one.actor === bag)!
        .drawing!.commands.filter(command => command.op === 'image');
    expect(images()).toEqual([]);
    hero.set(PositionProperty, gem.get(PositionProperty));
    for (let frame = 0; frame < 5; frame++) {
      world.tick(1 / 60);
    }
    expect(images().map(image => image.sprite)).toEqual(['gem.png']);
  }, 60000);

  it('gives whoever the HUD shows a bag, where nothing had', async () => {
    // A stock Key can be carried without anything having been given a bag,
    // and the HUD drew what was not there (the user's report, 2026-12-12).
    const GAME = {kind: 'game' as const, path: 'screens/main', name: ''};
    const collecting = importStockActor(
      withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects'),
      stockActorById('key')!,
    ).source;
    expect(actorAt(collecting, HERO)?.traits).not.toContain(
      'Inventory#CarriesTrait',
    );
    const shown = withStarterVerb(collecting, GAME, 'hud-bag', 'actors/hero');
    expect(actorAt(shown, HERO)?.traits).toContain('Inventory#CarriesTrait');
    const {world} = await compileProject(projectFiles(shown));
    for (let frame = 0; frame < 5; frame++) {
      world.tick(1 / 60);
    }
    // Every frame drew: the bag among it, and the level under it.
    expect(world.renderSnapshot().length).toBeGreaterThan(10);
  }, 60000);

  it('leaves the editor its pictures, the bag unplayed', async () => {
    // The editors draw every kind in a world that never ticks, where the
    // HUD Bag has not been told whose bag it shows; its drawing threw and
    // took every picture with it (the user's report, 2026-12-12).
    const GAME = {kind: 'game' as const, path: 'screens/main', name: ''};
    const shown = withStarterVerb(kept(true), GAME, 'hud-bag', 'actors/hero');
    const {modules} = await compileProject(projectFiles(shown));
    const unplayed = () =>
      (
        modules['screens/main'].default as unknown as {
          instantiate(): {
            beUnplayed(): void;
            useActorKind(type: string, builder: unknown): void;
            addActor(actor: unknown): void;
            renderSnapshot(): unknown[];
          };
        }
      ).instantiate();
    const kinds = (world: ReturnType<typeof unplayed>) => {
      for (const [path, module] of Object.entries(modules)) {
        if (path.startsWith('actors/')) {
          const builder = module.default as unknown as {
            instantiate(id: string): {type: string};
          };
          const actor = builder.instantiate(`thumb:${path}`);
          world.useActorKind(actor.type, builder);
          world.addActor(actor);
        }
      }
      return world;
    };
    expect(() => kinds(unplayed()).renderSnapshot()).toThrow();
    const looked = unplayed();
    looked.beUnplayed();
    expect(kinds(looked).renderSnapshot().length).toBeGreaterThan(3);
  }, 60000);
});
