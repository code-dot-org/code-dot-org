// A kind's own property, and the event the World raises when it changes
// (`ActorBuilder.defineChange`, specs/ACTOR_STEPS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {ActorBuilder, Vector, WorldBuilder} from '../index';

/** A kind with a number and a place of its own, hearing each change. */
const watched = () => {
  const template = new ActorBuilder({id: 'gauge', name: 'Gauge'});
  const level = template.defineProperty('level', 'number', 0);
  const spot = template.defineProperty('spot', 'vector', new Vector(0, 0));
  const heard: Array<[string, string, unknown]> = [];
  for (const [name, property] of [
    ['level', level],
    ['spot', spot],
  ] as const) {
    template.on(
      template.defineChange(property, {name: `${name} changes`}),
      (_world, actor, value) => heard.push([actor.id, name, value]),
    );
  }
  const world = new WorldBuilder({id: 'w', name: 'W'}).getWorld();
  return {template, level, spot, heard, world};
};

describe('an actor kind’s own property changing', () => {
  it('says nothing for an actor first seen, or one left alone', () => {
    const {template, heard, world} = watched();
    world.addActor(template, 'a', 'gauges');
    world.tick(0.1);
    world.tick(0.1);
    expect(heard).toEqual([]);
  });

  it('says so once, to that actor, with the new value', () => {
    const {template, level, heard, world} = watched();
    const first = world.addActor(template, 'a', 'gauges');
    world.addActor(template, 'b', 'gauges');
    world.tick(0.1);
    first.set(level, 5);
    world.tick(0.1);
    world.tick(0.1);
    expect(heard).toEqual([['a', 'level', 5]]);
  });

  it('takes a vector set to an equal one as no change', () => {
    const {template, spot, heard, world} = watched();
    const actor = world.addActor(template, 'a', 'gauges');
    world.tick(0.1);
    actor.set(spot, new Vector(0, 0));
    world.tick(0.1);
    expect(heard).toEqual([]);
    actor.set(spot, new Vector(3, 0));
    world.tick(0.1);
    expect(heard).toHaveLength(1);
  });

  it('hears a change a handler made, on the next frame', () => {
    const {template, level, heard, world} = watched();
    const pressed = template.defineEvent('pressed');
    template.on(pressed, (_world, actor) => actor.set(level, 9));
    const actor = world.addActor(template, 'a', 'gauges');
    world.tick(0.1);
    world.emit(pressed, actor);
    world.tick(0.1);
    expect(heard).toEqual([]);
    world.tick(0.1);
    expect(heard).toEqual([['a', 'level', 9]]);
  });

  it('is raised for a kind that acts like the one that declared it', () => {
    const {template, level, heard, world} = watched();
    const child = new ActorBuilder({id: 'dial', name: 'Dial'}).actsLike(
      template,
    );
    const actor = world.addActor(child, 'd', 'dials');
    world.tick(0.1);
    actor.set(level, 2);
    world.tick(0.1);
    expect(heard).toEqual([['d', 'level', 2]]);
  });
});
