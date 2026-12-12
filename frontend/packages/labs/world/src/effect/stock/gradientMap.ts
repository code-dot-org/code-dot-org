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
 * Repaints the picture in colors of your choosing, by how bright each part is.
 *
 * Teaches that a brightness is a place along a gradient: Brightness Of turns
 * a color into one number, and a Ramp turns that number back into a color
 * from a palette the picture never had. Fire uses a ramp on a heat made from
 * noise; here the number comes from the picture itself, so its shapes and
 * shading survive in entirely new colors.
 */
export const gradientMapEffect: EffectDocument = {
  ...emptyEffectDocument('Gradient Scene'),
  description:
    'Repaints the picture in three colors, dark to light, keeping its light and shade.',
  // Dark eyes, a mid-blue face and a white smile reach all three colors; the blend sample sits in one narrow band of brightness.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'dark',
      name: 'dark',
      type: 'vec4',
      defaultValue: [0.15, 0.05, 0.35, 1],
      description: 'The color the darkest parts become.',
    },
    {
      id: 'middle',
      name: 'middle',
      type: 'vec4',
      defaultValue: [0.9, 0.3, 0.45, 1],
      description: 'The color the in-between parts become.',
    },
    {
      id: 'light',
      name: 'light',
      type: 'vec4',
      defaultValue: [1, 0.9, 0.55, 1],
      description: 'The color the brightest parts become.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 100,
      min: 0,
      max: 100,
      description:
        '0% leaves the picture alone, 100% repaints it fully in the new colors.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 520, y: 40},
      size: {width: 300, height: 280},
      note: [
        'Every color has a brightness, one number from 0 (black) to 1 (white). Brightness Of works it out.',
        'A Ramp does the opposite: it turns one number into a color, along a line of colors you choose. 0 gives the dark color, 1 the light one, and the middle color sits halfway.',
        'Put them together and every dark part of the picture becomes your dark color, every bright part your light color. The shapes and shading stay; only the colors change.',
      ].join('\n\n'),
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -560, y: 60},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -380, y: 60},
      note: 'Takes the color apart, to hand red, green and blue to Brightness Of and keep the alpha (W) for the end.',
    },
    {
      id: 'combine3-1',
      type: 'combine3',
      position: {x: -200, y: 60},
      note: 'Red, green and blue together, without the alpha.',
    },
    {
      id: 'luminance-1',
      type: 'luminance',
      position: {x: -20, y: 60},
      note: 'How bright this spot is, as one number from 0 to 1.',
    },
    {
      id: 'ramp-1',
      type: 'ramp',
      position: {x: -20, y: 200},
      params: {midpoint: 0.5},
      note: 'Turns that brightness into a color: dark at 0, middle at 0.5, light at 1, and blends in between.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 160, y: 340},
      note: 'Slides from the picture’s own color to the new one by the strength.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 180, y: 200},
      params: {b: 100},
      note: 'The strength as a fraction, for Mix. A percent is out of 100, so 100% is 1, all the way to the new colors.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 340, y: 340},
      note: 'Takes the new red, green and blue apart. The ramp’s colors have an alpha of their own, which is left behind here.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 520, y: 400},
      note: 'The new color with the picture’s own alpha, so see-through parts stay see-through.',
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
    edge({node: 'split-1', port: 'x'}, {node: 'combine3-1', port: 'x'}),
    edge({node: 'split-1', port: 'y'}, {node: 'combine3-1', port: 'y'}),
    edge({node: 'split-1', port: 'z'}, {node: 'combine3-1', port: 'z'}),
    edge(
      {node: 'combine3-1', port: 'out'},
      {node: 'luminance-1', port: 'color'},
    ),
    edge({node: 'luminance-1', port: 'out'}, {node: 'ramp-1', port: 't'}),
    edge(
      {node: parameterNodeId('dark'), port: GHOST_PORT},
      {node: 'ramp-1', port: 'low'},
    ),
    edge(
      {node: parameterNodeId('middle'), port: GHOST_PORT},
      {node: 'ramp-1', port: 'mid'},
    ),
    edge(
      {node: parameterNodeId('light'), port: GHOST_PORT},
      {node: 'ramp-1', port: 'high'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'ramp-1', port: 'out'}, {node: 'mix-1', port: 'b'}),
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge({node: 'mix-1', port: 'out'}, {node: 'split-2', port: 'in'}),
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
