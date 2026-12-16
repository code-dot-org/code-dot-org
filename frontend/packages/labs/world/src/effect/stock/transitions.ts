// Transitions: one-shots for the screen, played as one scene ends and the
// next begins (specs/SCENE_TRANSITIONS_PLAN.md).
//
// Each is an Iris Wipe with its ends set, so a learner picks "close" and
// "open" by name rather than by which way round two percentages go. Each
// carries a plain dim of the same length, drawn instead for a viewer who
// asks for less motion.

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

import {irisWipeEffect} from './irisWipe';

/** The picture dimmed to black over its seconds, or brought back from it. */
const dim = (name: string, closing: boolean): EffectDocument => ({
  ...emptyEffectDocument(name),
  description: closing
    ? 'Dims the screen to black, without moving.'
    : 'Brings the screen back from black, without moving.',
  testTexture: 'checker',
  stillTime: 0.5,
  oneShot: {seconds: {parameter: 'seconds'}},
  parameters: [
    {
      id: 'seconds',
      name: 'seconds',
      type: 'float',
      defaultValue: 1,
      min: 0.1,
      max: 5,
      description: 'How many seconds it takes.',
    },
  ],
  nodes: [
    {
      id: 'divide-time',
      type: 'divide',
      position: {x: -420, y: 60},
      note: 'How far through it is: 0 at the start, 1 at the end.',
    },
    {
      id: 'clamp-1',
      type: 'clamp',
      position: {x: -240, y: 60},
      params: {min: 0, max: 1},
      note: 'Held at 1 once the time is up.',
    },
    ...(closing
      ? []
      : [
          {
            id: 'subtract-1',
            type: 'subtract',
            position: {x: -60, y: 60},
            params: {a: 1},
            note: 'Run the other way: all black at the start.',
          },
        ]),
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -240, y: 240},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 120, y: 160},
      params: {b: [0, 0, 0, 1]},
      note: 'The picture, mixed toward black by how far through it is.',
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
    ...(closing
      ? [edge({node: 'clamp-1', port: 'out'}, {node: 'mix-1', port: 'amount'})]
      : [
          edge({node: 'clamp-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
          edge(
            {node: 'subtract-1', port: 'out'},
            {node: 'mix-1', port: 'amount'},
          ),
        ]),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
});

/** Iris Wipe from `from` percent open to `to`, called `name`. */
const iris = (
  name: string,
  description: string,
  from: number,
  to: number,
): EffectDocument => ({
  ...irisWipeEffect,
  name,
  description,
  parameters: irisWipeEffect.parameters.map(parameter =>
    parameter.id === 'from'
      ? {...parameter, defaultValue: from}
      : parameter.id === 'to'
        ? {...parameter, defaultValue: to}
        : parameter,
  ),
  calmer: dim(`${name}, calmer`, to < from),
});

export const irisCloseEffect = iris(
  'Iris Close',
  'Closes the screen down to a circle around its center, then black: the end of a scene.',
  100,
  0,
);

export const irisOpenEffect = iris(
  'Iris Open',
  'Opens the screen out from a circle around its center: the start of a scene.',
  0,
  100,
);
