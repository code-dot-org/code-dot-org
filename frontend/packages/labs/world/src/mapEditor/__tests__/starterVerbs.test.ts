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
} from '../starterVerbs';

const withActors = () => {
  const one = importStockActor(EMPTY_APP_PROJECT, stockActorById('player')!);
  return importStockActor(one.source, stockActorById('coin')!).source;
};
const COIN = {kind: 'actor' as const, path: 'actors/coin', name: 'Coin'};

describe('a starter level’s verbs', () => {
  it('names enhancements that exist, each an actor’s, and a demo each', () => {
    for (const {id, demo} of STARTER_VERBS) {
      expect(enhancementById(id)?.subject, id).toBe('actor');
      expect(demoUrl(demo), id).toBeTruthy();
    }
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
});
