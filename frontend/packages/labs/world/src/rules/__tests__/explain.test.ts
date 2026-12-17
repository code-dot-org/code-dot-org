import {beforeAll, describe, expect, it} from 'vitest';

import {importStockActor} from '../../actors/importStockActor';
import {stockActorById} from '../../actors/stock';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';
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
