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
 * Every color turned round the color wheel by the same angle.
 *
 * Teaches a color as a point in space that can be turned: the gray part of a
 * color stays where it is, and the colorful part is swung round the gray line
 * by Cosine and Sine, the same pair that turns any point round a circle.
 *
 * The gray part is measured with Brightness Of rather than a plain average,
 * which keeps a turned color about as bright as it was at the cost of an
 * exact turn.
 */
export const hueShiftEffect: EffectDocument = {
  ...emptyEffectDocument('Hue Shift'),
  description:
    'Turns every color round the color wheel, so red can become green or blue.',
  // A sprite has several colors at once, so the whole wheel is seen to turn.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'angle',
      name: 'angle',
      type: 'angle',
      defaultValue: 120,
      description:
        'How far round the color wheel to turn, in degrees. 120 turns red into green, 180 gives the opposite color, 360 is back where it started.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 460, y: 40},
      size: {width: 300, height: 300},
      note: [
        'Picture red, green and blue as three directions, like across, up and out. Every color is a point among them, and every gray lies on one line: equal amounts of all three.',
        'To change the hue, we turn each color round that gray line. Its gray part stays put and its colorful part swings round, so red goes to yellow, then green, then blue and back to red.',
        'Cosine and Sine of the angle say how far to swing, just as they would for a point going round a circle. The alpha is kept aside and put back untouched.',
      ].join('\n\n'),
    },
    {
      id: 'multiply-0',
      type: 'multiply',
      position: {x: -600, y: 60},
      params: {b: 0.0174533},
      note: 'Turns the angle from degrees into the units Cosine and Sine count in: one degree is about 0.0175 of them.',
    },
    {
      id: 'cosine-1',
      type: 'cosine',
      position: {x: -420, y: 0},
      note: 'How much of the color’s own colorfulness to keep. 1 at no turn, 0 a quarter of the way round, -1 halfway round.',
    },
    {
      id: 'sine-1',
      type: 'sine',
      position: {x: -420, y: 120},
      note: 'How much to swing toward the next color round the wheel. 0 at no turn, biggest a quarter of the way round.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -240, y: 120},
      params: {b: 0.57735},
      note: 'Scales the swing down to match the size of the color. 0.577 is one over the square root of 3, for the three colors.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -600, y: 300},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -420, y: 300},
      note: 'Takes the color apart: red, green and blue (X, Y, Z), and alpha (W) to put back at the end.',
    },
    {
      id: 'combine3-1',
      type: 'combine3',
      position: {x: -240, y: 260},
      note: 'The color without its alpha: red, green, blue.',
    },
    {
      id: 'combine3-2',
      type: 'combine3',
      position: {x: -240, y: 380},
      note: 'The same three numbers moved round one place: blue, red, green.',
    },
    {
      id: 'combine3-3',
      type: 'combine3',
      position: {x: -240, y: 500},
      note: 'Moved round the other way: green, blue, red.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -60, y: 440},
      note: 'One shuffle take away the other. The answer points from this color toward the next one round the wheel, and is zero for any gray.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 120, y: 440},
      note: 'How far to swing toward the next color, set by the angle.',
    },
    {
      id: 'saturate-1',
      type: 'saturate',
      position: {x: -60, y: 200},
      note: 'Keeps the gray part and scales the colorful part by the Cosine. Below 0 it flips each color to its opposite, which is what half a turn does.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: 120, y: 280},
      note: 'The kept part plus the swing: the color, turned round the wheel.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 300, y: 280},
      note: 'Takes the turned red, green and blue apart again.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 300, y: 440},
      note: 'Puts the turned color together with the picture’s own alpha, so see-through parts stay see-through.',
    },
  ],
  edges: [
    edge(
      {node: parameterNodeId('angle'), port: GHOST_PORT},
      {node: 'multiply-0', port: 'a'},
    ),
    edge({node: 'multiply-0', port: 'out'}, {node: 'cosine-1', port: 'x'}),
    edge({node: 'multiply-0', port: 'out'}, {node: 'sine-1', port: 'x'}),
    edge({node: 'sine-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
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
    edge({node: 'split-1', port: 'z'}, {node: 'combine3-2', port: 'x'}),
    edge({node: 'split-1', port: 'x'}, {node: 'combine3-2', port: 'y'}),
    edge({node: 'split-1', port: 'y'}, {node: 'combine3-2', port: 'z'}),
    edge({node: 'split-1', port: 'y'}, {node: 'combine3-3', port: 'x'}),
    edge({node: 'split-1', port: 'z'}, {node: 'combine3-3', port: 'y'}),
    edge({node: 'split-1', port: 'x'}, {node: 'combine3-3', port: 'z'}),
    edge({node: 'combine3-2', port: 'out'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'combine3-3', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    edge(
      {node: 'combine3-1', port: 'out'},
      {node: 'saturate-1', port: 'color'},
    ),
    edge({node: 'cosine-1', port: 'out'}, {node: 'saturate-1', port: 'amount'}),
    edge({node: 'saturate-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'split-2', port: 'in'}),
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
