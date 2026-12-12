// A turn-based game's rows (specs/ENEMIES_PLAN.md, step 4).

import {describe, expect, it} from 'vitest';

import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {fileIdAt} from '../../../runtime/projectFiles';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {
  canBePushedEnhancement,
  gridBeatEnhancement,
  gridControlsEnhancement,
  stepsTowardEnhancement,
} from '../gridMoves';
import {withoutEnhancement} from '../unenhance';

const COIN = {kind: 'actor' as const, path: 'actors/coin', name: 'Coin'};
const project = () => {
  const one = importStockActor(EMPTY_APP_PROJECT, stockActorById('coin')!);
  return importStockActor(one.source, stockActorById('player')!).source;
};
const coin = (source: ReturnType<typeof project>) =>
  source.files[fileIdAt(source, 'actors/coin.actor')!].contents;

describe('a turn-based game’s rows', () => {
  it('gives a mover four keys, its square, and a turn for each step', () => {
    const moved = gridControlsEnhancement.apply(project(), COIN);
    const actor = coin(moved);

    expect(actor).toContain('Grid#StepsOnTheGridTrait');
    expect(actor).toContain('Grid#FillsATileTrait');
    for (const way of ['Up', 'Down', 'Left', 'Right']) {
      expect(actor).toContain(`world_do_Grid_Step${way}Action`);
    }
    expect(actor).toContain('world_do_Turns_EndTheTurnAction');
    expect(fileIdAt(moved, 'rules/turns.rule')).toBeTruthy();
    expect(gridControlsEnhancement.applied(moved, COIN)).toBe(true);
    // Twice says nothing more.
    expect(coin(gridControlsEnhancement.apply(moved, COIN))).toBe(actor);
  });

  it('takes a mover’s keys and square away with it', () => {
    const before = coin(project());
    const moved = gridControlsEnhancement.apply(project(), COIN);
    const after = coin(withoutEnhancement(moved, COIN, 'grid-controls'));

    expect(JSON.parse(after).traits).toEqual(JSON.parse(before).traits);
    expect(after).not.toContain('world_do_Grid_Step');
  });

  it('names an enemy’s one trait, which fills its square itself', () => {
    const hunter = stepsTowardEnhancement.apply(
      project(),
      COIN,
      'actors/player',
    );
    expect(coin(hunter)).toContain('Turn Moves#StepsTowardTrait');
    expect(coin(hunter)).toContain('world_set_TurnMoves_StepsTowardProperty');
    expect(coin(hunter)).not.toContain('Grid#FillsATileTrait');
    expect(fileIdAt(hunter, 'rules/turnMoves.rule')).toBeTruthy();
    expect(fileIdAt(hunter, 'rules/grid.rule')).toBeTruthy();

    const guard = gridBeatEnhancement.apply(project(), COIN);
    expect(coin(guard)).toContain('Turn Moves#WalksABeatOnTheGridTrait');

    const crate = canBePushedEnhancement.apply(project(), COIN);
    expect(coin(crate)).toContain('Grid#CanBePushedTrait');
  });
});
