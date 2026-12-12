// A world's events, named by the scenes that raise them
// (specs/SCENE_EVENTS_PLAN.md).
//
// A scene cannot import the world's module — the world LOADS the scene, so the
// import would be a cycle — so the world REGISTERS what it declares under a
// name and a scene says the word. What this pins is the sentence the old design
// could not say: many scenes raising one event is one declaration and one
// handler.

import {describe, expect, it} from 'vitest';

import {ActorBuilder} from '../builders/ActorBuilder';
import {RuleBuilder} from '../builders/RuleBuilder';
import {WorldBuilder} from '../builders/WorldBuilder';
import type {World, WorldScene} from '../core/World';

const QuitEvent = new RuleBuilder({
  id: 'quitting',
  name: 'Quitting',
}).addEvent('quit');

const Button = new ActorBuilder({id: 'button', name: 'Button'});

const makeWorld = (declaring = true): World => {
  const world = new WorldBuilder({id: 'w', name: 'W'}).instantiate();
  world.define('actors/button', Button);
  if (declaring) {
    world.defineEvent('quit', QuitEvent);
  }
  return world;
};

/** A scene whose script raises `quit`. */
const menu = (): WorldScene => ({
  actors: [{type: 'actors/button', id: 'Quit'}],
  script: world => {
    world.emitNamed('quit');
  },
});

describe('a world’s named events', () => {
  it('are raised by name, and reach the one handler', () => {
    const world = makeWorld();
    const heard: number[] = [];
    world.on(QuitEvent, () => heard.push(1));

    world.loadScene(menu());
    world.tick(1 / 60);
    expect(heard).toHaveLength(1);
  });

  it('are ONE handler however many scenes raise them', () => {
    // The whole reason for the inversion. Under the old design each scene
    // declared its own `quit` and a world that loaded three of them needed
    // three hats saying the same thing.
    const world = makeWorld();
    const heard: string[] = [];
    world.on(QuitEvent, () => heard.push('quit'));

    // Three scenes, as a pause menu, a confirm and a level's own would be.
    world.loadScene(menu());
    world.loadScene(menu());
    world.loadScene(menu());
    world.tick(1 / 60);
    expect(heard).toEqual(['quit', 'quit', 'quit']);
  });

  it('raise nothing under a name the world does not declare', () => {
    const world = makeWorld(false);
    expect(world.emitNamed('quit')).toBe(false);
  });
});
