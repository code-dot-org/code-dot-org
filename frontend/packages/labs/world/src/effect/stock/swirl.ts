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
 * The picture twisted around its middle, like water going down a plughole.
 *
 * Teaches polar coordinates: To Polar rewrites each spot as a direction and a
 * distance from the middle, and in those terms a twist is only "add to the
 * direction". How much is added falls off with distance, so the middle turns
 * the most and the edge of the radius not at all; From Polar turns the result
 * back into a spot to read.
 *
 * Speed is fed through Cosine rather than Sine so that a speed of 0 leaves
 * the full twist in place instead of none.
 */
export const swirlEffect: EffectDocument = {
  ...emptyEffectDocument('Swirl'),
  description:
    'Twists the picture around its middle, most at the center and less further out.',
  // A grid's straight lines show the twist bending them; a soft image would only smear.
  testTexture: 'checker',
  parameters: [
    {
      id: 'twist',
      name: 'twist',
      type: 'float',
      defaultValue: 180,
      min: -720,
      max: 720,
      description:
        'How far the very middle is turned, in degrees. Negative twists the other way.',
    },
    {
      id: 'radius',
      name: 'radius',
      type: 'float',
      defaultValue: 0.5,
      min: 0.05,
      max: 0.8,
      description:
        'How far from the middle the twist reaches. Past it, the picture is left alone.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'float',
      defaultValue: 0,
      min: 0,
      max: 5,
      description:
        'How fast the twist winds up and unwinds again. 0 holds it still at full twist.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 300},
      note: [
        'A swirl turns the middle of the picture a lot, the parts further out a little, and the edge not at all.',
        'To Polar describes each spot a new way: which DIRECTION it is from the middle, and how FAR. In those terms, turning a spot is easy: add to its direction.',
        'We add more near the middle and less further out, then From Polar turns the direction and distance back into a spot to read the color from.',
      ].join('\n\n'),
    },
    {
      id: 'toPolar-1',
      type: 'toPolar',
      position: {x: -420, y: 60},
      note: 'Which direction this spot is from the middle, in degrees, and how far away it is.',
    },
    {
      id: 'smoothstep-1',
      type: 'smoothstep',
      position: {x: -240, y: 200},
      params: {edge0: 0},
      note: 'Eases from 0 at the middle up to 1 at the radius. Past the radius it stays at 1.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -60, y: 200},
      params: {a: 1},
      note: '1 take away that: now it is 1 at the middle and 0 at the radius and beyond. This is how much of the twist each spot gets.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -420, y: 340},
      note: 'The clock times the speed.',
    },
    {
      id: 'cosine-1',
      type: 'cosine',
      position: {x: -240, y: 340},
      note: 'Swings smoothly between 1 and -1, so the twist winds one way, unwinds and winds the other way. Cosine starts at 1, so a speed of 0 keeps the whole twist.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: -60, y: 340},
      note: 'The twist knob times that swing: how far the middle is turned right now.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: 120, y: 280},
      note: 'How much this spot is turned: the whole twist at the middle, fading to none at the radius.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: 120, y: 100},
      note: 'Adds the turn to the spot’s direction. Its distance from the middle does not change, so it slides around a circle.',
    },
    {
      id: 'fromPolar-1',
      type: 'fromPolar',
      position: {x: 300, y: 100},
      note: 'Turns the new direction and the old distance back into a spot on the picture.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 300, y: 420},
      note: 'Reads the color at that turned spot. Every spot reads from a little further round than itself, so the picture comes out twisted.',
    },
  ],
  edges: [
    // Each spot as a direction and a distance from the middle.
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'toPolar-1', port: 'uv'},
    ),
    // How much of the twist this spot gets.
    edge(
      {node: parameterNodeId('radius'), port: GHOST_PORT},
      {node: 'smoothstep-1', port: 'edge1'},
    ),
    edge(
      {node: 'toPolar-1', port: 'distance'},
      {node: 'smoothstep-1', port: 'x'},
    ),
    edge({node: 'smoothstep-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    // How far the middle is turned at this moment.
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'cosine-1', port: 'x'}),
    edge(
      {node: parameterNodeId('twist'), port: GHOST_PORT},
      {node: 'multiply-2', port: 'a'},
    ),
    edge({node: 'cosine-1', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-3', port: 'a'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'multiply-3', port: 'b'}),
    // Turned, then back into a spot to read.
    edge({node: 'toPolar-1', port: 'angle'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-3', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'fromPolar-1', port: 'angle'}),
    edge(
      {node: 'toPolar-1', port: 'distance'},
      {node: 'fromPolar-1', port: 'distance'},
    ),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge({node: 'fromPolar-1', port: 'out'}, {node: 'sample-1', port: 'uv'}),
    edge(
      {node: 'sample-1', port: 'color'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
