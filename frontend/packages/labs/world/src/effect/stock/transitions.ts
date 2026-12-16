// Transitions: one-shots for the screen, played as one scene ends and the
// next begins (specs/SCENE_TRANSITIONS_PLAN.md).
//
// Each comes as a pair, one that covers the screen and one that uncovers
// it, so a learner picks by name rather than by which way round two numbers
// go. Each that moves carries a plain fade of the same length, drawn instead
// for a viewer who asks for less motion.

import {edge, emptyEffectDocument} from '../model';
import {
  GHOST_PORT,
  INPUT_EFFECT_TIME_NODE_ID,
  INPUT_TEXTURE_NODE_ID,
  INPUT_UV_NODE_ID,
  OUTPUT_NODE_ID,
  parameterNodeId,
} from '../model/constants';
import type {
  EffectDocument,
  EffectParameter,
  EffectGraphEdge,
  EffectGraphNode,
} from '../model/types';

import {irisWipeEffect} from './irisWipe';

type Port = {node: string; port: string};

const SECONDS: EffectParameter = {
  id: 'seconds',
  name: 'seconds',
  type: 'float',
  defaultValue: 1,
  min: 0.1,
  max: 5,
  description: 'How many seconds it takes.',
};

const CENTER: EffectParameter = {
  id: 'center',
  name: 'center',
  type: 'actor',
  defaultValue: [0.5, 0.5],
  description:
    'What it closes on or opens from: an actor, followed as it moves. With none, the middle.',
};

const PROGRESS: Port = {node: 'progress', port: 'out'};
const UV: Port = {node: INPUT_UV_NODE_ID, port: GHOST_PORT};
const ACTOR: Port = {node: parameterNodeId('center'), port: GHOST_PORT};

/**
 * A transition that mixes the picture toward black by `amount`, 0 to 1,
 * built from `nodes` and `edges` that may read `PROGRESS`: how far through
 * it is, 0 at the start and 1 at the end.
 */
const transition = (
  name: string,
  description: string,
  parameters: EffectParameter[],
  nodes: Omit<EffectGraphNode, 'position'>[],
  edges: EffectGraphEdge[],
  amount: Port,
): EffectDocument => ({
  ...emptyEffectDocument(name),
  description,
  testTexture: 'checker',
  // Partway, so the still shows what it does.
  stillTime: 0.5,
  oneShot: {seconds: {parameter: 'seconds'}},
  parameters: [SECONDS, ...parameters],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      size: {width: 300, height: 160},
      note: `${description} Effect Time over the seconds is how far through it is; Mix turns the picture to black where the rest says it is covered.`,
    },
    {
      id: 'divide-time',
      type: 'divide',
      note: 'Effect Time over the seconds.',
    },
    {
      id: 'progress',
      type: 'clamp',
      params: {min: 0, max: 1},
      note: 'How far through it is: 0 at the start, 1 at the end.',
    },
    ...nodes,
    {
      id: 'sample-1',
      type: 'sample',
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      params: {b: [0, 0, 0, 1]},
      note: 'The picture, or black, by how covered this spot is.',
    },
  ].map((node, index) => ({
    ...node,
    position: {x: -600 + (index % 4) * 200, y: Math.floor(index / 4) * 160},
  })),
  edges: [
    edge(
      {node: INPUT_EFFECT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'divide-time', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('seconds'), port: GHOST_PORT},
      {node: 'divide-time', port: 'b'},
    ),
    edge({node: 'divide-time', port: 'out'}, {node: 'progress', port: 'value'}),
    ...edges,
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(UV, {node: 'sample-1', port: 'uv'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge(amount, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
});

/** The whole screen to black, or back from it. */
const fade = (covering: boolean) =>
  transition(
    covering ? 'Fade Out' : 'Fade In',
    covering
      ? 'Fades the screen to black: the end of a scene.'
      : 'Fades the screen in from black: the start of a scene.',
    [],
    covering
      ? []
      : [{id: 'flip', type: 'subtract', params: {a: 1}, note: '1 minus it.'}],
    covering ? [] : [edge(PROGRESS, {node: 'flip', port: 'b'})],
    covering ? PROGRESS : {node: 'flip', port: 'out'},
  );

/** Black sweeping across from the left, covering or uncovering. */
const wipe = (covering: boolean) =>
  transition(
    covering ? 'Wipe Out' : 'Wipe In',
    covering
      ? 'Sweeps black across the screen from the left: the end of a scene.'
      : 'Sweeps the black off the screen to the right: the start of a scene.',
    [],
    [
      {id: 'split-uv', type: 'split', note: 'Across the screen, 0 to 1.'},
      {
        id: 'step-1',
        type: 'step',
        note: covering
          ? '1 left of the edge, which moves right.'
          : '1 right of the edge, which moves right.',
      },
    ],
    [
      edge(UV, {node: 'split-uv', port: 'in'}),
      edge(
        {node: 'split-uv', port: 'x'},
        {node: 'step-1', port: covering ? 'edge' : 'x'},
      ),
      edge(PROGRESS, {node: 'step-1', port: covering ? 'x' : 'edge'}),
    ],
    {node: 'step-1', port: 'out'},
  );

/**
 * A diamond around an actor, shrinking to cover or growing to uncover: the
 * distance across plus the distance up, so its edges are straight.
 */
const diamond = (covering: boolean) =>
  transition(
    covering ? 'Diamond Close' : 'Diamond Open',
    covering
      ? 'Closes the screen down to a diamond around its center, then black: the end of a scene.'
      : 'Opens the screen out from a diamond around its center: the start of a scene.',
    [CENTER],
    [
      {id: 'offset', type: 'subtract', note: 'This spot less the center.'},
      {id: 'abs-1', type: 'abs', note: 'How far, each way.'},
      {id: 'split-d', type: 'split', note: 'Across and up.'},
      {id: 'distance', type: 'add', note: 'Across plus up.'},
      {
        id: 'rest',
        type: 'subtract',
        params: {a: 1},
        note: '1 less the center.',
      },
      {id: 'farther', type: 'maximum', note: 'The farther side, each way.'},
      {id: 'split-f', type: 'split', note: 'Across and up.'},
      {id: 'farthest', type: 'add', note: 'To the farthest corner.'},
      ...(covering
        ? [{id: 'left', type: 'subtract', params: {a: 1}, note: '1 less it.'}]
        : []),
      {id: 'size', type: 'multiply', note: 'How big the diamond is.'},
      {id: 'step-1', type: 'step', note: '1 outside the diamond.'},
    ],
    [
      edge(UV, {node: 'offset', port: 'a'}),
      edge(ACTOR, {node: 'offset', port: 'b'}),
      edge({node: 'offset', port: 'out'}, {node: 'abs-1', port: 'x'}),
      edge({node: 'abs-1', port: 'out'}, {node: 'split-d', port: 'in'}),
      edge({node: 'split-d', port: 'x'}, {node: 'distance', port: 'a'}),
      edge({node: 'split-d', port: 'y'}, {node: 'distance', port: 'b'}),
      edge(ACTOR, {node: 'rest', port: 'b'}),
      edge(ACTOR, {node: 'farther', port: 'a'}),
      edge({node: 'rest', port: 'out'}, {node: 'farther', port: 'b'}),
      edge({node: 'farther', port: 'out'}, {node: 'split-f', port: 'in'}),
      edge({node: 'split-f', port: 'x'}, {node: 'farthest', port: 'a'}),
      edge({node: 'split-f', port: 'y'}, {node: 'farthest', port: 'b'}),
      ...(covering
        ? [
            edge(PROGRESS, {node: 'left', port: 'b'}),
            edge({node: 'left', port: 'out'}, {node: 'size', port: 'a'}),
          ]
        : [edge(PROGRESS, {node: 'size', port: 'a'})]),
      edge({node: 'farthest', port: 'out'}, {node: 'size', port: 'b'}),
      edge({node: 'size', port: 'out'}, {node: 'step-1', port: 'edge'}),
      edge({node: 'distance', port: 'out'}, {node: 'step-1', port: 'x'}),
    ],
    {node: 'step-1', port: 'out'},
  );

/** `document` with a fade of the same length to draw for less motion. */
const calmed = (document: EffectDocument, covering: boolean) => ({
  ...document,
  calmer: {...fade(covering), name: `${document.name}, calmer`},
});

/** Iris Wipe from `from` percent open to `to`, called `name`. */
const iris = (
  name: string,
  description: string,
  from: number,
  to: number,
): EffectDocument =>
  calmed(
    {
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
    },
    to < from,
  );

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

export const fadeOutEffect = fade(true);
export const fadeInEffect = fade(false);
export const wipeOutEffect = calmed(wipe(true), true);
export const wipeInEffect = calmed(wipe(false), false);
export const diamondCloseEffect = calmed(diamond(true), true);
export const diamondOpenEffect = calmed(diamond(false), false);
