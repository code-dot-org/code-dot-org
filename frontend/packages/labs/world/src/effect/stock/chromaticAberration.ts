import {edge, emptyEffectDocument} from '../model';
import {
  GHOST_PORT,
  INPUT_TEXTURE_NODE_ID,
  INPUT_UV_NODE_ID,
  OUTPUT_NODE_ID,
  parameterNodeId,
} from '../model/constants';
import type {EffectDocument} from '../model/types';

/**
 * Red, green and blue pulled apart, like a cheap lens or a glitching screen.
 *
 * Teaches that the three colors in a pixel are separate numbers that need not
 * come from the same place: red is read a little to one side, blue a little
 * to the other, green from the spot itself.
 */
export const chromaticAberrationEffect: EffectDocument = {
  ...emptyEffectDocument('Chromatic Aberration'),
  description:
    'Splits the red, green and blue apart, so edges get colored fringes.',
  // Light shapes on a solid color, with see-through space around, show the fringes on every edge.
  testTexture: 'sprite',
  // Red and blue are read as far as the largest amount past the picture's edge.
  padding: 6,
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'float',
      defaultValue: 3,
      min: 0,
      max: 6,
      description:
        'How far apart the colors drift, in pixels. 0 lines them up again.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 260},
      note: [
        'A color is red, green and blue mixed together. Usually all three come from the same spot in the picture.',
        'Here they do not. Red is read a few pixels to one side, blue a few pixels to the other, and green from the spot itself. Where the picture is plain nothing seems to change, but at every edge the colors no longer line up, and fringes appear.',
      ].join('\n\n'),
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: -600, y: 60},
      params: {y: 0},
      note: 'Makes a step of amount pixels straight across, and none down.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -600, y: 200},
      params: {b: -1},
      note: 'The same step the other way: times -1 points it left instead of right.',
    },
    {
      id: 'sampleNearby-1',
      type: 'sampleNearby',
      position: {x: -400, y: 60},
      note: 'Reads the picture a few pixels to the right. Only its red is kept.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -400, y: 220},
      note: 'Reads the picture at this very spot. Only its green is kept.',
    },
    {
      id: 'sampleNearby-2',
      type: 'sampleNearby',
      position: {x: -400, y: 380},
      note: 'Reads the picture a few pixels to the left. Only its blue is kept.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -200, y: 60},
      note: 'Takes red (X) and alpha (W) from the reading to the right.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -200, y: 220},
      note: 'Takes green (Y) and alpha (W) from the reading here.',
    },
    {
      id: 'split-3',
      type: 'split',
      position: {x: -200, y: 380},
      note: 'Takes blue (Z) and alpha (W) from the reading to the left.',
    },
    {
      id: 'maximum-1',
      type: 'maximum',
      position: {x: 0, y: 300},
      note: 'The more solid of the first two readings.',
    },
    {
      id: 'maximum-2',
      type: 'maximum',
      position: {x: 160, y: 340},
      note: 'And the more solid of that and the third. Wherever any of the three colors landed is solid, so a fringe that drifts past the edge still shows.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 300, y: 200},
      note: 'Puts the three colors back together, each from its own spot, with the alpha from Maximum.',
    },
  ],
  edges: [
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'combine2-1', port: 'x'},
    ),
    edge({node: 'combine2-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sampleNearby-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sampleNearby-1', port: 'uv'},
    ),
    edge(
      {node: 'combine2-1', port: 'out'},
      {node: 'sampleNearby-1', port: 'offset'},
    ),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sampleNearby-2', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sampleNearby-2', port: 'uv'},
    ),
    edge(
      {node: 'multiply-1', port: 'out'},
      {node: 'sampleNearby-2', port: 'offset'},
    ),
    edge(
      {node: 'sampleNearby-1', port: 'color'},
      {node: 'split-1', port: 'in'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-2', port: 'in'}),
    edge(
      {node: 'sampleNearby-2', port: 'color'},
      {node: 'split-3', port: 'in'},
    ),
    edge({node: 'split-1', port: 'w'}, {node: 'maximum-1', port: 'a'}),
    edge({node: 'split-2', port: 'w'}, {node: 'maximum-1', port: 'b'}),
    edge({node: 'maximum-1', port: 'out'}, {node: 'maximum-2', port: 'a'}),
    edge({node: 'split-3', port: 'w'}, {node: 'maximum-2', port: 'b'}),
    edge({node: 'split-1', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-2', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-3', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'maximum-2', port: 'out'}, {node: 'combine4-1', port: 'w'}),
    edge(
      {node: 'combine4-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
