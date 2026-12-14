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
 * A fizz of light and dark specks that changes every frame, like old film.
 *
 * Teaches that Random is only random once per question: the same spot always
 * gives the same answer, so to make it flicker the question has to change.
 * Floor turns the clock into a frame count that steps rather than slides, and
 * adding that count to the spot gives a fresh pattern each frame and a still
 * one between frames.
 *
 * The count is wrapped by Modulo before it is added. A frame count that grows
 * without end crowds out the UV's small fractions in a float, and the grain
 * would coarsen into blocks after a few minutes; 61 distinct frames repeat too
 * rarely to see.
 */
export const filmGrainEffect: EffectDocument = {
  ...emptyEffectDocument('Film Grain'),
  motion: 'moves',
  description:
    'Sprinkles flickering specks over the picture, like a scratchy old film.',
  // An even blend from dark to light shows the specks on every shade, and fills the frame so none of it is hidden.
  testTexture: 'gradient',
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 25,
      min: 0,
      max: 100,
      description:
        'How strong the specks are. 0% has none at all, 100% the strongest.',
    },
    {
      id: 'fps',
      name: 'fps',
      type: 'int',
      defaultValue: 12,
      min: 1,
      max: 60,
      description:
        'How many times a second the specks change. Old film is about 24.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 520, y: 40},
      size: {width: 300, height: 300},
      note: [
        'Random gives every spot a number between 0 and 1. But ask it about the same spot twice and it gives the same answer, so on its own the specks would sit still.',
        'To make them flicker we change the question. Floor turns the clock into a frame number: 0, then 1, then 2, a step each frame. Adding that to the spot asks Random something new each frame.',
        'Taking away 0.5 makes half the specks darken and half brighten. Only red, green and blue change, so see-through parts stay see-through.',
      ].join('\n\n'),
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -640, y: 60},
      note: 'The clock times the frames a second: how many frames have gone by, with a fraction left over.',
    },
    {
      id: 'floor-1',
      type: 'floor',
      position: {x: -460, y: 60},
      note: 'Drops the fraction, so the frame number jumps from one whole number to the next instead of sliding. The specks hold still for a frame, then change.',
    },
    {
      id: 'modulo-1',
      type: 'modulo',
      position: {x: -280, y: 60},
      params: {divisor: 61},
      note: 'Counts frames 0 to 60, then starts again. A number that grew forever would get too big to mix with the small spot numbers, and the specks would turn into blocks.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: -280, y: 200},
      note: 'The frame number in both X and Y, so it can be added to a spot.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -100, y: 200},
      note: 'The spot, moved by the frame number. Each frame, every spot asks Random a different question.',
    },
    {
      id: 'random-1',
      type: 'random',
      position: {x: 80, y: 200},
      note: 'A number between 0 and 1 for this spot on this frame. Spots right next to each other get very different numbers, which is what makes specks.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: 80, y: 340},
      params: {b: 0.5},
      note: 'Takes away 0.5, so the number runs from -0.5 to 0.5. Below 0 darkens a spot, above 0 lightens it.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 260, y: 340},
      note: 'Times the amount: how much this speck darkens or lightens.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 280, y: 200},
      params: {b: 100},
      note: 'The amount as a fraction. A percent is out of 100, so 25% is a quarter.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 260, y: 480},
      params: {w: 0},
      note: 'The speck in red, green and blue alike, so it is gray rather than colored. Its alpha is 0, so adding it leaves the picture’s alpha just as it was.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 80, y: 600},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'add-2',
      type: 'add',
      position: {x: 440, y: 600},
      note: 'Adds the speck to the picture.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('fps'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'floor-1', port: 'x'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'modulo-1', port: 'x'}),
    edge({node: 'modulo-1', port: 'out'}, {node: 'combine2-1', port: 'x'}),
    edge({node: 'modulo-1', port: 'out'}, {node: 'combine2-1', port: 'y'}),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'add-1', port: 'a'},
    ),
    edge({node: 'combine2-1', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'random-1', port: 'position'}),
    edge({node: 'random-1', port: 'out'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'combine4-1', port: 'z'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'add-2', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'add-2', port: 'b'}),
    edge(
      {node: 'add-2', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
