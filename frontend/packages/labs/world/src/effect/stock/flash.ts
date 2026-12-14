import {edge, emptyEffectDocument} from '../model';
import {
  GHOST_PORT,
  INPUT_EFFECT_TIME_NODE_ID,
  INPUT_TEXTURE_NODE_ID,
  INPUT_UV_NODE_ID,
  OUTPUT_NODE_ID,
  parameterNodeId,
} from '../model/constants';
import type {EffectDocument} from '../model/types';

/**
 * The hit flash: a sprite turns one color and fades back to itself.
 *
 * Teaches a clock that starts when the effect is added rather than one that
 * has always been running. Remapped from 1 down to 0 over a few tenths of a
 * second and held there by Clamp, it is a one-shot fade, and adding the effect
 * again starts it over.
 */
export const flashEffect: EffectDocument = {
  ...emptyEffectDocument('Flash'),
  motion: 'flashes',
  description:
    'Flashes something a color for a moment, as when it gets hit, then fades back.',
  // The flash keeps the sprite's outline, which only a shape with see-through edges shows.
  testTexture: 'sprite',
  oneShot: {seconds: {parameter: 'seconds'}},
  parameters: [
    {
      id: 'color',
      name: 'color',
      type: 'vec4',
      defaultValue: [1, 1, 1, 1],
      description:
        'The color it flashes. Its alpha sets how strong the flash is at the start.',
    },
    {
      id: 'seconds',
      name: 'seconds',
      type: 'float',
      defaultValue: 0.3,
      min: 0.05,
      max: 3,
      description: 'How many seconds the flash takes to fade away.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 420, y: 40},
      size: {width: 300, height: 260},
      note: [
        'A flash shows that something got hit. It turns all one color, then fades back to itself.',
        'This uses Effect Time, a clock that starts at 0 the moment the effect is added. So adding the effect again flashes again.',
        'Remap turns the clock into a fade, from 1 at the start to 0 once the seconds are up. Clamp stops it there, so the flash ends instead of going on below 0.',
      ].join('\n\n'),
    },
    {
      id: 'remap-1',
      type: 'remap',
      position: {x: -420, y: 60},
      params: {fromMin: 0, toMin: 1, toMax: 0},
      note: 'Turns seconds since the effect was added into how strong the flash is: 1 at the start, 0 once the seconds are up. After that it would go below 0.',
    },
    {
      id: 'clamp-1',
      type: 'clamp',
      position: {x: -240, y: 60},
      params: {min: 0, max: 1},
      note: 'Holds the fade between 0 and 1, so once it reaches 0 it stays there and the picture is itself again.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -420, y: 220},
      note: 'Takes your color apart: its red, green and blue for the flash, and its alpha for how strong the flash is.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -60, y: 100},
      note: 'Scales the fade by your color’s alpha. A see-through color gives a fainter flash.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -420, y: 400},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -240, y: 400},
      note: 'Takes the picture’s own alpha (W), how solid it is here.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: -60, y: 300},
      note: 'Your color, with the picture’s own alpha. The flash fills the shape and nothing around it.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 120, y: 400},
      note: 'Blends the picture toward your color by how strong the flash is right now. At 1 it is all color; at 0 it is the picture.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_EFFECT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'remap-1', port: 'value'},
    ),
    edge(
      {node: parameterNodeId('seconds'), port: GHOST_PORT},
      {node: 'remap-1', port: 'fromMax'},
    ),
    edge({node: 'remap-1', port: 'out'}, {node: 'clamp-1', port: 'value'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'split-1', port: 'in'},
    ),
    edge({node: 'clamp-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge({node: 'split-1', port: 'w'}, {node: 'multiply-1', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-2', port: 'in'}),
    edge({node: 'split-1', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-1', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-1', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'split-2', port: 'w'}, {node: 'combine4-1', port: 'w'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'mix-1', port: 'b'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
