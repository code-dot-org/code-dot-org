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
 * The shape filled with another picture, tiled: a pattern on a shirt, stars
 * on a cape.
 *
 * Teaches a second picture: a picture knob is a texture like the one being
 * drawn, read with its own Sample. The shape comes from the first picture's
 * alpha and the color from the second, read where Fraction repeats it.
 */
export const pictureFillEffect: EffectDocument = {
  ...emptyEffectDocument('Picture Fill'),
  description:
    'Fills the shape with another picture, repeated like a pattern on cloth.',
  // The fill must stop at the shape's edge, which a sprite shows.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'picture',
      name: 'picture',
      type: 'picture',
      defaultValue: 0,
      description: 'The picture to fill the shape with.',
    },
    {
      id: 'repeat',
      name: 'repeat',
      type: 'float',
      defaultValue: 2,
      min: 0.25,
      max: 8,
      description: 'How many times the picture repeats across the shape.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'float',
      defaultValue: 1,
      min: 0,
      max: 1,
      description: '0 leaves the shape alone, 1 is all the other picture.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 260},
      note: [
        'A picture knob is a second picture to read, as the effect reads its own: with a Sample.',
        'Stretching the spot by the repeat and keeping only the part after the decimal point (Fraction) reads the second picture over and over, like tiles.',
        'The shape is the first picture’s alpha, so the fill stays inside the outline.',
      ].join('\n\n'),
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -600, y: 60},
      note: 'Stretches the spot by the repeat: with 2, the picture’s width now counts from 0 to 2.',
    },
    {
      id: 'fract-1',
      type: 'fract',
      position: {x: -420, y: 60},
      note: 'Keeps the part after the decimal point, so 1.3 reads where 0.3 does: the second picture again.',
    },
    {
      id: 'sample-fill',
      type: 'sample',
      position: {x: -240, y: 60},
      note: 'Reads the other picture at the repeated spot.',
    },
    {
      id: 'split-fill',
      type: 'split',
      position: {x: -60, y: 60},
      note: 'Takes the other picture’s red, green, blue and alpha apart.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -240, y: 300},
      note: 'Reads the color of this picture at this spot.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -60, y: 300},
      note: 'Takes this picture’s alpha (W): where the shape is.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 120, y: 200},
      note: 'The shape times the other picture’s own alpha: solid only where both are.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 300, y: 120},
      note: 'The other picture’s color, inside this picture’s shape.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 480, y: 300},
      note: 'Slides from this picture to the filled one by the strength.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('repeat'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'fract-1', port: 'x'}),
    edge(
      {node: parameterNodeId('picture'), port: GHOST_PORT},
      {node: 'sample-fill', port: 'texture'},
    ),
    edge({node: 'fract-1', port: 'out'}, {node: 'sample-fill', port: 'uv'}),
    edge(
      {node: 'sample-fill', port: 'color'},
      {node: 'split-fill', port: 'in'},
    ),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-1', port: 'in'}),
    edge({node: 'split-1', port: 'w'}, {node: 'multiply-2', port: 'a'}),
    edge({node: 'split-fill', port: 'w'}, {node: 'multiply-2', port: 'b'}),
    edge({node: 'split-fill', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-fill', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-fill', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'combine4-1', port: 'w'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'mix-1', port: 'b'}),
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
      {node: 'mix-1', port: 'amount'},
    ),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
