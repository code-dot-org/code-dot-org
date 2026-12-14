// Teleport pads — as edits, and then as a game.
//
// The thing worth pinning first is the thing I got wrong out loud: a pad needs
// no second actor. Pads find each other by COLOUR rather than by naming one
// another, so two placements of the same actor are already a working pair, and
// there is nothing for the row to ask.
//
// Then the two ways of using one, which the rule's own header says are two
// things: a player chooses, an enemy has no choice. One writes a key, the
// other writes a boolean.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../../__tests__/support/compileProject';
import {levelScreen} from '../../../__tests__/support/levelScreen';
import {PositionProperty, type World} from '../../../engine';
import {keyName} from '../../../engine/core/keys';
import {OpacityProperty} from '../../../engine/rules/animation';
import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {fileIdAt, projectFiles} from '../../../runtime/projectFiles';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {
  isATeleportPadEnhancement,
  takenByAnyPadEnhancement,
  usesTeleportPadsEnhancement,
} from '../teleport';

const GROUND = {kind: 'actor' as const, path: 'actors/ground', name: 'Ground'};
const COIN = {kind: 'actor' as const, path: 'actors/coin', name: 'Coin'};

type Source = typeof EMPTY_APP_PROJECT;

const withActors = (...ids: string[]): Source => {
  let source: Source = EMPTY_APP_PROJECT;
  for (const id of ids) {
    source = importStockActor(source, stockActorById(id)!).source;
  }
  return source;
};

const at = (source: Source, path: string) => {
  const id = fileIdAt(source, path);
  return id ? source.files[id].contents : undefined;
};

const project = () => withActors('ground', 'coin');

describe('being a pad', () => {
  it('is one trait and asks nothing', () => {
    // Nothing to point at: a pad's partner is any pad of its colour, so there
    // is no second actor to name and no question to put.
    const after = isATeleportPadEnhancement.apply(project(), GROUND);

    expect(isATeleportPadEnhancement.asks).toBeUndefined();
    expect(at(after, 'actors/ground.actor')).toContain(
      'Teleport#IsATeleportPadTrait',
    );
    expect(at(after, 'rules/teleport.rule')).toBeTruthy();
  });

  it('does nothing the second time', () => {
    const once = isATeleportPadEnhancement.apply(project(), GROUND);
    expect(isATeleportPadEnhancement.applied(once, GROUND)).toBe(true);
    expect(
      at(isATeleportPadEnhancement.apply(once, GROUND), 'actors/ground.actor'),
    ).toBe(at(once, 'actors/ground.actor'));
  });
});

describe('using one', () => {
  const withPad = () => isATeleportPadEnhancement.apply(project(), GROUND);

  it('offers neither row until something is a pad', () => {
    for (const row of [usesTeleportPadsEnhancement, takenByAnyPadEnhancement]) {
      expect(row.offered!(project(), COIN)).toBe(false);
      expect(row.offered!(withPad(), COIN)).toBe(true);
    }
  });

  it('gives a chooser the action key, and no code of its own', () => {
    // Standing on a pad is not using it: a mechanic that fires wherever you
    // happen to stand is one that has taken the level away from you. The key
    // is the game's (`rules/input`), so a top-down game keeps its down arrow.
    const after = usesTeleportPadsEnhancement.apply(withPad(), COIN);
    const actor = at(after, 'actors/coin.actor')!;

    expect(actor).toContain('Teleport#UsesTeleportPadsTrait');
    expect(actor).toContain('Teleport#UsesPadsOnTheActionKeyTrait');
    expect(actor).not.toContain('world_on_Input_PressesEvent');
    expect(actor).not.toContain('TakesAnyPadItTouches');
  });

  it('gives something with no choice the boolean instead', () => {
    const after = takenByAnyPadEnhancement.apply(withPad(), COIN);
    const actor = at(after, 'actors/coin.actor')!;

    expect(actor).toContain('Teleport#UsesTeleportPadsTrait');
    expect(actor).toContain('world_set_Teleport_TakesAnyPadItTouchesProperty');
    // …and no key at all, which is the whole difference between the two rows.
    expect(actor).not.toContain('world_do_Teleport_UseThePadAction');
  });

  it('does nothing the second time, either way', () => {
    for (const row of [usesTeleportPadsEnhancement, takenByAnyPadEnhancement]) {
      const once = row.apply(withPad(), COIN);
      expect(row.applied(once, COIN)).toBe(true);
      expect(at(row.apply(once, COIN), 'actors/coin.actor')).toBe(
        at(once, 'actors/coin.actor'),
      );
    }
  });
});

/** `add actor ⟨path⟩` at a place. */
const place = (path: string, x: number, y: number) => ({
  type: 'world_add_actor',
  fields: {ACTOR: path},
  inputs: {
    DO: {
      block: {
        type: 'world_set_position',
        inputs: {
          ACTOR: {block: {type: 'world_this_actor'}},
          X: {block: {type: 'math_number', fields: {NUM: x}}},
          Y: {block: {type: 'math_number', fields: {NUM: y}}},
        },
      },
    },
  },
});

const roomOf = (
  source: Source,
  placements: Array<[string, number, number]>,
): Source => {
  const world = Object.values(source.files).find(
    file => file.name === 'main.screen',
  )!;
  const rows = placements.map(([path, x, y]) => place(path, x, y));
  const chain = rows.reduceRight((next, row) => ({
    ...row,
    next: {block: next},
  }));
  return {
    ...source,
    files: {
      ...source.files,
      [world.id]: {
        ...world,
        contents: levelScreen({
          blocks: {
            blocks: [
              {
                type: 'world_on_screen_loads',
                x: 20,
                y: 20,
                next: {block: chain},
              },
            ],
          },
        }),
      },
    },
  };
};

const play = (world: World, seconds: number, keys: string[] = []) => {
  for (let frame = 0; frame < Math.round(seconds * 60); frame++) {
    world.setInput(keys.map(keyName));
    world.tick(1 / 60);
  }
};

describe('the teleport rows, played', () => {
  it('carries a traveller from one pad to the other, on the key', async () => {
    // TWO PLACEMENTS OF ONE ACTOR, which is the claim this whole file exists
    // to make: they are the same kind and so the same colour, and a colour is
    // what pairs pads.
    let source = isATeleportPadEnhancement.apply(project(), GROUND);
    source = takenByAnyPadEnhancement.apply(source, COIN);
    const {world} = await compileProject(
      projectFiles(
        roomOf(source, [
          ['actors/ground', 100, 200],
          ['actors/ground', 400, 200],
          ['actors/coin', 100, 200],
        ]),
      ),
    );
    const coin = [...world.actors].find(actor => actor.type === 'actors/coin')!;
    const from = coin.get(PositionProperty).x;
    play(world, 2);

    // Taken by the pad it is standing on, and put at the other one.
    expect(coin.get(PositionProperty).x).not.toBe(from);
  });

  it('carries one that chooses when the action key is pressed, and not before', async () => {
    let source = importStockActor(
      project(),
      stockActorById('teleport-pad')!,
    ).source;
    source = usesTeleportPadsEnhancement.apply(source, COIN);
    const {world} = await compileProject(
      projectFiles(
        roomOf(source, [
          ['actors/teleport-pad', 100, 200],
          ['actors/teleport-pad', 400, 200],
          ['actors/coin', 100, 200],
        ]),
      ),
    );
    const coin = [...world.actors].find(actor => actor.type === 'actors/coin')!;

    // Standing on it, and the down arrow, are neither of them using it.
    play(world, 0.5, ['down arrow']);
    expect(coin.get(PositionProperty).x).toBeCloseTo(100, 0);
    play(world, 0.1);
    play(world, 0.1, ['e']);
    play(world, 1);
    expect(coin.get(PositionProperty).x).toBeCloseTo(400, 0);
  });

  it('offers the action key on the pad it would leave by, there and back', async () => {
    let source = importStockActor(
      project(),
      stockActorById('teleport-pad')!,
    ).source;
    source = usesTeleportPadsEnhancement.apply(source, COIN);
    const {world} = await compileProject(
      projectFiles(
        roomOf(source, [
          ['actors/teleport-pad', 100, 200],
          ['actors/teleport-pad', 400, 200],
          ['actors/coin', 100, 200],
        ]),
      ),
    );
    const coin = [...world.actors].find(actor => actor.type === 'actors/coin')!;
    const pads = [...world.actors].filter(
      actor => actor.type === 'actors/teleport-pad',
    );
    const offered = () =>
      world.actionOffers().map(({by, on}) => [by, on] as const);

    play(world, 0.5);
    expect(offered()).toEqual([[coin, pads[0]]]);
    play(world, 0.1, ['e']);
    play(world, 1);
    // A press is a choice, so the pad it came out of takes it straight back.
    expect(coin.get(PositionProperty).x).toBeCloseTo(400, 0);
    expect(offered()).toEqual([[coin, pads[1]]]);
    play(world, 0.1, ['e']);
    play(world, 1);
    expect(coin.get(PositionProperty).x).toBeCloseTo(100, 0);
  });

  it('works with two stock Teleport Pads, fading the traveler on the way', async () => {
    let source = importStockActor(
      project(),
      stockActorById('teleport-pad')!,
    ).source;
    source = takenByAnyPadEnhancement.apply(source, COIN);
    const {world} = await compileProject(
      projectFiles(
        roomOf(source, [
          ['actors/teleport-pad', 100, 200],
          ['actors/teleport-pad', 400, 200],
          ['actors/coin', 100, 200],
        ]),
      ),
    );
    const coin = [...world.actors].find(actor => actor.type === 'actors/coin')!;
    // The faintest it was drawn, frame by frame through the trip.
    let faintest = 1;
    for (let frame = 0; frame < 120; frame++) {
      play(world, 1 / 60);
      faintest = Math.min(faintest, coin.get(OpacityProperty) as number);
    }

    expect(coin.get(PositionProperty).x).toBeCloseTo(400, 0);
    expect(faintest).toBeLessThan(0.2);
    // …and back, so a traveler does not arrive unseen.
    expect(coin.get(OpacityProperty)).toBeCloseTo(1, 2);
    // As the There and back quest reads it (`quests/catalogue`).
    expect(world.runCounts()).toContainEqual(
      expect.objectContaining({
        what: 'event',
        owner: 'Teleport',
        id: 'sends',
        kinds: ['actors/teleport-pad', 'actors/coin'],
      }),
    );
  });
});
