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
 * The shape filled with one flat color.
 *
 * Teaches that a picture's shape lives in its alpha alone: throw away its
 * red, green and blue, keep the alpha, and the outline survives with nothing
 * inside it.
 */
export const silhouetteEffect: EffectDocument = {
  ...emptyEffectDocument('Silhouette'),
  description:
    'Fills the picture with one flat color, like a shadow puppet against a light.',
  // A silhouette is only a shape, so it needs a picture with a shape to keep.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'color',
      name: 'color',
      type: 'vec4',
      defaultValue: [0.05, 0.05, 0.1, 1],
      description:
        'The color to fill the shape with. Its alpha makes the fill see-through.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 100,
      min: 0,
      max: 100,
      description:
        'How much of a silhouette, in percent. 0% leaves the picture alone, 100% is a flat silhouette.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 290, height: 240},
      note: [
        'A silhouette is the outline of a thing with no detail inside, like a shadow puppet.',
        'The shape of a picture is all in its alpha: solid where the thing is, see-through around it. So we keep the alpha and throw the colors away, using your color instead.',
        'Mix then slides between the picture and its silhouette, so the strength knob can fade it in.',
      ].join('\n\n'),
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -260, y: 60},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -80, y: 60},
      note: 'Takes the picture’s alpha (W): its shape. The red, green and blue are not needed.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -80, y: 220},
      note: 'Takes your fill color apart into its red, green, blue and alpha.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: 100, y: 120},
      note: 'The picture’s shape times your color’s alpha: solid inside the shape, see-through outside it.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 280, y: 200},
      note: 'The silhouette: your color’s red, green and blue, in the picture’s shape.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 280, y: 360},
      note: 'Slides between the picture and its silhouette. Turn the strength down and the picture comes back.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 100, y: 360},
      params: {b: 100},
      note: 'The strength as a fraction. A percent is out of 100, so 100% is 1: all silhouette.',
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
    edge({node: 'sample-1', port: 'color'}, {node: 'split-1', port: 'in'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'split-2', port: 'in'},
    ),
    edge({node: 'split-1', port: 'w'}, {node: 'multiply-1', port: 'a'}),
    edge({node: 'split-2', port: 'w'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'split-2', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-2', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-2', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'combine4-1', port: 'w'}),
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
