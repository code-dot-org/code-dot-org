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
 * many waves fit across, how many pass a spot each minute and how many pixels
 * they push are each a knob, so the three parts of any wave can be turned one
 * at a time and seen apart. The wave is counted in whole waves until the last
 * step, where it is turned into what Sine counts in.
 */
export const waveEffect: EffectDocument = {
  ...emptyEffectDocument('Wave'),
  motion: 'moves',
  description:
    'Makes the picture ripple up and down along its width, like a flag in the wind.',
  // Straight edges show the sway; a soft picture would only blur.
  testTexture: 'checker',
  parameters: [
    {
      id: 'frequency',
      name: 'frequency',
      type: 'int',
      defaultValue: 2,
      min: 0,
      max: 10,
      description:
        'How many waves fit across the picture. Small is a slow billow, big is a fine flutter.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'int',
      defaultValue: 20,
      min: 0,
      max: 100,
      description:
        'How many waves pass by each spot in a minute. 0 holds them still.',
    },
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 3,
      min: 0,
      max: 20,
      description:
        'How many pixels each column moves up or down at most. A few is already easy to see.',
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
        'As in the Ripple, no color changes. Each column of the picture is read from a little above or below where it really is, and neighboring columns by different amounts. The Ripple pushes rows sideways; this pushes columns up and down.',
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
      note: 'How many waves along this column is: X runs from 0 to 1 across the picture, so at the far side it is the frequency.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 20, y: 120},
      note: 'The clock, in seconds, times the speed, in waves a minute.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 20, y: 240},
      params: {b: 60},
      note: 'A minute is 60 seconds, so this is how many waves have gone by so far.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -160, y: 240},
      note: 'Adding the waves gone by to the column makes the waves run across the picture as time passes.',
    },
    {
      id: 'multiply-4',
      type: 'multiply',
      position: {x: -160, y: 360},
      params: {b: 6.2832},
      note: 'Sine goes through one whole wave every 6.28 or so, not every 1, so this turns waves into what Sine counts in.',
    },
    {
      id: 'sine-1',
      type: 'sine',
      position: {x: -160, y: 480},
      note: 'Turns that into a smooth swing between -1 and 1: up, back, down, back.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: -160, y: 600},
      note: 'Times the amount: the swing in pixels.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: 40, y: 600},
      params: {x: 0},
      note: 'Makes the swing an up-and-down push. X is 0, so nothing moves sideways.',
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: 220, y: 600},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'multiply-5',
      type: 'multiply',
      position: {x: 40, y: 720},
      note: 'The push back in UV, which is what Sample reads by.',
    },
    {
      id: 'add-2',
      type: 'add',
      position: {x: 40, y: 840},
      note: 'Pushes each spot up or down by its column’s amount.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 40, y: 960},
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
    edge({node: 'multiply-2', port: 'out'}, {node: 'divide-1', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'multiply-4', port: 'a'}),
    edge({node: 'multiply-4', port: 'out'}, {node: 'sine-1', port: 'x'}),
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
    edge({node: 'combine2-1', port: 'out'}, {node: 'multiply-5', port: 'a'}),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'multiply-5', port: 'b'}),
    edge({node: 'multiply-5', port: 'out'}, {node: 'add-2', port: 'b'}),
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
