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
 * Darkness everywhere but a circle of light, which a block can move.
 *
 * Teaches pixels as against UV: dividing the UV by Pixel Size counts in the
 * picture's own pixels, where a circle stays round on a picture that is not
 * square, and where a world effect's pixel is a world pixel, so an actor's x
 * and y are a center as they stand. The y is flipped because UV counts up and
 * the game counts down.
 */
export const spotlightEffect: EffectDocument = {
  ...emptyEffectDocument('Spotlight'),
  description:
    'Darkness everywhere except a circle of light. On the world, set its center to an actor’s x and y and the light follows it.',
  testTexture: 'checker',
  parameters: [
    {
      id: 'center',
      name: 'center',
      type: 'vec2',
      defaultValue: [36, 36],
      description:
        'Where the light is, in pixels from the top left, as the game counts x and y. On the world, an actor’s own x and y.',
    },
    {
      id: 'radius',
      name: 'radius',
      type: 'int',
      defaultValue: 24,
      min: 0,
      max: 400,
      description: 'How far the full light reaches from the center, in pixels.',
    },
    {
      id: 'softness',
      name: 'softness',
      type: 'int',
      defaultValue: 16,
      min: 1,
      max: 200,
      description:
        'How many pixels past the radius the light takes to fade to dark.',
    },
    {
      id: 'darkness',
      name: 'darkness',
      type: 'int',
      defaultValue: 85,
      min: 0,
      max: 100,
      description:
        'How dark it is outside the light, in percent. 100% is black.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 520, y: 40},
      size: {width: 300, height: 300},
      note: [
        'Vignette measured from the middle in UV. This measures from a center you choose, in pixels.',
        'UV runs 0 to 1 however wide the picture is, so a circle in UV is squashed on a picture that is not square. Dividing the UV by Pixel Size counts in pixels instead, and a circle in pixels stays round.',
        'On the world, a pixel is a world pixel, so an actor’s x and y are the center as they stand. Add the effect again each tick with the actor’s x and y and the light follows it.',
        'The game counts y down from the top; UV counts up from the bottom. The center’s y is turned round to match.',
      ].join('\n\n'),
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: -780, y: 60},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -600, y: 60},
      note: 'The spot counted in pixels from the bottom left rather than from 0 to 1.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -600, y: 220},
      note: '1 over a pixel’s size: the picture’s width and height in pixels.',
    },
    {
      id: 'split-size',
      type: 'split',
      position: {x: -420, y: 220},
      note: 'Takes the picture’s height (Y), to turn the center’s y round.',
    },
    {
      id: 'split-center',
      type: 'split',
      position: {x: -420, y: 380},
      note: 'Takes your center apart into its x and y.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -240, y: 300},
      note: 'The height take away your y: the same place, counted up from the bottom as UV counts.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: -60, y: 300},
      note: 'The center in the same pixels as the spot.',
    },
    {
      id: 'distance-1',
      type: 'distance',
      position: {x: 120, y: 120},
      note: 'How many pixels this spot is from the center of the light.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -60, y: 460},
      note: 'Where the fade ends: the radius and the softness together.',
    },
    {
      id: 'smoothstep-1',
      type: 'smoothstep',
      position: {x: 300, y: 120},
      note: '0 inside the radius, 1 past the fade, easing smoothly between.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: 300, y: 260},
      note: 'How much to darken here: the slope times the darkness.',
    },
    {
      id: 'subtract-2',
      type: 'subtract',
      position: {x: 300, y: 380},
      params: {a: 1},
      note: '1 take away the darkening: how much light is left here.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 480, y: 380},
      params: {w: 1},
      note: 'The same light for red, green and blue, and 1 for alpha, so the shape is kept.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 300, y: 520},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 480, y: 520},
      note: 'Darkens the color by the light that is left.',
    },
    {
      id: 'divide-3',
      type: 'divide',
      position: {x: 120, y: 260},
      params: {b: 100},
      note: 'The darkness as a fraction. A percent is out of 100, so 100% is 1: no light left at all.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-2', port: 'b'}),
    edge({node: 'divide-2', port: 'out'}, {node: 'split-size', port: 'in'}),
    edge(
      {node: parameterNodeId('center'), port: GHOST_PORT},
      {node: 'split-center', port: 'in'},
    ),
    edge({node: 'split-size', port: 'y'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'split-center', port: 'y'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'split-center', port: 'x'}, {node: 'combine2-1', port: 'x'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'combine2-1', port: 'y'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'distance-1', port: 'a'}),
    edge({node: 'combine2-1', port: 'out'}, {node: 'distance-1', port: 'b'}),
    edge(
      {node: parameterNodeId('radius'), port: GHOST_PORT},
      {node: 'add-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('softness'), port: GHOST_PORT},
      {node: 'add-1', port: 'b'},
    ),
    edge(
      {node: parameterNodeId('radius'), port: GHOST_PORT},
      {node: 'smoothstep-1', port: 'edge0'},
    ),
    edge({node: 'add-1', port: 'out'}, {node: 'smoothstep-1', port: 'edge1'}),
    edge({node: 'distance-1', port: 'out'}, {node: 'smoothstep-1', port: 'x'}),
    edge({node: 'smoothstep-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('darkness'), port: GHOST_PORT},
      {node: 'divide-3', port: 'a'},
    ),
    edge({node: 'divide-3', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'subtract-2', port: 'b'}),
    edge({node: 'subtract-2', port: 'out'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'subtract-2', port: 'out'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'subtract-2', port: 'out'}, {node: 'combine4-1', port: 'z'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'multiply-2', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    edge(
      {node: 'multiply-2', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
