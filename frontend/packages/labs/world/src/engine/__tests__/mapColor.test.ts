// A scene's own color, loaded into the World: the sky each Viewport paints.

import {describe, expect, it} from 'vitest';

import {WorldBuilder} from '../builders/WorldBuilder';

const fresh = () => new WorldBuilder({id: 'w', name: 'W'}).instantiate();

describe('the color a scene brings into the World', () => {
  it('is the World’s sky while the scene is loaded', () => {
    const world = fresh();
    world.loadWorldScene({actors: [], backgroundColor: '#336699'});

    expect(world.snapshot().clearColor).toEqual([0.2, 0.4, 0.6, 1]);
  });

  it('goes with the scene, so a scene with none shows the Viewport’s face', () => {
    const world = fresh();
    world.loadWorldScene({actors: [], backgroundColor: '#336699'});
    world.loadWorldScene({actors: []});

    expect(world.snapshot().clearColor).toBeUndefined();
  });

  it('may be changed by the scene’s own script', () => {
    const world = fresh();
    world.loadWorldScene({
      actors: [],
      backgroundColor: '#336699',
      script: (live: typeof world) => void live.setBackgroundColor('#000000'),
    } as never);

    expect(world.snapshot().clearColor).toEqual([0, 0, 0, 1]);
  });
});
