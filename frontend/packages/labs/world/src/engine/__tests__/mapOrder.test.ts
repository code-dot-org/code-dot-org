// The World's maps in order: the next one, and the same one again.

import {describe, expect, it} from 'vitest';

import {WorldBuilder} from '../builders/WorldBuilder';
import {WorldMapLoadsEvent} from '../core/mapEvents';

const RED = [1, 0, 0, 1];
const BLUE = [0, 0, 1, 1];

/** A world with two maps and a screen, and how often each map was loaded. */
const fresh = () => {
  const loads = {one: 0, two: 0};
  const map = (color: string, key: 'one' | 'two') =>
    ({
      actors: [],
      backgroundColor: color,
      script: () => void loads[key]++,
    }) as never;
  const world = new WorldBuilder({id: 'w', name: 'W'}).instantiate();
  world.defineMap('maps/one', map('#ff0000', 'one'), 'One', true);
  world.defineMap('screens/pause', {actors: []}, 'Pause');
  world.defineMap('maps/two', map('#0000ff', 'two'), 'Two', true);
  return {world, loads};
};

describe('load the next map', () => {
  it('loads the map registered after the World’s, passing over screens', () => {
    const {world} = fresh();
    world.loadWorldMap('maps/one');

    expect(world.loadNextWorldMap()).toBe(true);
    expect(world.snapshot().clearColor).toEqual(BLUE);
  });

  it('loads nothing after the last map, and leaves that map be', () => {
    const {world, loads} = fresh();
    world.loadWorldMap('maps/two');

    expect(world.loadNextWorldMap()).toBe(false);
    expect(world.snapshot().clearColor).toEqual(BLUE);
    expect(loads.two).toBe(1);
  });

  it('loads nothing for a World whose map has no id', () => {
    const {world} = fresh();
    world.loadWorldMap({actors: []});

    expect(world.loadNextWorldMap()).toBe(false);
  });
});

describe('which map the World is', () => {
  it('is the last only on the last map', () => {
    const {world} = fresh();
    world.loadWorldMap('maps/one');
    expect(world.onLastWorldMap()).toBe(false);

    world.loadNextWorldMap();
    expect(world.onLastWorldMap()).toBe(true);
  });

  it('is the one named, by id or by what it is called', () => {
    const {world} = fresh();
    world.loadWorldMap('maps/one');

    expect(world.worldMapIs('maps/one')).toBe(true);
    expect(world.worldMapIs('One')).toBe(true);
    expect(world.worldMapIs('Two')).toBe(false);
  });

  it('is neither for a World whose map has no id', () => {
    const {world} = fresh();
    world.loadWorldMap({actors: []});

    expect(world.onLastWorldMap()).toBe(false);
    expect(world.worldMapIs('One')).toBe(false);
  });
});

describe('reload the current map', () => {
  it('loads the World’s map again', () => {
    const {world, loads} = fresh();
    world.loadWorldMap('maps/one');

    expect(world.reloadWorldMap()).toBe(true);
    expect(loads).toEqual({one: 2, two: 0});
    expect(world.snapshot().clearColor).toEqual(RED);
  });

  it('loads nothing for a World whose map has no id', () => {
    const {world} = fresh();
    world.loadWorldMap({actors: []});

    expect(world.reloadWorldMap()).toBe(false);
  });
});

describe('when a map loads', () => {
  it('is heard each time the World loads a map by its id, with the id', () => {
    const {world} = fresh();
    const heard: unknown[] = [];
    world.on(WorldMapLoadsEvent, (_world, map) => void heard.push(map));
    world.loadWorldMap('maps/one');
    world.tick(1 / 60);
    world.loadNextWorldMap();
    world.reloadWorldMap();
    world.tick(1 / 60);

    expect(heard).toEqual(['maps/one', 'maps/two', 'maps/two']);
  });

  it('is not heard for a map given by value', () => {
    const {world} = fresh();
    let heard = 0;
    world.on(WorldMapLoadsEvent, () => void heard++);
    world.loadWorldMap({actors: []});
    world.tick(1 / 60);

    expect(heard).toBe(0);
  });
});
