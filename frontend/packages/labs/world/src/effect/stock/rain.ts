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

/** Pixels in one stretch of a column, which holds one drop or none. */
const SLOT = 48;

/**
 * Streaks of rain falling over the picture.
 *
 * Halftone gave each square of a grid a shape; this makes the grid's cells
 * one pixel wide and `SLOT` tall, slides them down with the clock, and lets
 * Random decide which of them hold a drop. A second Random per column starts
 * each column's slots at a different height, so the drops do not fall in
 * rows. Counted in pixels, so on the world the rain belongs to the scene and
 * scrolls with it.
 */
export const rainEffect: EffectDocument = {
  ...emptyEffectDocument('Rain'),
  motion: 'moves',
  description:
    'Draws streaks of rain falling over the picture, slanted by the wind. On the world it falls over the whole scene.',
  testTexture: 'gradient',
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 3,
      min: 0,
      max: 30,
      description:
        'How heavy the rain is: the chance, in percent, that each stretch of each column of pixels holds a drop. 3% is a drizzle.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'int',
      defaultValue: 240,
      min: 0,
      max: 1000,
      description: 'How many pixels a second the rain falls.',
    },
    {
      id: 'length',
      name: 'length',
      type: 'int',
      defaultValue: 14,
      min: 1,
      max: 40,
      description:
        'How many pixels long each streak is, from its head up its fading tail.',
    },
    {
      id: 'wind',
      name: 'wind',
      type: 'int',
      defaultValue: 25,
      min: -100,
      max: 100,
      description:
        'How far the rain slants, in percent: how many pixels sideways for each 100 down. Below 0 it blows to the left.',
    },
    {
      id: 'color',
      name: 'color',
      type: 'vec4',
      defaultValue: [0.75, 0.85, 1, 0.7],
      description:
        'The rain’s color. Its opacity is how solid the streaks are.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 760, y: -60},
      size: {width: 300, height: 320},
      note: [
        'Every column of pixels is cut into stretches 48 pixels tall, and Random decides, stretch by stretch, whether one holds a drop. Amount is the chance it does, in percent.',
        'The stretches slide down as the clock runs, so the drops fall. Each column starts its stretches at its own height, from another Random, so the drops do not fall in rows.',
        'A drop is brightest at the bottom of its stretch, its head, and fades up its length, its tail.',
        'The wind leans the columns: the higher a spot, the further across it reads its column from.',
      ].join('\n\n'),
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: -900, y: 60},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -720, y: 60},
      note: 'The spot counted in pixels, so a column is one pixel wide on any picture.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -540, y: 60},
      note: 'Takes the spot’s X and Y apart.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -360, y: 0},
      note: 'The height times the wind: how far across the rain has blown by this height.',
    },
    {
      id: 'divide-4',
      type: 'divide',
      position: {x: -360, y: -130},
      params: {b: 100},
      note: 'The wind as pixels sideways for each pixel down. A percent is out of 100, so 25% is a quarter of a pixel.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -180, y: 0},
      note: 'Where across the rain at this spot started from. Spots on one slanted line share it.',
    },
    {
      id: 'floor-1',
      type: 'floor',
      position: {x: 0, y: 0},
      note: 'Rounds down to a whole pixel: which column of rain this spot is in.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: 180, y: 0},
      params: {y: 0.5},
      note: 'The column as a place for Random to read. Half a row off any cell, so it does not read what a cell does.',
    },
    {
      id: 'random-1',
      type: 'random',
      position: {x: 360, y: 0},
      note: 'One number for the whole column, which says where its stretches start.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 360, y: 120},
      params: {b: SLOT},
      note: 'That number in pixels, up to one stretch.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: -360, y: 260},
      note: 'The clock times the speed: how far the rain has fallen by now.',
    },
    {
      id: 'add-2',
      type: 'add',
      position: {x: -180, y: 200},
      note: 'The height plus the fall. Reading from higher up as time passes moves what is drawn down.',
    },
    {
      id: 'add-3',
      type: 'add',
      position: {x: 0, y: 200},
      note: 'Plus the column’s own start, so neighboring columns are out of step.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: 180, y: 200},
      params: {b: SLOT},
      note: 'Counted in stretches instead of pixels.',
    },
    {
      id: 'floor-2',
      type: 'floor',
      position: {x: 360, y: 260},
      note: 'Which stretch of its column this spot is in.',
    },
    {
      id: 'fract-1',
      type: 'fract',
      position: {x: 360, y: 380},
      note: 'How far up its stretch this spot is, 0 at the bottom to 1 at the top.',
    },
    {
      id: 'combine2-2',
      type: 'combine2',
      position: {x: 540, y: 200},
      note: 'The column and the stretch: this one cell of the grid.',
    },
    {
      id: 'random-2',
      type: 'random',
      position: {x: 540, y: 320},
      note: 'One number for the cell, the same for every spot in it.',
    },
    {
      id: 'step-1',
      type: 'step',
      position: {x: 720, y: 320},
      note: '1 if that number is under the chance: this cell holds a drop.',
    },
    {
      id: 'divide-3',
      type: 'divide',
      position: {x: 900, y: 290},
      params: {b: 100},
      note: 'The amount as a chance from 0 to 1, as Random gives. A percent is out of 100, so 3% is 0.03: three cells in a hundred.',
    },
    {
      id: 'multiply-4',
      type: 'multiply',
      position: {x: 360, y: 500},
      params: {b: SLOT},
      note: 'How many pixels above the bottom of its stretch this spot is.',
    },
    {
      id: 'smoothstep-1',
      type: 'smoothstep',
      position: {x: 540, y: 500},
      params: {edge0: 0},
      note: 'Eases from 0 at the drop’s head to 1 a length above it.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: 720, y: 500},
      params: {a: 1},
      note: '1 take away that: solid at the head, fading up the tail, nothing past it.',
    },
    {
      id: 'multiply-5',
      type: 'multiply',
      position: {x: 900, y: 420},
      note: 'The streak, only where the cell holds a drop.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 540, y: 660},
      note: 'Takes the rain’s color apart into its color and its alpha.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 720, y: 660},
      params: {w: 1},
      note: 'The rain’s color, solid, to mix toward.',
    },
    {
      id: 'multiply-6',
      type: 'multiply',
      position: {x: 900, y: 540},
      note: 'The streak times the rain’s alpha: how far each spot turns to the rain.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 720, y: 780},
      note: 'Reads the picture where it is, behind the rain.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 900, y: 700},
      note: 'The picture, turned toward the rain where a streak is.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'split-1', port: 'in'}),
    edge({node: 'split-1', port: 'y'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('wind'), port: GHOST_PORT},
      {node: 'divide-4', port: 'a'},
    ),
    edge({node: 'divide-4', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'split-1', port: 'x'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'floor-1', port: 'x'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'combine2-1', port: 'x'}),
    edge(
      {node: 'combine2-1', port: 'out'},
      {node: 'random-1', port: 'position'},
    ),
    edge({node: 'random-1', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-3', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'multiply-3', port: 'b'},
    ),
    edge({node: 'split-1', port: 'y'}, {node: 'add-2', port: 'a'}),
    edge({node: 'multiply-3', port: 'out'}, {node: 'add-2', port: 'b'}),
    edge({node: 'add-2', port: 'out'}, {node: 'add-3', port: 'a'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'add-3', port: 'b'}),
    edge({node: 'add-3', port: 'out'}, {node: 'divide-2', port: 'a'}),
    edge({node: 'divide-2', port: 'out'}, {node: 'floor-2', port: 'x'}),
    edge({node: 'divide-2', port: 'out'}, {node: 'fract-1', port: 'x'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'combine2-2', port: 'x'}),
    edge({node: 'floor-2', port: 'out'}, {node: 'combine2-2', port: 'y'}),
    edge(
      {node: 'combine2-2', port: 'out'},
      {node: 'random-2', port: 'position'},
    ),
    edge({node: 'random-2', port: 'out'}, {node: 'step-1', port: 'edge'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'divide-3', port: 'a'},
    ),
    edge({node: 'divide-3', port: 'out'}, {node: 'step-1', port: 'x'}),
    edge({node: 'fract-1', port: 'out'}, {node: 'multiply-4', port: 'a'}),
    edge(
      {node: parameterNodeId('length'), port: GHOST_PORT},
      {node: 'smoothstep-1', port: 'edge1'},
    ),
    edge({node: 'multiply-4', port: 'out'}, {node: 'smoothstep-1', port: 'x'}),
    edge({node: 'smoothstep-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-5', port: 'a'}),
    edge({node: 'step-1', port: 'out'}, {node: 'multiply-5', port: 'b'}),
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
