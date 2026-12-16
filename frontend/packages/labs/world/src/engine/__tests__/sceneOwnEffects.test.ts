// A scene's own effect is the world's while that scene is loaded, and no
// longer (specs/SCENE_TRANSITIONS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {WorldBuilder} from '../builders/WorldBuilder';
import type {World} from '../core/World';

const RAIN = 'stock/effects/rain';
const SNOW = 'stock/effects/snow';

const world = () => {
  const made = new WorldBuilder({id: 'w', name: 'W'}).instantiate();
  const own = (path: string) => (world: World) =>
    void world.addEffect(path, {} as never);
  made.defineScene('scenes/one', {actors: [], script: own(RAIN)}, 'One', true);
  made.defineScene('scenes/two', {actors: [], script: own(SNOW)}, 'Two', true);
  made.defineScene('scenes/three', {actors: []}, 'Three', true);
  made.startScene('scenes/one');
  return made;
};

const on = (made: World) => made.effects().map(effect => effect.path);

describe('a scene’s own effect', () => {
  it('goes when the scene does, and the next scene’s is on alone', () => {
    const made = world();
    expect(on(made)).toEqual([RAIN]);

    made.startScene('scenes/two');
    expect(on(made)).toEqual([SNOW]);

    made.startScene('scenes/three');
    expect(on(made)).toEqual([]);
  });

  it('is on once again when its scene is restarted', () => {
    const made = world();
    made.startScene('scenes/one');
    expect(on(made)).toEqual([RAIN]);
  });

  it('leaves an effect the learner’s own code put on the world', () => {
    const made = world();
    made.addEffect(SNOW, {} as never);
    made.startScene('scenes/three');
    expect(on(made)).toEqual([SNOW]);
  });
});
