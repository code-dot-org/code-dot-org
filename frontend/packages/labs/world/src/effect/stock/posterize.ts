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
 * Fewer shades of each color, for a poster or retro look.
 *
 * Teaches rounding a color rather than a place: the same Floor that makes
 * Pixelate's blocks, applied to how much red, green and blue there is, turns
 * a smooth blend into flat steps.
 */
export const posterizeEffect: EffectDocument = {
  ...emptyEffectDocument('Posterize'),
  description:
    'Cuts the colors down to a few flat shades, like a poster or an old computer.',
  // A smooth blend is where the steps show plainest.
  testTexture: 'gradient',
  parameters: [
    {
      id: 'levels',
      name: 'levels',
      type: 'int',
      defaultValue: 4,
      min: 2,
      max: 16,
      description:
        'How many shades each of red, green and blue may have. Fewer is bolder.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 330, y: 40},
      size: {width: 285, height: 235},
      note: [
        'Pixelate rounds WHERE it reads. This rounds the color itself.',
        'Each of red, green and blue is a number from 0 to 1, with thousands of shades in between. Stretch it out, round it down to a whole number and squeeze it back, and only a handful of shades are left.',
        'The alpha is kept aside and put back untouched, so see-through parts stay see-through.',
      ].join('\n\n'),
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -260, y: 60},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -240, y: 60},
      params: {b: 1},
      note: 'Four levels are three steps between them: dark, two in between, and bright. One less than the levels is the number of steps.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -60, y: 60},
      note: 'Stretches each color from 0 to 1 out to 0 to the steps. With 4 levels, half-red becomes 1.5.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -60, y: 180},
      params: {b: 0.5},
      note: 'Adds a half, so the Floor below rounds to the NEAREST whole number rather than always down.',
    },
    {
      id: 'floor-1',
      type: 'floor',
      position: {x: -60, y: 300},
      note: 'Drops what is after the point. Every shade near 2 becomes 2, so nearby shades now agree.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -60, y: 420},
      note: 'Squeezes back to 0 to 1, so the brightest step is bright again. What is left is a few flat steps instead of a smooth blend.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -260, y: 420},
      note: 'Takes the picture’s own alpha (W), how solid it is here, from before the rounding.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -60, y: 420},
      note: 'Takes the rounded red, green and blue (X, Y and Z).',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 120, y: 520},
      note: 'Puts the rounded color together with the picture’s own alpha. Rounding the alpha too would chip away soft edges.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('levels'), port: GHOST_PORT},
      {node: 'subtract-1', port: 'a'},
    ),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'add-1', port: 'out'}, {node: 'floor-1', port: 'x'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'divide-1', port: 'a'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-1', port: 'in'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'split-2', port: 'in'}),
    edge({node: 'split-2', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-2', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-2', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'split-1', port: 'w'}, {node: 'combine4-1', port: 'w'}),
    edge(
      {node: 'combine4-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
