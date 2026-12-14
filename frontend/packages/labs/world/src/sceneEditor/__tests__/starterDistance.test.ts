import {describe, expect, it} from 'vitest';

import {sceneLayerOf, withBackground, type SceneDoc} from '../sceneModel';
import {
  cameraTravels,
  starterDistanceOf,
  withDistanceLayers,
  withStarterDistance,
} from '../starterDistance';

const scene = (): SceneDoc =>
  ({
    type: 'scene',
    actors: [],
    size: {width: 20, height: 20},
  }) as unknown as SceneDoc;

const withCave = () =>
  withBackground(scene(), 'main', {sprite: 'cave.png', offset: {x: 4, y: 0}});

describe('how far behind a starter scene its background is', () => {
  it('is close where the actors’ layer holds it, or nothing does', () => {
    expect(starterDistanceOf(scene())).toBe('close');
    expect(starterDistanceOf(withCave())).toBe('close');
  });

  it('moves the picture, whole, to the layer of a distance and back', () => {
    const far = withStarterDistance(withCave(), 'far');
    expect(starterDistanceOf(far)).toBe('far');
    expect(sceneLayerOf(far, 'far').background).toEqual({
      sprite: 'cave.png',
      offset: {x: 4, y: 0},
    });
    expect(sceneLayerOf(far, 'main').background).toBeUndefined();

    const near = withStarterDistance(far, 'near');
    expect(starterDistanceOf(near)).toBe('near');
    expect(sceneLayerOf(near, 'far').background).toBeUndefined();

    expect(withStarterDistance(near, 'close')).toEqual(withCave());
  });

  it('leaves a scene with no picture alone', () => {
    const bare = scene();
    expect(withStarterDistance(bare, 'far')).toBe(bare);
  });

  it('puts the two layers behind the actors’, once, farthest first', () => {
    const made = withDistanceLayers([{id: 'main'}, {id: 'layer1'}]);
    expect(made.map(layer => [layer.id, layer.depth])).toEqual([
      ['far', 4],
      ['near', 2],
      ['main', undefined],
      ['layer1', undefined],
    ]);
    expect(withDistanceLayers(made)).toEqual(made);
    // A World that states none has the default, which stays in front.
    expect(withDistanceLayers([]).map(layer => layer.id)).toEqual([
      'far',
      'near',
      'main',
    ]);
  });

  it('shows only where a camera has somewhere to go', () => {
    expect(cameraTravels({width: 10, height: 10})).toBe(false);
    expect(cameraTravels({width: 20, height: 10})).toBe(true);
    expect(cameraTravels({width: 10, height: 10}, 2)).toBe(true);
    expect(cameraTravels({width: 20, height: 20}, 0.5)).toBe(false);
  });
});
