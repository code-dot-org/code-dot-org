// Enemy behaviors as rows (specs/ENEMIES_PLAN.md).

import {describe, expect, it} from 'vitest';

import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {fileIdAt} from '../../../runtime/projectFiles';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {
  canBeStompedEnhancement,
  hopsEnhancement,
  leavesBehindEnhancement,
  stompsEnhancement,
  turnsAtLedgesEnhancement,
} from '../enemies';

const COIN = {kind: 'actor' as const, path: 'actors/coin', name: 'Coin'};
const project = () =>
  importStockActor(EMPTY_APP_PROJECT, stockActorById('coin')!).source;
const coin = (source: ReturnType<typeof project>) =>
  source.files[fileIdAt(source, 'actors/coin.actor')!].contents;

describe('an enemy’s rows', () => {
  it('are one trait each, with the rule it comes from', () => {
    const ledges = turnsAtLedgesEnhancement.apply(project(), COIN);
    expect(coin(ledges)).toContain('Turning#TurnsAtLedgesTrait');
    expect(fileIdAt(ledges, 'rules/turning.rule')).toBeTruthy();
    expect(fileIdAt(ledges, 'rules/gravity.rule')).toBeTruthy();

    const hops = hopsEnhancement.apply(project(), COIN);
    expect(coin(hops)).toContain('Jumping#HopsTrait');
    expect(hopsEnhancement.applied(hops, COIN)).toBe(true);
  });

  it('makes stomping a pair, and writes no code for either', () => {
    // What a stomp means is the game's: no health, and no line removing it.
    const stomped = canBeStompedEnhancement.apply(project(), COIN);
    const actor = coin(stomped);
    expect(actor).toContain('Collisions#CanBeStompedTrait');
    expect(actor).not.toContain('Health');
    expect(actor).not.toContain('world_remove_actor');

    const stomper = stompsEnhancement.apply(project(), COIN);
    expect(coin(stomper)).toContain('Collisions#StompsTrait');
  });

  it('leaves what it is told behind, and is told again in place', () => {
    const withPlayer = importStockActor(
      project(),
      stockActorById('player')!,
    ).source;
    const once = leavesBehindEnhancement.apply(withPlayer, COIN, 'actors/coin');
    expect(coin(once)).toContain('world_on_Health_RunsOutOfHealthEvent');
    expect(coin(once)).toContain('Health#HasHealthTrait');
    expect(leavesBehindEnhancement.applied(once, COIN, 'actors/coin')).toBe(
      true,
    );

    const again = leavesBehindEnhancement.apply(once, COIN, 'actors/player');
    expect(leavesBehindEnhancement.applied(again, COIN, 'actors/player')).toBe(
      true,
    );
    // One handler still, pointed somewhere else.
    expect(
      coin(again).split('world_on_Health_RunsOutOfHealthEvent').length - 1,
    ).toBe(1);
  });
});
