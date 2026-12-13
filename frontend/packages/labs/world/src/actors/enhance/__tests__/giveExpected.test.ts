// Giving a kind the trait another expects (specs/EXPECTS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {unmetExpectations} from '../../../blockly/expectations';
import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {projectFiles} from '../../../runtime/projectFiles';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {actorAt} from '../actorPatch';
import {abilityGiving, stockActorsWearing, withExpected} from '../giveExpected';

const player = {kind: 'actor' as const, path: 'actors/player', name: 'P'};

const coinAndPlayer = () =>
  importStockActor(
    importStockActor(EMPTY_APP_PROJECT, stockActorById('player')!).source,
    stockActorById('coin')!,
  ).source;

describe('giving a kind what another expects', () => {
  it('is by the ability that gives it, from the starter card first', () => {
    const source = coinAndPlayer();
    expect(abilityGiving(source, player, 'Collection#CollectsTrait')?.id).toBe(
      'collects',
    );
    const given = withExpected(source, player, 'Collection#CollectsTrait');
    expect(actorAt(given, player)?.traits).toContain(
      'Collection#CollectsTrait',
    );
    expect(unmetExpectations(projectFiles(given))).toEqual([]);
  });

  it('is the bare trait and its rule where no ability gives it', () => {
    const source = coinAndPlayer();
    const given = withExpected(source, player, 'Teleport#IsATeleportPadTrait');
    expect(actorAt(given, player)?.traits).toContain(
      'Teleport#IsATeleportPadTrait',
    );
    expect(
      Object.values(given.files).some(file => file.name === 'teleport.rule'),
    ).toBe(true);
  });

  it.each([
    ['Collisions#CanBeStompedTrait', 'can-be-stomped'],
    ['Climbing#CanBeClimbedTrait', 'is-a-ladder'],
    ['Health#DealsDamageTrait', 'deals-damage'],
    ['Switches#IsASwitchTrait', 'is-a-switch'],
    ['Teleport#IsATeleportPadTrait', 'teleport-pad'],
  ])('finds the ability that gives %s', (trait, id) => {
    expect(abilityGiving(coinAndPlayer(), player, trait)?.id).toBe(id);
  });

  it('leaves a kind that wears it already as it was', () => {
    const source = withExpected(
      coinAndPlayer(),
      player,
      'Collection#CollectsTrait',
    );
    expect(withExpected(source, player, 'Collection#CollectsTrait')).toBe(
      source,
    );
  });

  it.each([
    ['Climbing#CanBeClimbedTrait', ['ladder']],
    [
      'Collection#CanBeCollectedTrait',
      ['coin', 'ruby', 'emerald', 'chest', 'key', 'silver-key', 'star'],
    ],
    ['Teleport#IsATeleportPadTrait', ['teleport-pad', 'portal', 'rune-pad']],
    ['Switches#IsASwitchTrait', ['lever', 'plate', 'stone-plate']],
    ['Collisions#CanBeStompedTrait', ['slime', 'beetle']],
  ])('names the stock actors that wear %s as they come', (trait, ids) => {
    expect(stockActorsWearing(trait).map(actor => actor.id)).toEqual(ids);
  });

  it('has a stock actor that wears it meet the hint once imported', () => {
    const waiting = withExpected(
      importStockActor(EMPTY_APP_PROJECT, stockActorById('player')!).source,
      player,
      'Climbing#ClimbsTrait',
    );
    expect(
      unmetExpectations(projectFiles(waiting)).map(one => one.expectsName),
    ).toContain('Can Be Climbed');
    const [ladder] = stockActorsWearing('Climbing#CanBeClimbedTrait');
    expect(
      unmetExpectations(
        projectFiles(importStockActor(waiting, ladder).source),
      ).map(one => one.expectsName),
    ).not.toContain('Can Be Climbed');
  });

  it('gives a collector a bag, and does not make it a thing to collect', () => {
    // A stock Key can be carried from the start; nothing gave its
    // collector a bag (the user's report, 2026-12-12).
    const collecting = importStockActor(
      withExpected(
        importStockActor(EMPTY_APP_PROJECT, stockActorById('player')!).source,
        player,
        'Collection#CollectsTrait',
      ),
      stockActorById('key')!,
    ).source;
    expect(
      unmetExpectations(projectFiles(collecting)).map(one => one.phrase),
    ).toEqual(['can carry this item']);
    const given = withExpected(collecting, player, 'Inventory#CarriesTrait');
    const traits = actorAt(given, player)?.traits ?? [];
    expect(traits).toContain('Inventory#CarriesTrait');
    expect(traits).not.toContain('Collection#CanBeCollectedTrait');
    expect(traits).not.toContain('Inventory#CanBeCarriedTrait');
    expect(unmetExpectations(projectFiles(given))).toEqual([]);
  });
});
