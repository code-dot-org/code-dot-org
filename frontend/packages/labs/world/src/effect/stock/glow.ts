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
 * A soft colored halo around the picture.
 *
 * Teaches layering: a blurred copy of the shape, colored, is a halo, and
 * laying the sharp picture over it hides the halo everywhere but around the
 * edge. The result is as solid as the more solid of the two layers.
 */
export const glowEffect: EffectDocument = {
  ...emptyEffectDocument('Glow'),
  description: 'Gives the picture a soft glow of color around its edge.',
  // A glow needs see-through space around a shape to spread into.
  testTexture: 'sprite',
  // The blur reaches as far as the largest radius past the picture's edge.
  padding: 24,
  parameters: [
    {
      id: 'radius',
      name: 'radius',
      type: 'int',
      // Game sprites are a few dozen pixels across, and a glow fades over its
      // radius; at 6 it was a thin rim on a coin, and at 12 it reads.
      defaultValue: 12,
      min: 1,
      max: 24,
      description: 'How far the glow spreads out from the edge, in pixels.',
    },
    {
      id: 'color',
      name: 'color',
      type: 'vec4',
      defaultValue: [1, 0.9, 0.4, 1],
      description: 'The color of the glow.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 150,
      min: 0,
      max: 300,
      description:
        'How bright the glow is. 0% is no glow at all, 100% is the smear as it is, and above that it glows brighter and wider.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 280},
      note: [
        'A glow is two layers. Underneath is a blurry copy of the shape, painted in the glow color. On top is the picture itself, sharp as ever.',
        'The picture hides the glow wherever it is solid, so the glow only shows where the blur spreads past the edge.',
        'Where the blur is thick the glow is strong; further out it thins away to nothing.',
      ].join('\n\n'),
    },
    {
      id: 'blur-1',
      type: 'blur',
      position: {x: -420, y: 60},
      note: 'Smears the picture outward by the radius. This smear becomes the glow.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -240, y: 60},
      note: 'Takes the alpha (W) of the smear: strong next to the shape, fading further out.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -60, y: 60},
      note: 'Turns the strength up or down. Above 100%, the faint outer part of the smear gets brighter, so the glow looks bigger.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -60, y: 200},
      params: {b: 100},
      note: 'The strength as a number to multiply by. A percent is out of 100, so 150% is one and a half times.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -240, y: 200},
      note: 'Takes the alpha (W) of your glow color, so a see-through color makes a fainter glow.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 120, y: 120},
      note: 'How solid the glow is here: the smear, the strength and your color’s alpha together.',
    },
    {
      id: 'clamp-1',
      type: 'clamp',
      position: {x: 300, y: 120},
      params: {min: 0, max: 1},
      note: 'A high strength can push the glow past fully solid. Clamp holds it at 1, which is as solid as anything gets.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -420, y: 340},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-3',
      type: 'split',
      position: {x: -240, y: 340},
      note: 'Takes the picture’s own alpha (W): how solid the shape is here.',
    },
    {
      id: 'maximum-1',
      type: 'maximum',
      position: {x: 300, y: 260},
      note: 'The result is as solid as whichever layer is more solid here: the picture inside the shape, the glow outside it.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: -60, y: 440},
      note: 'Lays the picture over the glow color: where the picture is solid you see the picture, where it is see-through you see the glow.',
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
      position: {x: 300, y: 440},
      note: 'The color from the mix with the alpha from Maximum: the picture with a glow around it.',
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
    edge({node: 'blur-1', port: 'color'}, {node: 'split-1', port: 'in'}),
    edge({node: 'split-1', port: 'w'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'split-2', port: 'in'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge({node: 'split-2', port: 'w'}, {node: 'multiply-2', port: 'b'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'clamp-1', port: 'value'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-3', port: 'in'}),
    edge({node: 'split-3', port: 'w'}, {node: 'maximum-1', port: 'a'}),
    edge({node: 'clamp-1', port: 'out'}, {node: 'maximum-1', port: 'b'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'mix-1', port: 'a'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'b'}),
    edge({node: 'split-3', port: 'w'}, {node: 'mix-1', port: 'amount'}),
    edge({node: 'mix-1', port: 'out'}, {node: 'split-4', port: 'in'}),
    edge({node: 'split-4', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-4', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-4', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'maximum-1', port: 'out'}, {node: 'combine4-1', port: 'w'}),
    edge(
      {node: 'combine4-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
