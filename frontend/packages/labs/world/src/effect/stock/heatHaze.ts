import {edge, emptyEffectDocument} from '../model';
import {
  GHOST_PORT,
  INPUT_TEXTURE_NODE_ID,
  INPUT_TIME_NODE_ID,
  INPUT_UV_NODE_ID,
  OUTPUT_NODE_ID,
  parameterNodeId,
} from '../model/constants';
import type {EffectDocument} from '../model/types';

/**
 * The picture shimmering, as air does over a hot road.
 *
 * Fire moved where noise is read; this moves where the PICTURE is read, by
 * noise. The noise is read in pixels and slides down as the clock runs, so
 * its blobs, and the shimmer they make, rise.
 */
export const heatHazeEffect: EffectDocument = {
  ...emptyEffectDocument('Heat Haze'),
  motion: 'moves',
  description:
    'Makes the picture shimmer sideways in rising waves, like hot air over a road or a fire.',
  // Straight edges show the shimmer.
  testTexture: 'checker',
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 3,
      min: 0,
      max: 12,
      description:
        'How many pixels wide the shimmer swings, from furthest left to furthest right.',
    },
    {
      id: 'size',
      name: 'size',
      type: 'int',
      defaultValue: 24,
      min: 4,
      max: 96,
      description:
        'How many pixels across each ripple of hot air is. Small is a fine quiver, big a slow wobble.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'int',
      defaultValue: 20,
      min: 0,
      max: 120,
      description: 'How many pixels a second the ripples rise. 0 holds them.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 420, y: -40},
      size: {width: 290, height: 250},
      note: [
        'No color changes here. Each spot reads the picture a few pixels to its left or right, by how much Noise says.',
        'Noise changes smoothly, so neighboring spots shift by nearly the same amount and the picture bends instead of breaking up.',
        'The noise is read from lower down as time passes, so its soft blobs climb the picture, and the shimmer rises with them, as hot air does.',
      ].join('\n\n'),
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: -720, y: 60},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -540, y: 60},
      note: 'The spot counted in pixels, so the ripples are the same size on any picture.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -540, y: 200},
      note: 'The clock times the speed: how many pixels the air has risen by now.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: -360, y: 200},
      params: {x: 0},
      note: 'Makes the rise an up-and-down move. X is 0.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -360, y: 60},
      note: 'Reads the noise from further down as time passes, so what it draws moves up.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -360, y: 340},
      params: {a: 1},
      note: '1 over the size: the scale that makes one blob of noise that many pixels across.',
    },
    {
      id: 'noise-1',
      type: 'noise',
      position: {x: -180, y: 60},
      note: 'Soft blobs between 0 and 1, the hot air.',
    },
    {
      id: 'subtract-2',
      type: 'subtract',
      position: {x: 0, y: 60},
      params: {b: 0.5},
      note: 'Take away a half, so the push runs from -0.5 to 0.5: left as often as right.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 0, y: 180},
      note: 'Times the amount: the push in pixels, up to half the amount either way.',
    },
    {
      id: 'combine2-2',
      type: 'combine2',
      position: {x: 0, y: 300},
      params: {y: 0},
      note: 'Makes it a sideways push. Y is 0.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: 0, y: 420},
      note: 'The push back in UV, which is what Sample reads by.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: 180, y: 420},
      note: 'Moves each spot by its push.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 180, y: 540},
      note: 'Reads the picture at the moved spot.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'combine2-1', port: 'y'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'combine2-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge(
      {node: parameterNodeId('size'), port: GHOST_PORT},
      {node: 'divide-2', port: 'b'},
    ),
    edge(
      {node: 'subtract-1', port: 'out'},
      {node: 'noise-1', port: 'position'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'noise-1', port: 'scale'}),
    edge({node: 'noise-1', port: 'out'}, {node: 'subtract-2', port: 'a'}),
    edge({node: 'subtract-2', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'multiply-2', port: 'b'},
    ),
    edge({node: 'multiply-2', port: 'out'}, {node: 'combine2-2', port: 'x'}),
    edge({node: 'combine2-2', port: 'out'}, {node: 'multiply-3', port: 'a'}),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'multiply-3', port: 'b'}),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'add-1', port: 'a'},
    ),
    edge({node: 'multiply-3', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge({node: 'add-1', port: 'out'}, {node: 'sample-1', port: 'uv'}),
    edge(
      {node: 'sample-1', port: 'color'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
