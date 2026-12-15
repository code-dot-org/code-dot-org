// `show ⟨Key⟩ over ⟨Door⟩`: a kind's picture on the render state of the actor
// it is over, fading in, held, and gone.

import {describe, expect, it} from 'vitest';

import {ActorBuilder} from '../builders/ActorBuilder';
import {WorldBuilder} from '../builders/WorldBuilder';
import {Vector} from '../core/Vector';
import {HINT_SECONDS} from '../core/World';
import {
  AnimationRule,
  AppearanceTrait,
  SpriteProperty,
} from '../rules/animation';
import {PositionProperty} from '../rules/spatial';

const KEY = new ActorBuilder({id: 'key', name: 'Key'})
  .useTraits([AppearanceTrait])
  .set(SpriteProperty, 'key.png');

const room = () => {
  const builder = new WorldBuilder({id: 'w', name: 'W'})
    .useRules([AnimationRule])
    .useImageSizes({'key.png': {width: 16, height: 16}});
  const world = builder.getWorld();
  const door = builder.addActor(
    new ActorBuilder({id: 'door', name: 'Door'})
      .useTraits([AppearanceTrait])
      .set(PositionProperty, new Vector(0, 0)),
  );
  world.tick(0.01);
  const hintOf = () =>
    world.renderSnapshot().find(one => one.actor === door)?.hint;
  return {world, door, hintOf};
};

describe('a hint', () => {
  it('shows the kind’s own picture over the actor, fading in', () => {
    const {world, door, hintOf} = room();
    world.showHint(door, 'actors/key', KEY);

    expect(hintOf()?.kind).toBe('actors/key');
    expect(hintOf()?.frame?.sprite).toBe('key.png');
    expect(hintOf()?.opacity).toBe(0);
    world.tick(0.5);
    expect(hintOf()?.opacity).toBe(1);
  });

  it('is gone after its seconds, and kept up by being shown again', () => {
    const {world, door, hintOf} = room();
    world.showHint(door, 'actors/key', KEY);
    world.tick(HINT_SECONDS - 0.5);
    world.showHint(door, 'actors/key', KEY);
    world.tick(1);
    expect(hintOf()).toBeDefined();
    world.tick(HINT_SECONDS);
    expect(hintOf()).toBeUndefined();
  });

  it('goes with the actor it is over', () => {
    const {world, door, hintOf} = room();
    world.showHint(door, 'actors/key', KEY);
    world.removeActor(door);
    world.tick(0.01);
    expect(world.renderSnapshot().some(one => one.hint)).toBe(false);
    expect(hintOf()).toBeUndefined();
  });
});
