// What every stock rule and enhancement is for (specs/PURPOSE_PLAN.md,
// step 1).

import {describe, expect, it} from 'vitest';

import {APP_ACTORS} from '../../appBuilder';
import {STOCK_RULES} from '../../rules/stock';
import type {OfferedTo} from '../actorPurpose';
import {ENHANCEMENTS} from '../enhance/enhancements';
import {STOCK_ACTORS} from '../stock';

const PURPOSES = new Set(['game', 'interface', 'both']);

describe('what the shelves hold is for', () => {
  it('says so for every stock rule', () => {
    for (const rule of STOCK_RULES) {
      expect(PURPOSES.has(rule.for), rule.name).toBe(true);
    }
    const of = (purpose: OfferedTo) =>
      STOCK_RULES.filter(rule => rule.for === purpose).map(rule => rule.name);
    expect(of('interface')).toEqual(['Tab Navigation']);
    expect(of('both')).toEqual([
      'Health',
      'Time',
      'Conversation',
      'Speech',
      'Scoring',
      'Input',
      'Mouse',
      'Gestures',
      'History',
    ]);
  });

  it('says so for every enhancement, each one a choice made', () => {
    // The whole list, so an enhancement added later has to be placed here
    // and is not a game's by default without anybody deciding it.
    expect(
      Object.fromEntries(ENHANCEMENTS.map(one => [one.id, one.for])),
    ).toEqual({
      'platformer-controls': 'game',
      'top-down-controls': 'game',
      drives: 'game',
      'climbs-with-arrows': 'game',
      'is-a-ladder': 'game',
      jetpack: 'game',
      shoots: 'game',
      'wraps-across': 'game',
      'wraps-down': 'game',
      'stays-inside': 'game',
      'stays-across': 'game',
      'stays-down': 'game',
      falls: 'game',
      'holds-things-up': 'game',
      'can-stack': 'game',
      carries: 'game',
      rides: 'game',
      slippery: 'game',
      conveys: 'game',
      slows: 'game',
      'walks-on-surfaces': 'game',
      health: 'game',
      collects: 'game',
      'carries-things': 'game',
      'can-be-carried': 'game',
      'goes-in-the-bag': 'game',
      'can-be-touched': 'game',
      'can-be-collected': 'game',
      'says-things': 'both',
      typesOutText: 'interface',
      patrols: 'game',
      'walks-a-loop': 'game',
      'deals-damage': 'game',
      chases: 'game',
      prowls: 'game',
      flaps: 'game',
      'shoots-at': 'game',
      expires: 'game',
      'teleport-pad': 'game',
      'uses-teleport-pads': 'game',
      'taken-by-any-pad': 'game',
      'is-a-switch': 'game',
      'is-a-lever': 'game',
      flees: 'game',
      'turns-at-walls': 'game',
      'turns-at-ledges': 'game',
      hops: 'game',
      'can-be-stomped': 'game',
      stomps: 'game',
      wanders: 'game',
      'goes-home': 'game',
      'grid-controls': 'game',
      'is-solid': 'game',
      'goes-to-next-scene': 'game',
      'can-be-pushed': 'game',
      'grid-slides': 'game',
      'lets-through': 'game',
      'goal-square': 'game',
      'grid-strikes': 'game',
      'steps-toward': 'game',
      'steps-away': 'game',
      'grid-wanders': 'game',
      'grid-beat': 'game',
      'knocked-back': 'game',
      'leaves-behind': 'game',
      'is-a-switched-wall': 'game',
      'works-levers': 'game',
      cameraFollow: 'game',
      scoreboard: 'both',
      'lost-when-out': 'game',
      'won-when-collected': 'game',
      'game-gravity': 'game',
      'hides-button-prompts': 'game',
      'hud-score': 'game',
      'hud-health': 'game',
      'hud-bag': 'game',
      'camera-follows': 'game',
      'camera-eases': 'game',
      'camera-deadzone': 'game',
      'camera-confined': 'game',
    });
  });

  it('agrees with each stock actor about the rules it needs', () => {
    // A game actor needing an interface's rule is a mistake in one of the
    // two flags, and so is an interface actor an app is offered needing a
    // game's: an app has no game rules to bring. An interface actor that is
    // only ever where a game is — the Viewport, the game's window on a
    // Screen — may need what steers the game's camera (`appBuilder`).
    const mismatched = STOCK_ACTORS.flatMap(actor =>
      actor.requires
        .map(name => STOCK_RULES.find(rule => rule.name === name))
        .filter(
          rule =>
            rule &&
            rule.for !== 'both' &&
            rule.for !== actor.for &&
            (actor.for === 'game' || APP_ACTORS.has(actor.id)),
        )
        .map(
          rule =>
            `${actor.id} (${actor.for}) needs ${rule!.name} (${rule!.for})`,
        ),
    );
    expect(mismatched).toEqual([]);
  });
});
