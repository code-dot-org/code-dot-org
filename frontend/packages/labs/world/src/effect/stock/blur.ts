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
 * The whole picture, softened.
 *
 * Teaches that a color can come from more than one spot: Blur reads the
 * pixels around a point and averages them, so hard edges spread out.
 */
export const blurEffect: EffectDocument = {
  ...emptyEffectDocument('Blur'),
  description: 'Softens the picture, as if seen out of focus.',
  // Hard checker edges show the softening plainly.
  testTexture: 'checker',
  // The blur spreads the picture as far as the largest radius past its edge.
  padding: 8,
  parameters: [
    {
      id: 'radius',
      name: 'radius',
      type: 'float',
      defaultValue: 3,
      min: 0,
      max: 8,
      description: 'How soft the picture gets, in pixels. 0 leaves it sharp.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 240, y: 40},
      size: {width: 280, height: 220},
      note: [
        'Every other effect so far reads the picture at one spot. Blur reads it at many spots around this one and averages them.',
        'Near a hard edge, some of those spots are on one side and some on the other, so the average lands in between and the edge goes soft.',
        'The further out it reads, the softer the picture gets.',
      ].join('\n\n'),
    },
    {
      id: 'blur-1',
      type: 'blur',
      position: {x: -40, y: 60},
      note: 'Averages the colors around this spot, out to the radius. A radius of 0 reads only the spot itself, so nothing changes.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'blur-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'blur-1', port: 'uv'},
    ),
    edge(
      {node: parameterNodeId('radius'), port: GHOST_PORT},
      {node: 'blur-1', port: 'radius'},
    ),
    edge(
      {node: 'blur-1', port: 'color'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
