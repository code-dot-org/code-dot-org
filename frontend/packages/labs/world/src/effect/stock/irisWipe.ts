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
 * A circle that closes on the middle, or opens from it: a transition.
 *
 * Teaches a progress number: Effect Time over the seconds, held between 0 and
 * 1, is how far through the transition it is, and Mix turns that into how
 * open the circle is between two percent knobs. Swapping the knobs runs it backward.
 * The circle is measured in pixels, as Spotlight's is, so it stays round.
 */
export const irisWipeEffect: EffectDocument = {
  ...emptyEffectDocument('Iris Wipe'),
  description:
    'Closes the picture down to a circle around its center, like the end of an old cartoon. Swap from and to and it opens instead. Made for the screen, between levels.',
  testTexture: 'checker',
  // Partly closed: its first frame is the picture untouched.
  stillTime: 0.6,
  oneShot: {seconds: {parameter: 'seconds'}},
  parameters: [
    {
      id: 'seconds',
      name: 'seconds',
      type: 'float',
      defaultValue: 1,
      min: 0.1,
      max: 5,
      description: 'How many seconds the circle takes to close.',
    },
    {
      id: 'from',
      name: 'from',
      type: 'int',
      defaultValue: 100,
      min: 0,
      max: 100,
      description:
        'How open the circle is at the start. 100% shows everything, 0% shows nothing.',
    },
    {
      id: 'to',
      name: 'to',
      type: 'int',
      defaultValue: 0,
      min: 0,
      max: 100,
      description:
        'How open the circle is once the seconds are up, in percent.',
    },
    {
      id: 'color',
      name: 'color',
      type: 'vec4',
      defaultValue: [0, 0, 0, 1],
      description: 'The color outside the circle.',
    },
    {
      id: 'center',
      name: 'center',
      type: 'actor',
      defaultValue: [0.5, 0.5],
      description:
        'What the circle closes on: an actor, followed as it moves. With none, the middle.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 520, y: 40},
      size: {width: 300, height: 300},
      note: [
        'A transition runs from start to finish once. The number that says how far it has got is its progress: 0 at the start, 1 at the end.',
        'Effect Time divided by the seconds is that number, and Clamp holds it at 1 once the time is up, so the circle stays shut.',
        'Mix turns progress into how open the circle is, from one knob to the other, in percent. Divide by 100 makes that a fraction of the way to a corner. Swap the knobs and the same effect opens the circle instead.',
        'The circle is measured in pixels, as in Spotlight, so it stays round on a screen that is wider than it is tall.',
      ].join('\n\n'),
    },
    {
      id: 'divide-time',
      type: 'divide',
      position: {x: -600, y: 60},
      note: 'Seconds since the effect was added, over the seconds it takes: 0 at the start, 1 when it is done, and more after.',
    },
    {
      id: 'clamp-1',
      type: 'clamp',
      position: {x: -420, y: 60},
      params: {min: 0, max: 1},
      note: 'Holds the progress at 1 once the time is up.',
    },
    {
      id: 'mix-open',
      type: 'mix',
      position: {x: -240, y: 60},
      note: 'How open the circle is now, in percent: from, sliding to to, by the progress.',
    },
    {
      id: 'divide-3',
      type: 'divide',
      position: {x: -240, y: 180},
      params: {b: 100},
      note: 'The percent as a fraction: out of 100, so 100% is 1, the whole way to a corner.',
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: -780, y: 260},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -600, y: 260},
      note: 'The spot counted in pixels.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -600, y: 400},
      note: 'The center counted in pixels.',
    },
    {
      id: 'size-1',
      type: 'divide',
      position: {x: -600, y: 520},
      params: {a: 1},
      note: 'The picture’s width and height in pixels.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -420, y: 520},
      note: 'How far the center is from the right and bottom edges.',
    },
    {
      id: 'maximum-1',
      type: 'maximum',
      position: {x: -420, y: 400},
      note: 'The farther of each pair of edges: the way to the farthest corner.',
    },
    {
      id: 'length-1',
      type: 'length',
      position: {x: -240, y: 440},
      note: 'How far the farthest corner is from the center. A circle this big shows the whole picture.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -60, y: 200},
      note: 'The circle’s radius in pixels: how open it is, times the distance to a corner.',
    },
    {
      id: 'distance-1',
      type: 'distance',
      position: {x: -240, y: 300},
      note: 'How many pixels this spot is from the middle.',
    },
    {
      id: 'step-1',
      type: 'step',
      position: {x: 120, y: 260},
      note: '1 if this spot is inside the circle, 0 if it is outside.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 120, y: 420},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 300, y: 340},
      note: 'Your color outside the circle, the picture inside it.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_EFFECT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'divide-time', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('seconds'), port: GHOST_PORT},
      {node: 'divide-time', port: 'b'},
    ),
    edge({node: 'divide-time', port: 'out'}, {node: 'clamp-1', port: 'value'}),
    edge(
      {node: parameterNodeId('from'), port: GHOST_PORT},
      {node: 'mix-open', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('to'), port: GHOST_PORT},
      {node: 'mix-open', port: 'b'},
    ),
    edge({node: 'clamp-1', port: 'out'}, {node: 'mix-open', port: 'amount'}),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge(
      {node: parameterNodeId('center'), port: GHOST_PORT},
      {node: 'divide-2', port: 'a'},
    ),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-2', port: 'b'}),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'size-1', port: 'b'}),
    edge({node: 'size-1', port: 'out'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'divide-2', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'divide-2', port: 'out'}, {node: 'maximum-1', port: 'a'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'maximum-1', port: 'b'}),
    edge({node: 'maximum-1', port: 'out'}, {node: 'length-1', port: 'in'}),
    edge({node: 'mix-open', port: 'out'}, {node: 'divide-3', port: 'a'}),
    edge({node: 'divide-3', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge({node: 'length-1', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'distance-1', port: 'a'}),
    edge({node: 'divide-2', port: 'out'}, {node: 'distance-1', port: 'b'}),
    edge({node: 'distance-1', port: 'out'}, {node: 'step-1', port: 'edge'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'step-1', port: 'x'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'mix-1', port: 'a'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'b'}),
    edge({node: 'step-1', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
