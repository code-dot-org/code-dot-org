// A kind waiting on another to wear a trait (specs/EXPECTS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {canBeCollectedEnhancement} from '../../actors/enhance/canBeCollected';
import {collectsEnhancement} from '../../actors/enhance/collects';
import {importStockActor} from '../../actors/importStockActor';
import {STOCK_ACTORS, stockActorById} from '../../actors/stock';
import {EMPTY_APP_PROJECT} from '../../fixtures/scenarios';
import {projectFiles} from '../../runtime/projectFiles';
import {unmetExpectations} from '../expectations';
import {projectRuleMetas} from '../projectModules';

const player = {kind: 'actor' as const, path: 'actors/player', name: 'P'};
const coin = {kind: 'actor' as const, path: 'actors/coin', name: 'C'};

const withBoth = () => {
  const source = importStockActor(
    EMPTY_APP_PROJECT,
    stockActorById('player')!,
  ).source;
  return importStockActor(source, stockActorById('coin')!).source;
};

describe('what a kind is waiting for', () => {
  it('is a trait no other kind wears that one it wears expects', () => {
    const source = canBeCollectedEnhancement.apply(withBoth(), coin);
    expect(unmetExpectations(projectFiles(source))).toContainEqual(
      expect.objectContaining({
        kind: 'actors/coin',
        traitName: 'Can Be Collected',
        expects: 'Collection#CollectsTrait',
        expectsName: 'Collects',
      }),
    );
  });

  it('is nothing once another kind wears it, both ways round', () => {
    let source = canBeCollectedEnhancement.apply(withBoth(), coin);
    source = collectsEnhancement.apply(source, player);
    expect(unmetExpectations(projectFiles(source))).toEqual([]);
  });

  it('is not met by the kind itself', () => {
    let source = canBeCollectedEnhancement.apply(withBoth(), coin);
    source = collectsEnhancement.apply(source, coin);
    expect(
      unmetExpectations(projectFiles(source)).map(one => one.kind),
    ).toEqual(['actors/coin', 'actors/coin']);
  });

  it('is said of a stock coin with nothing to collect it', () => {
    expect(unmetExpectations(projectFiles(withBoth()))).toEqual([
      expect.objectContaining({kind: 'actors/coin', expectsName: 'Collects'}),
    ]);
  });

  it('is nothing in a project whose rules expect nothing', () => {
    expect(unmetExpectations(projectFiles(EMPTY_APP_PROJECT))).toEqual([]);
  });

  it('is asked in the rule’s own words, and by Who or What', () => {
    const said = (source: Parameters<typeof projectFiles>[0]) =>
      unmetExpectations(projectFiles(source)).map(
        one => `${one.asks} ${one.phrase}?`,
      );
    const one = importStockActor(EMPTY_APP_PROJECT, stockActorById('coin')!);
    expect(said(one.source)).toEqual(['Who can collect this item?']);
    const ladder = importStockActor(
      EMPTY_APP_PROJECT,
      stockActorById('ladder')!,
    );
    expect(said(ladder.source)).toEqual(['Who can climb this?']);
  });

  it('has a phrase for every hint a stock trait gives', () => {
    for (const rule of projectRuleMetas(
      projectFiles(
        STOCK_ACTORS.reduce(
          (source, actor) => importStockActor(source, actor).source,
          EMPTY_APP_PROJECT,
        ),
      ),
    )) {
      for (const trait of rule.traits) {
        for (const expects of trait.expects ?? []) {
          expect(
            trait.expectsAsked?.[expects]?.phrase,
            `${trait.name} expects ${expects}`,
          ).toMatch(/^can /);
        }
      }
    }
  });
});
