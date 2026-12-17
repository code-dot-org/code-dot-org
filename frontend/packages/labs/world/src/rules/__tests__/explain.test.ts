import {beforeAll, describe, expect, it} from 'vitest';

import {ENHANCEMENTS} from '../../actors/enhance/enhancements';
import {importStockActor} from '../../actors/importStockActor';
import {stockActorById} from '../../actors/stock';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {MAIN_SCREEN_PATH} from '../../mainWorld';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';
import {STARTER_VERBS} from '../../starterMode';
import {explainAbility, explainBlock} from '../explain';
import {loadStock} from '../stock/contents';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const PAD = {
  kind: 'actor' as const,
  path: 'actors/teleport-pad',
  name: 'Teleport Pad',
};

const game = () => {
  let source = importStockActor(
    COLLECTOR_SOURCE as never,
    stockActorById('teleport-pad')!,
  ).source;
  source = withStarterVerb(source, HERO, 'collects');
  return withStarterVerb(source, HERO, 'uses-teleport-pads');
};

beforeAll(() => loadStock(['teleport', 'collect', 'inventory', 'input']));

describe('how an ability works', () => {
  it('opens every game ability on a rule, shared or not', () => {
    const target = {
      kind: 'game' as const,
      path: MAIN_SCREEN_PATH,
      name: 'The game',
    };
    const ids = STARTER_VERBS.map(verb => verb.id).filter(id =>
      ENHANCEMENTS.some(one => one.id === id && one.subject === 'game'),
    );
    expect(ids.length).toBeGreaterThan(3);
    const GEM = {kind: 'actor' as const, path: 'actors/gem', name: 'Gem'};
    const ready = () =>
      withStarterVerb(
        withStarterVerb(game(), HERO, 'health'),
        GEM,
        'can-be-collected',
      );
    const unexplained = ids.filter(id => {
      const one = ENHANCEMENTS.find(enhancement => enhancement.id === id)!;
      const answer = one.asks?.options(ready(), target)[0]?.value;
      const source = withStarterVerb(ready(), target, id, answer);
      return !explainAbility(source, target, id)?.rulePath;
    });
    expect(unexplained).toEqual([]);
    expect(
      explainAbility(
        withStarterVerb(game(), target, 'game-gravity'),
        target,
        'game-gravity',
      )?.rulePath,
    ).toBe('rules/gravity');
  });

  it('opens a pad on its trait', () => {
    expect(explainAbility(game(), PAD, 'teleport-pad')).toEqual({
      rulePath: 'rules/teleport',
      script: {kind: 'trait', id: 'Is a Teleport Pad'},
    });
  });

  it('opens the Hero on the trait that uses pads', () => {
    expect(explainAbility(game(), HERO, 'uses-teleport-pads')?.script).toEqual({
      kind: 'trait',
      id: 'Uses Teleport Pads',
    });
  });
});

describe('how a block works', () => {
  it('opens an event on its own page', () => {
    const at = explainBlock(game(), 'world_on_Teleport_SendsEvent');
    expect(at?.rulePath).toBe('rules/teleport');
    expect(at?.script).toMatchObject({
      kind: 'member',
      trait: 'Is a Teleport Pad',
    });
  });

  it('opens a property on its trait', () => {
    expect(
      explainBlock(game(), 'world_get_Teleport_TravelingProperty')?.script,
    ).toEqual({kind: 'trait', id: 'Uses Teleport Pads'});
  });

  it('has nothing for a block the language gives', () => {
    expect(explainBlock(game(), 'controls_if')).toBeUndefined();
  });
});
