import {edge, emptyEffectDocument} from '../model';
import {
  GHOST_PORT,
  INPUT_TEXTURE_NODE_ID,
  INPUT_TIME_NODE_ID,
  INPUT_UV_NODE_ID,
  OUTPUT_NODE_ID,
  parameterNodeId,
} from '../model/constants';
import type {EffectDocument} from '../model/types';

/**
 * A rainbow that runs across the picture, leaving its transparent parts as
 * they were.
 *
 * Teaches a hue as a number that wraps: where a spot is along a direction,
 * plus the clock, read as a hue, is a band of colour for each turn of the
 * wheel, and every band slides along together. The alpha is the picture's
 * own, handed to the rainbow before the two are blended, so the shape is
 * kept exactly.
 */
export const rainbowEffect: EffectDocument = {
  ...emptyEffectDocument('Rainbow'),
  description:
    'Runs a shimmering rainbow across the picture, keeping its shape.',
  // A rainbow over a shape with see-through edges shows that the edges stay put.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'speed',
      name: 'speed',
      type: 'int',
      defaultValue: 30,
      min: 0,
      max: 240,
      description:
        'How many times a minute each color comes round again. 0 holds them still.',
    },
    {
      id: 'direction',
      name: 'direction',
      type: 'angle',
      defaultValue: 45,
      description:
        'Which way the colors move, in degrees: 0 is to the right, 90 is down.',
    },
    {
      id: 'bands',
      name: 'bands',
      type: 'int',
      defaultValue: 1,
      min: 0,
      max: 6,
      description:
        'How many rainbows fit across the picture. 0 makes the whole picture one color, changing as one.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 60,
      min: 0,
      max: 100,
      description:
        'How much rainbow. 0% is the picture as it was, 100% is all rainbow.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 420, y: 40},
      size: {width: 300, height: 280},
      note: [
        'A rainbow is a hue that keeps going round: red, yellow, green, blue, purple, and back to red.',
        'Here the hue is worked out from WHERE a spot is along the direction you choose, so neighbouring spots get neighbouring colors and a band of rainbow appears. The clock slides every band along at once, the way the direction points.',
        'The picture keeps its own alpha: the rainbow is given it before the two are blended, so see-through parts stay see-through.',
      ].join('\n\n'),
    },
    {
      id: 'multiply-0',
      type: 'multiply',
      position: {x: -600, y: 60},
      params: {b: 0.0174533},
      note: 'Turns the direction from degrees into the units Rotate counts in: one degree is about 0.0175 of them.',
    },
    {
      id: 'rotate-1',
      type: 'rotate',
      position: {x: -420, y: 60},
      note: 'Turns each spot around the middle of the picture. After the turn, "across" points the way you chose.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -240, y: 60},
      note: 'Takes X, how far the spot is along the chosen direction. Spots in a line across it share an X, so each band of color is a straight stripe.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -60, y: 60},
      note: 'More bands squeezes more turns of the rainbow into the same distance.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: -60, y: 200},
      note: 'The clock times the speed: how far the rainbow has slid by now.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -240, y: 220},
      params: {b: 60},
      note: 'Times a minute into times a second, since the clock counts seconds. There are 60 seconds in a minute.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: 120, y: 120},
      note: 'How far everything has slid, take away where the spot is. As the clock goes on, each color is found further along, so the rainbow moves the way you chose. One whole number more is once round the rainbow.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: 120, y: 260},
      params: {b: 360},
      note: 'A hue is measured round a circle, 0 to 360, so one turn is 360. Past 360 it simply starts round again.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -240, y: 400},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -60, y: 400},
      note: 'Takes the picture’s alpha (W), how solid it is here, to give to the rainbow.',
    },
    {
      id: 'colorHsla-1',
      type: 'colorHsla',
      position: {x: 300, y: 300},
      params: {s: 1, l: 0.6},
      note: 'The rainbow color for this hue, full and bright, with the picture’s own alpha.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 300, y: 480},
      note: 'Blends the picture toward the rainbow by the strength. Both have the same alpha, so the blend keeps it.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 120, y: 480},
      params: {b: 100},
      note: 'The strength as a fraction, which is what Mix blends by. A percent is out of 100, so 100% is 1.',
    },
  ],
  edges: [
    edge(
      {node: parameterNodeId('direction'), port: GHOST_PORT},
      {node: 'multiply-0', port: 'a'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'rotate-1', port: 'uv'},
    ),
    edge({node: 'multiply-0', port: 'out'}, {node: 'rotate-1', port: 'angle'}),
    edge({node: 'rotate-1', port: 'out'}, {node: 'split-1', port: 'in'}),
    edge({node: 'split-1', port: 'x'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('bands'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-2', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'divide-2', port: 'a'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-3', port: 'a'}),
    edge({node: 'multiply-3', port: 'out'}, {node: 'colorHsla-1', port: 'h'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-2', port: 'in'}),
    edge({node: 'split-2', port: 'w'}, {node: 'colorHsla-1', port: 'a'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'colorHsla-1', port: 'out'}, {node: 'mix-1', port: 'b'}),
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
