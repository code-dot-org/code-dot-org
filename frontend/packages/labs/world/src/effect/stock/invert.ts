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
 * The picture's colors turned inside out, like a photographic negative.
 *
 * Teaches that 1 minus a color is its opposite, and that the same subtraction
 * turns the alpha inside out too, which is not wanted: the inverted red, green
 * and blue are put back together with the picture's own alpha.
 */
export const invertEffect: EffectDocument = {
  ...emptyEffectDocument('Invert'),
  description: 'Turns every color into its opposite, like a photo negative.',
  // A sprite with see-through edges shows that the shape is kept while its colors flip.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 100,
      min: 0,
      max: 100,
      description:
        'How far to turn the colors around. 0% is the picture as it was, 100% is fully inverted.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 360, y: 40},
      size: {width: 285, height: 230},
      note: [
        'Every color number runs from 0 to 1. Take it away from 1 and you get its opposite: 0 becomes 1, 1 becomes 0, and the middle stays in the middle.',
        'So white turns black, red turns cyan, and blue turns yellow.',
        'The catch is the alpha. It is a number from 0 to 1 too, and flipping it would make the solid parts see-through. So the alpha is taken from the picture as it was.',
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
      position: {x: -60, y: 60},
      params: {a: 1},
      note: '1 take away the color: each of the four numbers turned to its opposite. That flips the alpha as well, which is fixed below.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: 120, y: 60},
      note: 'Takes the opposite color apart, to keep its red, green and blue.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -60, y: 220},
      note: 'Takes the picture’s own alpha (W), how solid it is here.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 120, y: 260},
      note: 'The opposite red, green and blue, with the picture’s own alpha. See-through parts stay see-through.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 120, y: 420},
      note: 'Blends the picture toward its opposite by the amount. Halfway, every color meets in the middle and the picture turns gray.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -60, y: 420},
      params: {b: 100},
      note: 'The amount as a fraction. A percent is out of 100, so 100% is 1 and 50% is a half.',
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
    edge({node: 'sample-1', port: 'color'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'split-1', port: 'in'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-2', port: 'in'}),
    edge({node: 'split-1', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-1', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-1', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'split-2', port: 'w'}, {node: 'combine4-1', port: 'w'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'mix-1', port: 'b'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
