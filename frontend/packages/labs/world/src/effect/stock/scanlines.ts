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
 * Dark stripes across the picture, like an old TV screen.
 *
 * Teaches a repeating pattern from Fraction and a hard edge from Step: a
 * number that climbs 0 to 1 again and again down the picture, cut in two at
 * a threshold, is a stripe for every climb.
 */
export const scanlinesEffect: EffectDocument = {
  ...emptyEffectDocument('Scanlines'),
  description: 'Draws dark stripes across the picture, like an old TV.',
  // A shape with see-through edges shows the stripes stop where the picture does.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'lines',
      name: 'lines',
      type: 'int',
      defaultValue: 60,
      min: 4,
      max: 200,
      description: 'How many stripes fit down the picture.',
    },
    {
      id: 'thickness',
      name: 'thickness',
      type: 'int',
      defaultValue: 50,
      min: 0,
      max: 100,
      description:
        'How much of each stripe is dark. 0% is none of it, 100% is all of it.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 40,
      min: 0,
      max: 100,
      description: 'How dark the dark part is. 100% is black.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'float',
      defaultValue: 0,
      min: -5,
      max: 5,
      description:
        'How many stripes roll past each second. 0 holds them still; below 0 rolls them the other way.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 330, y: 40},
      size: {width: 285, height: 260},
      note: [
        'A stripe is something that repeats. Fraction keeps only the part of a number after the decimal point, so as Y goes down the picture it climbs 0 to 1, drops back to 0 and climbs again: once per stripe.',
        'Step then cuts each climb in two with a hard edge. The first part is dark, the rest is left alone.',
        'The darkening is a multiplier with 1 in its alpha, so see-through parts stay see-through.',
      ].join('\n\n'),
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -260, y: 60},
      note: 'Takes Y, how far down the spot is. Stripes run across, so every spot in a row agrees.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -260, y: 180},
      note: 'Counts down the picture in stripes instead of in whole heights: 60 lines means Y now goes 0 to 60.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: -60, y: 180},
      note: 'The clock times the speed: how many stripes have rolled by now.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -260, y: 300},
      note: 'Adding the roll slides every stripe along together. With speed 0 nothing is added and they stay put.',
    },
    {
      id: 'fract-1',
      type: 'fract',
      position: {x: -260, y: 420},
      note: 'Keeps only the part after the decimal point: where this spot is inside its own stripe, from 0 at the top to nearly 1 at the bottom.',
    },
    {
      id: 'step-1',
      type: 'step',
      position: {x: -60, y: 420},
      note: '1 if the spot is in the first part of its stripe, as far as the thickness reaches, and 0 for the rest. A hard edge, no blending.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 120, y: 420},
      params: {b: 100},
      note: 'The thickness as a part of one stripe. A percent is out of 100, so 50% is half the stripe.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: 120, y: 540},
      params: {b: 100},
      note: 'The strength as a fraction: 100% is 1, all the light taken away.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: -60, y: 540},
      note: 'How much to darken here: the strength on the dark part, nothing on the rest.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -60, y: 660},
      params: {a: 1},
      note: '1 take away the darkening: how much light is left.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 120, y: 660},
      params: {w: 1},
      note: 'The same amount for red, green and blue, and 1 for alpha, so the shape is kept exactly.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -260, y: 780},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'multiply-4',
      type: 'multiply',
      position: {x: 120, y: 780},
      note: 'Darkens the color by the light that is left. Alpha is times 1, so it does not change.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'split-1', port: 'in'},
    ),
    edge({node: 'split-1', port: 'y'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('lines'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-2', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'multiply-2', port: 'b'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'fract-1', port: 'x'}),
    edge({node: 'fract-1', port: 'out'}, {node: 'step-1', port: 'edge'}),
    edge(
      {node: parameterNodeId('thickness'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'step-1', port: 'x'}),
    edge({node: 'step-1', port: 'out'}, {node: 'multiply-3', port: 'a'}),
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
      {node: 'divide-2', port: 'a'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'multiply-3', port: 'b'}),
    edge({node: 'multiply-3', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'combine4-1', port: 'z'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'multiply-4', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'multiply-4', port: 'b'}),
    edge(
      {node: 'multiply-4', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
