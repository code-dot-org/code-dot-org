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

/** Pixels across one square of the grid, which holds one flake or none. */
const CELL = 24;

/**
 * Snowflakes drifting down over the picture.
 *
 * Halftone's cells again, put to Rain's use: the grid slides down with the
 * clock, and each square holds one round flake or none. Three Randoms of the
 * square give the flake its place across, its place up and whether it is
 * there. A sine of the height sways the grid sideways, so a flake wanders as
 * it falls. Counted in pixels, so on the world the snow belongs to the map.
 */
export const snowEffect: EffectDocument = {
  ...emptyEffectDocument('Snow'),
  description:
    'Draws snowflakes drifting down over the picture, swaying as they fall. On the world it falls over the whole map.',
  testTexture: 'gradient',
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 50,
      min: 0,
      max: 100,
      description:
        'How heavy the snow is: the chance, in percent, that each square of a 24-pixel grid holds a flake.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'int',
      defaultValue: 30,
      min: 0,
      max: 200,
      description: 'How many pixels a second the snow falls.',
    },
    {
      id: 'size',
      name: 'size',
      type: 'float',
      defaultValue: 1.5,
      min: 0.5,
      max: 4,
      description: 'How many pixels from its middle to its edge each flake is.',
    },
    {
      id: 'sway',
      name: 'sway',
      type: 'int',
      defaultValue: 6,
      min: 0,
      max: 24,
      description: 'How many pixels a flake wanders to each side as it falls.',
    },
    {
      id: 'color',
      name: 'color',
      type: 'vec4',
      defaultValue: [1, 1, 1, 0.9],
      description: 'The snow’s color. Its opacity is how solid the flakes are.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 1100, y: -120},
      size: {width: 300, height: 320},
      note: [
        'The picture is cut into squares 24 pixels across, as Halftone cuts it, and each square may hold one flake.',
        'Random, read three times at the square, says where across the flake is, where up, and whether there is one at all. Every spot in the square reads the same three numbers, so they agree on the flake.',
        'The squares slide down as the clock runs, so the flakes fall. How far they slide sideways follows a sine of the height, so a flake drifts one way and back as it comes down.',
      ].join('\n\n'),
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: -900, y: 78},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -720, y: 78},
      note: 'The spot counted in pixels, so the flakes are round on any picture.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -540, y: 260},
      note: 'Takes the spot’s height.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -360, y: 260},
      params: {b: 20},
      note: 'The height over 20, so a flake swings out and back about once in every 125 pixels it falls.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -180, y: 260},
      note: 'Plus the clock, so the swaying moves too.',
    },
    {
      id: 'sine-1',
      type: 'sine',
      position: {x: 0, y: 260},
      note: 'A swing from -1 to 1 for this height.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: 180, y: 260},
      note: 'Times the sway: how many pixels sideways the squares slide at this height.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 180, y: 416},
      note: 'The clock times the speed: how far the snow has fallen by now.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: 360, y: 338},
      note: 'The sideways slide and the fall, as one move.',
    },
    {
      id: 'add-2',
      type: 'add',
      position: {x: -540, y: 78},
      note: 'Reads the grid from higher up as time passes, so what it draws comes down.',
    },
    {
      id: 'divide-3',
      type: 'divide',
      position: {x: -360, y: 78},
      params: {b: CELL},
      note: 'Counted in squares instead of pixels.',
    },
    {
      id: 'floor-1',
      type: 'floor',
      position: {x: -180, y: 0},
      note: 'Which square this spot is in.',
    },
    {
      id: 'fract-1',
      type: 'fract',
      position: {x: -180, y: 130},
      note: 'Where in its square this spot is, 0 to 1 each way.',
    },
    {
      id: 'random-1',
      type: 'random',
      position: {x: 0, y: -130},
      note: 'The square’s first number: where across it the flake is.',
    },
    {
      id: 'add-3',
      type: 'add',
      position: {x: 0, y: 0},
      params: {b: 0.5},
      note: 'Half a square off, so Random gives the square a second number of its own.',
    },
    {
      id: 'random-2',
      type: 'random',
      position: {x: 180, y: 0},
      note: 'The second number: where up the square the flake is.',
    },
    {
      id: 'add-4',
      type: 'add',
      position: {x: 0, y: 130},
      params: {b: 0.25},
      note: 'A quarter off, for a third number.',
    },
    {
      id: 'random-3',
      type: 'random',
      position: {x: 180, y: 130},
      note: 'The third number: whether the square has a flake.',
    },
    {
      id: 'combine2-2',
      type: 'combine2',
      position: {x: 360, y: -130},
      note: 'The first two numbers as a place in the square.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: 540, y: -130},
      params: {b: 0.6},
      note: 'Squeezed toward the middle…',
    },
    {
      id: 'add-5',
      type: 'add',
      position: {x: 540, y: 0},
      params: {b: 0.2},
      note: '…to between 0.2 and 0.8 of the way, so a flake is never cut off by its square’s edge.',
    },
    {
      id: 'distance-1',
      type: 'distance',
      position: {x: 540, y: 156},
      note: 'How far this spot is from the flake, in squares.',
    },
    {
      id: 'multiply-4',
      type: 'multiply',
      position: {x: 540, y: 312},
      params: {b: CELL},
      note: 'The same in pixels.',
    },
    {
      id: 'step-1',
      type: 'step',
      position: {x: 720, y: 312},
      note: '1 if this spot is within the size of the flake’s middle.',
    },
    {
      id: 'step-2',
      type: 'step',
      position: {x: 360, y: 156},
      note: '1 if the third number is under that fraction: this square has a flake.',
    },
    {
      id: 'multiply-5',
      type: 'multiply',
      position: {x: 900, y: 312},
      note: 'The flake, only in a square that has one.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 540, y: 546},
      note: 'Takes the snow’s color apart into its color and its alpha.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 720, y: 546},
      params: {w: 1},
      note: 'The snow’s color, solid, to mix toward.',
    },
    {
      id: 'multiply-6',
      type: 'multiply',
      position: {x: 900, y: 468},
      note: 'The flake times the snow’s alpha: how far each spot turns to the snow.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 720, y: 728},
      note: 'Reads the picture where it is, behind the snow.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 900, y: 650},
      note: 'The picture, turned toward the snow where a flake is.',
    },
    {
      id: 'divide-4',
      type: 'divide',
      position: {x: 180, y: -260},
      params: {b: 100},
      note: 'The amount as a fraction, which is how Random counts chances. A percent is out of 100, so 50% is a half: every other square, about.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'split-1', port: 'in'}),
    edge({node: 'split-1', port: 'y'}, {node: 'divide-2', port: 'a'}),
    edge({node: 'divide-2', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'add-1', port: 'b'},
    ),
    edge({node: 'add-1', port: 'out'}, {node: 'sine-1', port: 'x'}),
    edge({node: 'sine-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('sway'), port: GHOST_PORT},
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
    edge({node: 'multiply-1', port: 'out'}, {node: 'combine2-1', port: 'x'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'combine2-1', port: 'y'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'add-2', port: 'a'}),
    edge({node: 'combine2-1', port: 'out'}, {node: 'add-2', port: 'b'}),
    edge({node: 'add-2', port: 'out'}, {node: 'divide-3', port: 'a'}),
    edge({node: 'divide-3', port: 'out'}, {node: 'floor-1', port: 'x'}),
    edge({node: 'divide-3', port: 'out'}, {node: 'fract-1', port: 'x'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'random-1', port: 'position'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'add-3', port: 'a'}),
    edge({node: 'add-3', port: 'out'}, {node: 'random-2', port: 'position'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'add-4', port: 'a'}),
    edge({node: 'add-4', port: 'out'}, {node: 'random-3', port: 'position'}),
    edge({node: 'random-1', port: 'out'}, {node: 'combine2-2', port: 'x'}),
    edge({node: 'random-2', port: 'out'}, {node: 'combine2-2', port: 'y'}),
    edge({node: 'combine2-2', port: 'out'}, {node: 'multiply-3', port: 'a'}),
    edge({node: 'multiply-3', port: 'out'}, {node: 'add-5', port: 'a'}),
    edge({node: 'fract-1', port: 'out'}, {node: 'distance-1', port: 'a'}),
    edge({node: 'add-5', port: 'out'}, {node: 'distance-1', port: 'b'}),
    edge({node: 'distance-1', port: 'out'}, {node: 'multiply-4', port: 'a'}),
    edge({node: 'multiply-4', port: 'out'}, {node: 'step-1', port: 'edge'}),
    edge(
      {node: parameterNodeId('size'), port: GHOST_PORT},
      {node: 'step-1', port: 'x'},
    ),
    edge({node: 'random-3', port: 'out'}, {node: 'step-2', port: 'edge'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'divide-4', port: 'a'},
    ),
    edge({node: 'divide-4', port: 'out'}, {node: 'step-2', port: 'x'}),
    edge({node: 'step-1', port: 'out'}, {node: 'multiply-5', port: 'a'}),
    edge({node: 'step-2', port: 'out'}, {node: 'multiply-5', port: 'b'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'split-2', port: 'in'},
    ),
    edge({node: 'split-2', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-2', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-2', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'multiply-5', port: 'out'}, {node: 'multiply-6', port: 'a'}),
    edge({node: 'split-2', port: 'w'}, {node: 'multiply-6', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'mix-1', port: 'b'}),
    edge({node: 'multiply-6', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
