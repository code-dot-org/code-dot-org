// A one-shot effect: added, played its length, taken off, and followed.

import {describe, expect, it} from 'vitest';

import {flashEffect, tintEffect} from '../../../effect/stock';
import {ActorBuilder} from '../../builders/ActorBuilder';
import {WorldBuilder} from '../../builders/WorldBuilder';
import {mine} from '../learner';

const build = () => {
  const builder = new WorldBuilder({id: 'w', name: 'W'});
  const hero = builder.addActor(new ActorBuilder({id: 'hero', name: 'Hero'}));
  return {world: builder.getWorld(), hero};
};
const play = (world: {tick: (delta: number) => void}, seconds: number) => {
  for (let at = 0; at < Math.round(seconds * 60); at++) {
    world.tick(1 / 60);
  }
};

describe('playing a one-shot', () => {
  it('takes it off when its length is up, and then runs what follows', () => {
    const {world, hero} = build();
    let followed = 0;
    world.playEffect(hero, 'effects/flash', flashEffect, undefined, () => {
      followed++;
    });
    expect(hero.effects().map(one => one.path)).toEqual(['effects/flash']);
    play(world, 0.2);
    expect(followed).toBe(0);
    play(world, 0.2);
    expect(followed).toBe(1);
    expect(hero.effects()).toEqual([]);
  });

  it('plays as long as the setting it names says', () => {
    const {world, hero} = build();
    world.playEffect(hero, 'effects/flash', flashEffect, {seconds: 1});
    play(world, 0.5);
    expect(hero.effects()).toHaveLength(1);
    play(world, 0.6);
    expect(hero.effects()).toEqual([]);
  });

  it('starts over when played again, and stays until the later one ends', () => {
    const {world, hero} = build();
    const followed: string[] = [];
    world.playEffect(hero, 'effects/flash', flashEffect, undefined, () =>
      followed.push('first'),
    );
    play(world, 0.2);
    world.playEffect(hero, 'effects/flash', flashEffect, undefined, () =>
      followed.push('second'),
    );
    expect(hero.effects()[0].plays).toBe(2);
    play(world, 0.15);
    expect(followed).toEqual(['first']);
    expect(hero.effects()).toHaveLength(1);
    play(world, 0.2);
    expect(followed).toEqual(['first', 'second']);
    expect(hero.effects()).toEqual([]);
  });

  it('leaves on an effect that says no length, and follows at once', () => {
    const {world, hero} = build();
    let followed = 0;
    world.playEffect(hero, 'effects/tint', tintEffect, undefined, () => {
      followed++;
    });
    expect(followed).toBe(1);
    play(world, 1);
    expect(hero.effects()).toHaveLength(1);
  });

  it('is counted as run where the learner’s code played it', () => {
    const {world, hero} = build();
    world.playEffect(hero, 'effects/flash', flashEffect);
    mine();
    world.playEffect(hero, 'effects/flash', flashEffect);
    expect(world.runCounts()).toEqual([
      {
        what: 'block',
        owner: 'world',
        id: 'play effect',
        kinds: ['hero'],
        count: 1,
      },
    ]);
  });
});
