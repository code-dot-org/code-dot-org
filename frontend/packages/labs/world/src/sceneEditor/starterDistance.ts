// How far behind a starter scene its background is (specs/STARTER_MODE_PLAN.md).
// Distance is a layer's depth (core/Layer), and the actors' layer cannot be
// moved back without them, so a far background is on a layer of its own
// behind them. The World holds the layers; each scene says which of them
// holds its picture.

import {VIEWPORT_TILES} from '../engine/core/viewport';

import {
  DEFAULT_LAYER,
  sceneLayerOf,
  withBackground,
  type SceneDoc,
  type WorldLayerDoc,
} from './sceneModel';

export type StarterDistance = 'close' | 'near' | 'far';

/** Back to front. A layer at depth 2 moves half as far as the camera. */
const BEHIND: ReadonlyArray<WorldLayerDoc & {id: 'far' | 'near'}> = [
  {id: 'far', name: 'Far', depth: 4},
  {id: 'near', name: 'Near', depth: 2},
];

/** The layer that holds a background at a distance; close is the actors'. */
export const distanceLayer = (distance: StarterDistance): string =>
  distance === 'close' ? DEFAULT_LAYER : distance;

/** Where the scene's background is: the farthest layer that holds one. */
export function starterDistanceOf(scene: SceneDoc): StarterDistance {
  return (
    BEHIND.find(layer => sceneLayerOf(scene, layer.id).background?.sprite)
      ?.id ?? 'close'
  );
}

/** The scene with its background moved, whole, to another distance. */
export function withStarterDistance(
  scene: SceneDoc,
  to: StarterDistance,
): SceneDoc {
  const from = starterDistanceOf(scene);
  const slot = sceneLayerOf(scene, distanceLayer(from)).background;
  if (from === to || !slot) {
    return scene;
  }
  const cleared = withBackground(scene, distanceLayer(from), {
    sprite: '',
    repeat: false,
    offset: undefined,
  });
  return withBackground(cleared, distanceLayer(to), slot);
}

/** The World's layers with the two behind the actors', made where missing. */
export function withDistanceLayers(
  layers: readonly WorldLayerDoc[],
): WorldLayerDoc[] {
  const held = new Set(layers.map(layer => layer.id));
  const stated = held.has(DEFAULT_LAYER)
    ? layers
    : [{id: DEFAULT_LAYER}, ...layers];
  return [...BEHIND.filter(layer => !held.has(layer.id)), ...stated];
}

/**
 * Whether a camera has anywhere to go over a scene this many tiles across
 * and down: only then does distance show, as the background slides by.
 */
export const cameraTravels = (
  size: {width: number; height: number},
  zoom = 1,
): boolean =>
  size.width > VIEWPORT_TILES / zoom || size.height > VIEWPORT_TILES / zoom;
