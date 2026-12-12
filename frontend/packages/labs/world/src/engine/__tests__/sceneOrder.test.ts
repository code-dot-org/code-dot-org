// The World's scenes in order: the next one, and the same one again.

import {describe, expect, it} from 'vitest';

import {WorldBuilder} from '../builders/WorldBuilder';
import {SceneStartsEvent} from '../core/sceneEvents';

const RED = [1, 0, 0, 1];
const BLUE = [0, 0, 1, 1];

/** A world with two scenes and a screen, and how often each scene was loaded. */
const fresh = () => {
  const loads = {one: 0, two: 0};
  const scene = (color: string, key: 'one' | 'two') =>
    ({
      actors: [],
      backgroundColor: color,
      script: () => void loads[key]++,
    }) as never;
  const world = new WorldBuilder({id: 'w', name: 'W'}).instantiate();
  world.defineScene('scenes/one', scene('#ff0000', 'one'), 'One', true);
  world.defineScene('screens/pause', {actors: []}, 'Pause');
  world.defineScene('scenes/two', scene('#0000ff', 'two'), 'Two', true);
  return {world, loads};
};

describe('start the next scene', () => {
  it('loads the scene registered after the World’s, passing over screens', () => {
    const {world} = fresh();
    world.startScene('scenes/one');

    expect(world.startNextScene()).toBe(true);
    expect(world.snapshot().clearColor).toEqual(BLUE);
  });

  it('loads nothing after the last scene, and leaves that scene be', () => {
    const {world, loads} = fresh();
    world.startScene('scenes/two');

    expect(world.startNextScene()).toBe(false);
    expect(world.snapshot().clearColor).toEqual(BLUE);
    expect(loads.two).toBe(1);
  });

  it('loads nothing for a World whose scene has no id', () => {
    const {world} = fresh();
    world.startScene({actors: []});

    expect(world.startNextScene()).toBe(false);
  });
});

describe('which scene the World is', () => {
  it('is the last only on the last scene', () => {
    const {world} = fresh();
    world.startScene('scenes/one');
    expect(world.onLastWorldScene()).toBe(false);

    world.startNextScene();
    expect(world.onLastWorldScene()).toBe(true);
  });

  it('is the one named, by id or by what it is called', () => {
    const {world} = fresh();
    world.startScene('scenes/one');

    expect(world.worldSceneIs('scenes/one')).toBe(true);
    expect(world.worldSceneIs('One')).toBe(true);
    expect(world.worldSceneIs('Two')).toBe(false);
  });

  it('is neither for a World whose scene has no id', () => {
    const {world} = fresh();
    world.startScene({actors: []});

    expect(world.onLastWorldScene()).toBe(false);
    expect(world.worldSceneIs('One')).toBe(false);
  });
});

describe('restart the current scene', () => {
  it('loads the World’s scene again', () => {
    const {world, loads} = fresh();
    world.startScene('scenes/one');

    expect(world.restartScene()).toBe(true);
    expect(loads).toEqual({one: 2, two: 0});
    expect(world.snapshot().clearColor).toEqual(RED);
  });

  it('loads nothing for a World whose scene has no id', () => {
    const {world} = fresh();
    world.startScene({actors: []});

    expect(world.restartScene()).toBe(false);
  });
});

describe('when a scene starts', () => {
  it('is heard each time the World loads a scene by its id, with the id', () => {
    const {world} = fresh();
    const heard: unknown[] = [];
    world.on(SceneStartsEvent, (_world, scene) => void heard.push(scene));
    world.startScene('scenes/one');
    world.tick(1 / 60);
    world.startNextScene();
    world.restartScene();
    world.tick(1 / 60);

    expect(heard).toEqual(['scenes/one', 'scenes/two', 'scenes/two']);
  });

  it('is not heard for a scene given by value', () => {
    const {world} = fresh();
    let heard = 0;
    world.on(SceneStartsEvent, () => void heard++);
    world.startScene({actors: []});
    world.tick(1 / 60);

    expect(heard).toBe(0);
  });
});
