import {describe, expect, it} from 'vitest';

import {ActorBuilder} from '../../builders/ActorBuilder';
import {WorldBuilder} from '../../builders/WorldBuilder';

const build = () => {
  const builder = new WorldBuilder({id: 'w', name: 'W'});
  const heroKind = new ActorBuilder({id: 'hero', name: 'Hero'});
  const take = heroKind.defineAction('take', () => {});
  const hero = builder.addActor(heroKind);
  const coin = builder.addActor(new ActorBuilder({id: 'coin', name: 'Coin'}));
  return {world: builder.getWorld(), hero, coin, take};
};

describe('what a world counts as having run', () => {
  it('counts an action by the kinds it ran on', () => {
    const {world, hero, coin, take} = build();
    hero.act(take, coin);
    hero.act(take, [coin]);
    hero.act(take, 3);
    expect(world.runCounts()).toEqual([
      {
        what: 'block',
        owner: 'hero',
        id: 'take',
        kinds: [hero.type, coin.type],
        count: 2,
      },
      {what: 'block', owner: 'hero', id: 'take', kinds: [hero.type], count: 1},
    ]);
  });

  it('counts an event when it is delivered', () => {
    const {world, coin} = build();
    const before = world.runCountsVersion;
    world.emit({id: 'shines', ownerId: 'coin'}, coin);
    expect(world.runCounts().some(run => run.id === 'shines')).toBe(false);
    world.tick(0.016);
    expect(world.runCounts()).toContainEqual({
      what: 'event',
      owner: 'coin',
      id: 'shines',
      kinds: [coin.type],
      count: 1,
    });
    expect(world.runCountsVersion).toBeGreaterThan(before);
  });

  it('counts a removal made while the world ticks, and no other', () => {
    const {world, hero, coin} = build();
    const event = {id: 'shines', ownerId: 'coin'};
    coin.on(event, () => world.removeActor(coin));
    world.removeActor(hero);
    world.emit(event, coin);
    world.tick(0.016);
    expect(world.runCounts().filter(run => run.id === 'remove actor')).toEqual([
      {
        what: 'block',
        owner: 'world',
        id: 'remove actor',
        kinds: [coin.type],
        count: 1,
      },
    ]);
  });
});
