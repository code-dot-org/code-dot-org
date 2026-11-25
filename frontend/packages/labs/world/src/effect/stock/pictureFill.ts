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
 * Teaches a second picture, and a Sample's Edge: a picture knob is a texture
 * like the one being drawn, read with its own Sample, and that Sample's Edge
 * set to Repeat reads the picture again past its edge, so stretching where it
 * reads tiles it. The size is a percent, so 100 over it is how many times
 * the picture fits across. The shape comes from the first picture's alpha.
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
      id: 'size',
      name: 'size',
      type: 'int',
      defaultValue: 50,
      min: 10,
      max: 400,
      description:
        'How big each copy of the picture is, in percent of the shape. 100% fills it once; 50% fits it twice across.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 100,
      min: 0,
      max: 100,
      description: '0% leaves the shape alone, 100% is all the other picture.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 320},
      note: [
        'A picture knob is a second picture to read, as the effect reads its own: with a Sample.',
        'Its Sample has its Edge set to Repeat: past the edge of the picture, it reads the picture again. Stretching the spot then reads it over and over, like tiles.',
        'The size says how big one tile is, in percent. 100 over the size is how many tiles fit across: 100% is one, 50% is two, 25% is four.',
        'The shape is the first picture’s alpha, so the fill stays inside the outline.',
      ].join('\n\n'),
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -600, y: 60},
      note: 'Stretches the spot by how many tiles fit: with 2, the picture’s width now counts from 0 to 2.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -780, y: 60},
      params: {a: 100},
      note: '100 over the size: how many tiles fit across. A 50% tile fits twice, a 200% tile only half.',
    },
    {
      id: 'sample-fill',
      type: 'sample',
      position: {x: -240, y: 60},
      settings: {wrap: 'repeat'},
      note: 'Reads the other picture at the stretched spot. Its Edge is Repeat, so past the picture’s edge it reads the picture again.',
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
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 300, y: 300},
      params: {b: 100},
      note: 'The strength as a fraction, for Mix. A percent is out of 100, so 100% is 1.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('size'), port: GHOST_PORT},
      {node: 'divide-2', port: 'b'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge(
      {node: parameterNodeId('picture'), port: GHOST_PORT},
      {node: 'sample-fill', port: 'texture'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'sample-fill', port: 'uv'}),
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
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
