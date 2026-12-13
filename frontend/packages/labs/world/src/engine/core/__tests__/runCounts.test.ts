import {describe, expect, it} from 'vitest';

import {ActorBuilder} from '../../builders/ActorBuilder';
import {WorldBuilder} from '../../builders/WorldBuilder';
import {mine} from '../learner';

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
    mine();
    hero.act(take, coin);
    mine();
    hero.act(take, [coin]);
    mine();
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

  it('does not count a block that is not the learner’s own', () => {
    const {world, hero, coin, take} = build();
    hero.act(take, coin);
    world.removeActor(coin);
    expect(world.runCounts()).toEqual([]);
  });

  it('counts the one call a learner’s block makes, not what that call does', () => {
    const builder = new WorldBuilder({id: 'w', name: 'W'});
    const kind = new ActorBuilder({id: 'hero', name: 'Hero'});
    const inner = kind.defineAction('inner', () => {});
    const outer = kind.defineAction('outer', actor => actor.act(inner));
    const hero = builder.addActor(kind);
    mine();
    hero.act(outer);
    expect(
      builder
        .getWorld()
        .runCounts()
        .map(run => run.id),
    ).toEqual(['outer']);
  });

  it('counts a removal the learner’s code makes, and no other', () => {
    const {world, hero, coin} = build();
    world.removeActor(hero);
    mine();
    world.removeActor(coin);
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
