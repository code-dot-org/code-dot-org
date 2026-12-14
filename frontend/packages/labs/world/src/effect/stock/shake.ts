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
 * The whole picture jolted a few pixels this way and that, like something
 * that has just been hit.
 *
 * Teaches holding a random number still: Floor of the clock times the speed
 * is a whole number that stays put for a moment, then jumps by one. Handed to
 * Random it gives a new, unrelated number at each jump and the same one in
 * between, so the picture jerks rather than slides. The two directions use
 * different rows of Random so they do not move in step.
 *
 * Step against the speed turns the jump off at a speed of 0, where Random of
 * the one step there would otherwise hold the picture off its place.
 */
export const shakeEffect: EffectDocument = {
  ...emptyEffectDocument('Shake'),
  motion: 'moves',
  description:
    'Jolts the picture side to side and up and down, as if it had been hit.',
  // A shape with see-through space round it shows the jolt; a full picture would only change at its edges.
  testTexture: 'sprite',
  // The picture moves up to the largest amount past its own edge.
  padding: 10,
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 3,
      min: 0,
      max: 10,
      description: 'How far the picture can jump, in pixels. 0 keeps it still.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'int',
      defaultValue: 20,
      min: 0,
      max: 60,
      description:
        'How many times a second the picture jumps somewhere new. 0 keeps it still.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 300},
      note: [
        'A shake is the whole picture jumping to a new place, many times a second.',
        'Floor rounds the clock down to a whole number, so it stays the same for a moment and then jumps by one. Random turns each whole number into a new number that looks random, so each jump lands somewhere different.',
        'Two Randoms give one number for across and one for down. The picture is then read from that many pixels away.',
      ].join('\n\n'),
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -600, y: 60},
      note: 'The clock times the speed: how many jumps have happened so far, with a part after the decimal point.',
    },
    {
      id: 'floor-1',
      type: 'floor',
      position: {x: -420, y: 60},
      note: 'Rounds down to a whole number. It stays the same until the next jump, which is what holds the picture still in between.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: -240, y: 0},
      params: {y: 0},
      note: 'Puts the jump number with a 0, to ask Random for the number going across.',
    },
    {
      id: 'combine2-2',
      type: 'combine2',
      position: {x: -240, y: 140},
      params: {y: 1},
      note: 'The same jump number with a 1 instead, so Random gives a different number for going down.',
    },
    {
      id: 'random-1',
      type: 'random',
      position: {x: -60, y: 0},
      note: 'A number between 0 and 1 that looks random. The same jump always gives the same number, and the next jump a quite different one.',
    },
    {
      id: 'random-2',
      type: 'random',
      position: {x: -60, y: 140},
      note: 'Another one, for going down.',
    },
    {
      id: 'combine2-3',
      type: 'combine2',
      position: {x: 120, y: 60},
      note: 'Puts the two together: how far across and how far down.',
    },
    {
      id: 'remap-1',
      type: 'remap',
      position: {x: 120, y: 200},
      params: {fromMin: 0, fromMax: 1, toMin: -1, toMax: 1},
      note: 'Stretches 0 to 1 into -1 to 1, so the picture can jump left as well as right, and up as well as down.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 300, y: 200},
      note: 'Times the amount: how many pixels to jump this time.',
    },
    {
      id: 'step-1',
      type: 'step',
      position: {x: 120, y: 60},
      params: {edge: 0.001},
      note: '1 while the speed is above 0, and 0 when it is 0: whether to shake at all.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: 300, y: 60},
      note: 'The amount, or none when the speed is 0. Without this, a stopped shake would hold the picture at its last jump.',
    },
    {
      id: 'sampleNearby-1',
      type: 'sampleNearby',
      position: {x: 300, y: 360},
      note: 'Reads the color that many pixels away. Every spot moves by the same amount, so the whole picture jumps together.',
    },
  ],
  edges: [
    // A whole number that goes up by one at every jump.
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'floor-1', port: 'x'}),
    // Two random numbers for it, one across and one down.
    edge({node: 'floor-1', port: 'out'}, {node: 'combine2-1', port: 'x'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'combine2-2', port: 'x'}),
    edge(
      {node: 'combine2-1', port: 'out'},
      {node: 'random-1', port: 'position'},
    ),
    edge(
      {node: 'combine2-2', port: 'out'},
      {node: 'random-2', port: 'position'},
    ),
    edge({node: 'random-1', port: 'out'}, {node: 'combine2-3', port: 'x'}),
    edge({node: 'random-2', port: 'out'}, {node: 'combine2-3', port: 'y'}),
    // Turned into a jump of up to the amount, either way.
    edge({node: 'combine2-3', port: 'out'}, {node: 'remap-1', port: 'value'}),
    edge({node: 'remap-1', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'step-1', port: 'x'},
    ),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'multiply-3', port: 'a'},
    ),
    edge({node: 'step-1', port: 'out'}, {node: 'multiply-3', port: 'b'}),
    edge({node: 'multiply-3', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sampleNearby-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sampleNearby-1', port: 'uv'},
    ),
    edge(
      {node: 'multiply-2', port: 'out'},
      {node: 'sampleNearby-1', port: 'offset'},
    ),
    edge(
      {node: 'sampleNearby-1', port: 'color'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
