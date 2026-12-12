import {describe, expect, it} from 'vitest';

import {enhancementById} from '../../actors/enhance/enhancements';
import {importStockActor} from '../../actors/importStockActor';
import {stockActorById} from '../../actors/stock';
import {EMPTY_APP_PROJECT} from '../../fixtures/scenarios';
import {demoUrl} from '../../rules/demos';
import {fileIdAt} from '../../runtime/projectFiles';
import {STARTER_VERBS} from '../../starterMode';
import {
  starterVerbsFor,
  withoutStarterVerb,
  withStarterVerb,
  withStarterVerbSet,
  withStarterVerbTold,
} from '../starterVerbs';

const withActors = () => {
  const one = importStockActor(EMPTY_APP_PROJECT, stockActorById('player')!);
  return importStockActor(one.source, stockActorById('coin')!).source;
};
const COIN = {kind: 'actor' as const, path: 'actors/coin', name: 'Coin'};
const PLAYER = {kind: 'actor' as const, path: 'actors/player', name: 'Player'};
const GAME = {kind: 'game' as const, path: 'screens/main', name: 'The game'};

describe('a starter level’s verbs', () => {
  it('names enhancements that exist, and a demo each', () => {
    for (const {id, demo} of STARTER_VERBS) {
      expect(enhancementById(id), id).toBeDefined();
      expect(demoUrl(demo), id).toBeTruthy();
    }
  });

  it('lists an actor its own and the game the game’s', () => {
    const subjects = (target: typeof COIN | typeof GAME) =>
      new Set(
        starterVerbsFor(withActors(), target).map(
          verb => enhancementById(verb.id)?.subject,
        ),
      );
    expect([...subjects(COIN)]).toEqual(['actor']);
    expect([...subjects(GAME)]).toEqual(['game']);
  });

  it('offers the game an ending only where something can bring it', () => {
    const ids = (source: ReturnType<typeof withActors>) =>
      starterVerbsFor(source, GAME).map(verb => verb.id);
    // A Coin can be collected. Nobody has health to run out of. Gravity is a
    // rule the game can always have.
    expect(ids(withActors())).toEqual([
      'game-gravity',
      'hud-score',
      'won-when-collected',
    ]);
    const hurtable = withStarterVerb(withActors(), PLAYER, 'health');
    expect(ids(hurtable)).toContain('lost-when-out');
    // …and somebody whose health the HUD can show.
    expect(ids(hurtable)).toContain('hud-health');
  });

  it('tells a held one somebody else, and offers only the game’s actors', () => {
    const source = importStockActor(
      withActors(),
      stockActorById('ground')!,
    ).source;
    const chases = withStarterVerb(source, COIN, 'chases', 'actors/player');
    const held = starterVerbsFor(chases, COIN).find(
      verb => verb.id === 'chases',
    )!;
    expect(held.answer).toBe('actors/player');
    // The Label and the Viewport are the screen's, and nobody chases them.
    expect(held.choices!.map(one => one.name)).not.toContain('Label');

    const retold = withStarterVerbTold(chases, COIN, 'chases', 'actors/ground');
    expect(
      starterVerbsFor(retold, COIN).find(verb => verb.id === 'chases'),
    ).toMatchObject({has: true, answer: 'actors/ground'});
  });

  it('makes an actor something a collector takes', () => {
    const given = withStarterVerb(withActors(), PLAYER, 'can-be-collected');
    expect(
      given.files[fileIdAt(given, 'actors/player.actor')!].contents,
    ).toContain('Collection#CanBeCollectedTrait');
    const taken = withoutStarterVerb(given, PLAYER, 'can-be-collected');
    expect(
      taken.files[fileIdAt(taken, 'actors/player.actor')!].contents,
    ).not.toContain('Collection#CanBeCollectedTrait');
  });

  it('says whom an asking one was told, once it is held', () => {
    const chases = withStarterVerb(
      withActors(),
      COIN,
      'chases',
      'actors/player',
    );
    expect(
      starterVerbsFor(chases, COIN).find(verb => verb.id === 'chases')
        ?.sentence,
    ).toBe('Chases Platformer Player');
    const won = withStarterVerb(
      withActors(),
      GAME,
      'won-when-collected',
      'actors/coin',
    );
    expect(
      starterVerbsFor(won, GAME).find(verb => verb.id === 'won-when-collected'),
    ).toMatchObject({
      has: true,
      sentence: 'Is won when every Coin is collected',
    });
    expect(
      starterVerbsFor(
        withoutStarterVerb(won, GAME, 'won-when-collected'),
        GAME,
      ).find(verb => verb.id === 'won-when-collected')?.has,
    ).toBe(false);
  });

  it('lists what an actor can be given, none of it held yet', () => {
    const verbs = starterVerbsFor(withActors(), COIN);
    expect(verbs.find(verb => verb.id === 'falls')).toMatchObject({
      sentence: 'Falls',
      has: false,
    });
    // One that must be told whom offers who there is to tell it.
    expect(
      verbs.find(verb => verb.id === 'chases')?.choices?.map(one => one.name),
    ).toContain('Platformer Player');
  });

  it('gives one, in the file the full editor would have written', () => {
    const source = withActors();
    const given = withStarterVerb(source, COIN, 'falls');
    const coin = given.files[fileIdAt(given, 'actors/coin.actor')!].contents;
    expect(coin).toContain('Gravity#');
    expect(
      starterVerbsFor(given, COIN).find(verb => verb.id === 'falls')?.has,
    ).toBe(true);
  });

  it('sets how fast a chaser goes, and keeps it when told somebody else', () => {
    const SPEED = 'world_set_Steering_ChaseSpeedProperty';
    const speed = (source: ReturnType<typeof withActors>) =>
      starterVerbsFor(source, COIN).find(verb => verb.id === 'chases')?.set?.[
        SPEED
      ];
    const chases = withStarterVerb(
      withActors(),
      COIN,
      'chases',
      'actors/player',
    );
    // The rule's own speed, until the card says.
    expect(speed(chases)).toBe(1.5);

    const slow = withStarterVerbSet(chases, COIN, SPEED, 0.5);
    expect(speed(slow)).toBe(0.5);
    expect(
      speed(withStarterVerbTold(slow, COIN, 'chases', 'actors/player')),
    ).toBe(0.5);

    // Taken away, the speed goes with it.
    const taken = withoutStarterVerb(slow, COIN, 'chases');
    const file = taken.files[fileIdAt(taken, 'actors/coin.actor')!];
    expect(file.contents).not.toContain(SPEED);
  });

  it('takes one back, and says an asking one is held whoever it was told', () => {
    const source = withActors();
    const chases = withStarterVerb(source, COIN, 'chases', 'actors/player');
    expect(
      starterVerbsFor(chases, COIN).find(verb => verb.id === 'chases')?.has,
    ).toBe(true);
    const taken = withoutStarterVerb(chases, COIN, 'chases');
    expect(
      starterVerbsFor(taken, COIN).find(verb => verb.id === 'chases')?.has,
    ).toBe(false);
  });

  it('sets how much health one starts with, full', () => {
    const hurtable = withStarterVerb(withActors(), PLAYER, 'health');
    const most = 'world_set_Health_MostHealthProperty';
    const health = starterVerbsFor(hurtable, PLAYER).find(
      verb => verb.id === 'health',
    )!;
    expect(health.settings?.map(setting => setting.label)).toEqual(['Amount']);
    expect(health.set).toEqual({[most]: 3});
    const five = withStarterVerbSet(hurtable, PLAYER, most, 5);
    const values = (source: typeof five) =>
      Object.fromEntries(
        (
          JSON.parse(
            source.files[fileIdAt(source, 'actors/player.actor')!].contents,
          ).values ?? []
        ).map((one: {setter: string; value: unknown}) => [
          one.setter,
          one.value,
        ]),
      );
    expect(values(five)).toMatchObject({
      [most]: 5,
      world_set_Health_HealthProperty: 5,
    });
    const taken = withoutStarterVerb(five, PLAYER, 'health');
    expect(values(taken)).not.toHaveProperty(most);
    expect(values(taken)).not.toHaveProperty('world_set_Health_HealthProperty');
  });
});
