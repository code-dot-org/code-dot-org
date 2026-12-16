// One-shots played on the screen: on for their seconds, then off and
// followed, and carried across a scene change (specs/SCENE_TRANSITIONS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {irisCloseEffect, irisOpenEffect} from '../../effect/stock/transitions';
import {WorldBuilder} from '../builders/WorldBuilder';

const CLOSE = 'stock/effects/irisClose';
const OPEN = 'stock/effects/irisOpen';

const world = () => {
  const made = new WorldBuilder({id: 'w', name: 'W'}).instantiate();
  made.defineScene('scenes/one', {actors: []}, 'One', true);
  made.defineScene('scenes/two', {actors: []}, 'Two', true);
  made.startScene('scenes/one');
  return made;
};

const on = (made: ReturnType<typeof world>) =>
  made.screenEffects().map(effect => effect.path);

describe('a one-shot on the screen', () => {
  it('is on the screen for its seconds, then off, then followed', () => {
    const made = world();
    let followed = 0;
    made.playScreenEffect(CLOSE, irisCloseEffect, undefined, () => followed++);

    made.tick(0.5);
    expect(on(made)).toEqual([CLOSE]);
    expect(followed).toBe(0);

    made.tick(0.6);
    expect(on(made)).toEqual([]);
    expect(followed).toBe(1);
  });

  it('hands over to the next in the same step, so nothing shows between', () => {
    const made = world();
    made.playScreenEffect(CLOSE, irisCloseEffect, undefined, () => {
      made.startScene('scenes/two');
      made.playScreenEffect(OPEN, irisOpenEffect);
    });

    made.tick(1.1);

    expect(made.worldSceneIs('Two')).toBe(true);
    expect(on(made)).toEqual([OPEN]);
  });

  it('ignores the same one played again before it is over', () => {
    const made = world();
    const followed: string[] = [];
    made.playScreenEffect(CLOSE, irisCloseEffect, undefined, () =>
      followed.push('first'),
    );
    made.tick(0.5);
    made.playScreenEffect(CLOSE, irisCloseEffect, undefined, () =>
      followed.push('second'),
    );

    made.tick(0.6);
    expect(followed).toEqual(['first']);
    expect(on(made)).toEqual([]);
  });

  it('goes on across a scene change', () => {
    const made = world();
    made.playScreenEffect(OPEN, irisOpenEffect);

    made.tick(0.5);
    made.startScene('scenes/two');
    expect(on(made)).toEqual([OPEN]);

    made.tick(0.6);
    expect(on(made)).toEqual([]);
  });

  it('plays again from the beginning once the first is over', () => {
    const made = world();
    made.playScreenEffect(OPEN, irisOpenEffect);
    made.tick(1.1);
    expect(on(made)).toEqual([]);

    made.playScreenEffect(OPEN, irisOpenEffect);

    expect(on(made)).toEqual([OPEN]);
    made.tick(0.5);
    expect(on(made)).toEqual([OPEN]);
  });
});
