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
 * Columns that rise and fall in turn, like a flag in the wind.
 *
 * Ripple's turned on its side, with every number handed to the learner: how
 * many waves, how fast they travel and how far they push are each a knob, so
 * the three parts of any wave can be turned one at a time and seen apart.
 */
export const waveEffect: EffectDocument = {
  ...emptyEffectDocument('Wave'),
  description:
    'Makes the picture ripple up and down along its width, like a flag in the wind.',
  // Straight edges show the sway; a soft picture would only blur.
  testTexture: 'checker',
  parameters: [
    {
      id: 'frequency',
      name: 'frequency',
      type: 'float',
      defaultValue: 8,
      min: 0,
      max: 40,
      description:
        'How many waves fit across the picture. Small is a slow billow, big is a fine flutter.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'float',
      defaultValue: 2,
      min: 0,
      max: 10,
      description: 'How fast the waves travel. 0 holds them still.',
    },
    {
      id: 'amount',
      name: 'amount',
      type: 'float',
      defaultValue: 0.01,
      min: 0,
      max: 0.05,
      description:
        'How far each column moves up or down, as a part of the height. Keep it small: 0.01 is already easy to see.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 300, y: -40},
      size: {width: 285, height: 245},
      note: [
        'A wave has three parts: how many there are, how fast they move and how big they are. Here each one is a knob.',
        'As in the Ripple, no color changes. Each column of the picture is read from a little above or below where it really is, and neighbouring columns by different amounts. The Ripple pushes rows sideways; this pushes columns up and down.',
        'Turn one knob at a time and watch which part of the wave it changes.',
      ].join('\n\n'),
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -160, y: 0},
      note: 'Takes X, how far across the spot is. Every spot in a column shares it, so a whole column moves together.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -160, y: 120},
      note: 'More frequency packs more waves into the same width.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 20, y: 120},
      note: 'The clock times the speed: how far the waves have travelled by now.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -160, y: 240},
      note: 'Adding the travel to the column makes the waves run across the picture as time passes.',
    },
    {
      id: 'sine-1',
      type: 'sine',
      position: {x: -160, y: 360},
      note: 'Turns that into a smooth swing between -1 and 1: up, back, down, back.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: -160, y: 470},
      note: 'Shrinks the swing to the amount you chose. A whole height of 1 would throw the column right off the picture.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: 40, y: 470},
      params: {x: 0},
      note: 'Makes the swing an up-and-down push. X is 0, so nothing moves sideways.',
    },
    {
      id: 'add-2',
      type: 'add',
      position: {x: 40, y: 600},
      note: 'Pushes each spot up or down by its column’s amount.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 40, y: 720},
      note: 'Reads the color at the pushed spot, so each column shows the picture shifted a little.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'split-1', port: 'in'},
    ),
    edge({node: 'split-1', port: 'x'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('frequency'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-2', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'multiply-2', port: 'b'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'sine-1', port: 'x'}),
    edge({node: 'sine-1', port: 'out'}, {node: 'multiply-3', port: 'a'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'multiply-3', port: 'b'},
    ),
    edge({node: 'multiply-3', port: 'out'}, {node: 'combine2-1', port: 'y'}),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'add-2', port: 'a'},
    ),
    edge({node: 'combine2-1', port: 'out'}, {node: 'add-2', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge({node: 'add-2', port: 'out'}, {node: 'sample-1', port: 'uv'}),
    edge(
      {node: 'sample-1', port: 'color'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
