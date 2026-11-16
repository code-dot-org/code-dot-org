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
 * A colored edge drawn just outside the picture's shape.
 *
 * Teaches finding a shape's edge by blurring it: the blurred alpha spreads a
 * little past the shape, and taking away the shape itself leaves only the
 * ring around it. The picture is then laid on top, so the ring sits outside.
 */
export const outlineEffect: EffectDocument = {
  ...emptyEffectDocument('Outline'),
  description: 'Draws a colored line around the outside of the picture.',
  // An outline needs a shape with see-through space around it to sit in.
  testTexture: 'sprite',
  // The blur reads as far as the largest thickness past the picture's edge.
  padding: 8,
  parameters: [
    {
      id: 'thickness',
      name: 'thickness',
      type: 'float',
      defaultValue: 2,
      min: 1,
      max: 8,
      description: 'How wide the outline is, in pixels.',
    },
    {
      id: 'color',
      name: 'color',
      type: 'vec4',
      defaultValue: [0.08, 0.08, 0.12, 1],
      description: 'The color of the outline.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 280},
      note: [
        'An outline is a line just outside the shape. To draw one we first need to know where the shape ends.',
        'Blurring the picture smears its solid part outward by a few pixels. Anywhere the blur reaches is either inside the shape or close to it.',
        'Take away the shape itself and only the ring around it is left. Color the ring, put the picture back on top, and you have an outline.',
      ].join('\n\n'),
    },
    {
      id: 'blur-1',
      type: 'blur',
      position: {x: -420, y: 60},
      note: 'Smears the picture outward by the thickness. The bigger the thickness, the further the smear reaches past the edge.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -240, y: 60},
      note: 'Takes the alpha (W) of the smeared picture: above 0 anywhere inside the shape or near enough to it.',
    },
    {
      id: 'smoothstep-1',
      type: 'smoothstep',
      position: {x: -60, y: 60},
      params: {edge0: 0, edge1: 0.05},
      note: 'Turns even a faint trace of the smear into fully on, so the outline has a crisp outer edge instead of fading away.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -420, y: 300},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -240, y: 300},
      note: 'Takes the picture’s own alpha (W): how solid the shape is here.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: 120, y: 120},
      note: 'Near the shape, take away the shape. Inside it this leaves nothing; just outside it leaves 1. That ring is the outline.',
    },
    {
      id: 'split-3',
      type: 'split',
      position: {x: -60, y: 200},
      note: 'Takes the alpha (W) of your outline color, so a see-through color makes a see-through outline.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: 120, y: 240},
      note: 'How solid the outline is here: the ring, scaled by your color’s alpha.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: 300, y: 300},
      note: 'How solid the result is: the picture, plus the outline where the picture is not.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: -60, y: 440},
      note: 'Lays the picture over the outline color: where the picture is solid you see the picture, where it is see-through you see the outline color.',
    },
    {
      id: 'split-4',
      type: 'split',
      position: {x: 120, y: 440},
      note: 'Splits the color so its red, green and blue can be joined to the new alpha.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 300, y: 460},
      note: 'The color from the mix with the alpha from the add: the picture with its outline.',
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
      {node: parameterNodeId('thickness'), port: GHOST_PORT},
      {node: 'blur-1', port: 'radius'},
    ),
    edge({node: 'blur-1', port: 'color'}, {node: 'split-1', port: 'in'}),
    edge({node: 'split-1', port: 'w'}, {node: 'smoothstep-1', port: 'x'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-2', port: 'in'}),
    edge({node: 'smoothstep-1', port: 'out'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'split-2', port: 'w'}, {node: 'subtract-1', port: 'b'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'split-3', port: 'in'},
    ),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge({node: 'split-3', port: 'w'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'split-2', port: 'w'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'mix-1', port: 'a'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'b'}),
    edge({node: 'split-2', port: 'w'}, {node: 'mix-1', port: 'amount'}),
    edge({node: 'mix-1', port: 'out'}, {node: 'split-4', port: 'in'}),
    edge({node: 'split-4', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-4', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-4', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'add-1', port: 'out'}, {node: 'combine4-1', port: 'w'}),
    edge(
      {node: 'combine4-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
