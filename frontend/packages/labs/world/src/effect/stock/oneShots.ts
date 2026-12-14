// One-shots: effects that play once from the moment they are added and are
// then over (`model/oneShot`, specs/SIMPLE_EFFECTS_PLAN.md).
//
// Each is a looping effect of the library with its clock changed: where the
// loop reads Time, or a knob a block would turn, the one-shot reads how far
// through its own seconds it is. So each is read beside the one it is made
// from, and the only new idea in any of them is that one number.

import {edge} from '../model';
import {
  GHOST_PORT,
  INPUT_EFFECT_TIME_NODE_ID,
  INPUT_TIME_NODE_ID,
  parameterNodeId,
} from '../model/constants';
import type {
  EffectDocument,
  EffectGraphEdge,
  EffectGraphNode,
  EffectParameter,
} from '../model/types';

import {dissolveEffect} from './dissolve';
import {pulseEffect} from './pulse';
import {shakeEffect} from './shake';
import {shineEffect} from './shine';

/** The node whose output is how far through it is: 0 at the start, 1 at the end. */
const PROGRESS = 'progress-clamp';
const through = {node: PROGRESS, port: 'out'};

const secondsKnob = (seconds: number): EffectParameter => ({
  id: 'seconds',
  name: 'seconds',
  type: 'float',
  defaultValue: seconds,
  min: 0.05,
  max: 3,
  description: 'How many seconds it takes from start to end.',
});

const progressNodes = (x: number, y: number): EffectGraphNode[] => [
  {
    id: 'progress-remap',
    type: 'remap',
    position: {x, y},
    params: {fromMin: 0, toMin: 0, toMax: 1},
    note: 'Turns seconds since the effect was added into how far through it is: 0 at the start, 1 once the seconds are up.',
  },
  {
    id: PROGRESS,
    type: 'clamp',
    position: {x: x + 180, y},
    params: {min: 0, max: 1},
    note: 'Holds that between 0 and 1, so the effect ends instead of running on.',
  },
];

const progressEdges = (): EffectGraphEdge[] => [
  edge(
    {node: INPUT_EFFECT_TIME_NODE_ID, port: GHOST_PORT},
    {node: 'progress-remap', port: 'value'},
  ),
  edge(
    {node: parameterNodeId('seconds'), port: GHOST_PORT},
    {node: 'progress-remap', port: 'fromMax'},
  ),
  edge({node: 'progress-remap', port: 'out'}, {node: PROGRESS, port: 'value'}),
];

interface Change {
  name: string;
  description: string;
  seconds: number;
  /** What the comment says in place of the loop's own. */
  about: string[];
  /** In place of the loop's own (`EffectDocument.motion`). */
  motion?: EffectDocument['motion'];
  /** Knobs of the loop the one-shot does without. */
  dropKnobs?: string[];
  /** Nodes of the loop the one-shot does without, with their wires. */
  dropNodes?: string[];
  /** Wires taken out, by the port they arrive at: `node.port`. */
  cut?: string[];
  nodes?: EffectGraphNode[];
  edges?: EffectGraphEdge[];
  /** Settings of a node kept, changed. */
  params?: Record<string, Record<string, number>>;
}

function once(loop: EffectDocument, change: Change): EffectDocument {
  const gone = new Set(change.dropNodes ?? []);
  const knobs = new Set((change.dropKnobs ?? []).map(parameterNodeId));
  const cut = new Set(change.cut ?? []);
  return {
    ...loop,
    name: change.name,
    description: change.description,
    oneShot: {seconds: {parameter: 'seconds'}},
    ...(change.motion ? {motion: change.motion} : {}),
    // Drawn part of the way through: its first frame shows nothing of it.
    stillTime: change.seconds / 2,
    parameters: [
      ...loop.parameters.filter(
        knob => !(change.dropKnobs ?? []).includes(knob.id),
      ),
      secondsKnob(change.seconds),
    ],
    nodes: [
      ...loop.nodes
        .filter(node => !gone.has(node.id))
        .map(node =>
          node.type === 'comment'
            ? {...node, note: change.about.join('\n\n')}
            : change.params?.[node.id]
              ? {
                  ...node,
                  params: {...node.params, ...change.params[node.id]},
                }
              : node,
        ),
      ...progressNodes(-780, -120),
      ...(change.nodes ?? []),
    ],
    edges: [
      ...loop.edges.filter(
        wire =>
          wire.source.node !== INPUT_TIME_NODE_ID &&
          !gone.has(wire.source.node) &&
          !gone.has(wire.target.node) &&
          !knobs.has(wire.source.node) &&
          !cut.has(`${wire.target.node}.${wire.target.port}`),
      ),
      ...progressEdges(),
      ...(change.edges ?? []),
    ],
  };
}

/** A hit that shakes: Shake, dying away over its seconds. */
export const joltEffect = once(shakeEffect, {
  name: 'Jolt',
  description:
    'Shakes something hard for a moment, as when it is struck, and lets it settle.',
  seconds: 0.4,
  about: [
    'A jolt is a shake that dies away: hard at the start, still at the end.',
    'It is Shake with two changes. It counts from when it was added, not from when the game started, so every jolt begins the same way.',
    'And its amount is multiplied by how much of the jolt is left, which is 1 at the start and 0 once the seconds are up.',
  ],
  cut: ['multiply-3.a'],
  nodes: [
    {
      id: 'left-1',
      type: 'subtract',
      position: {x: -420, y: -120},
      params: {a: 1},
      note: 'How much of the jolt is left: 1 at the start, 0 at the end.',
    },
    {
      id: 'dying-1',
      type: 'multiply',
      position: {x: -240, y: -120},
      note: 'Your amount, scaled by how much is left. The shake shrinks to nothing.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_EFFECT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(through, {node: 'left-1', port: 'b'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'dying-1', port: 'a'},
    ),
    edge({node: 'left-1', port: 'out'}, {node: 'dying-1', port: 'b'}),
    edge({node: 'dying-1', port: 'out'}, {node: 'multiply-3', port: 'a'}),
  ],
});

/** A burst of light: Pulse, once up and once down. */
export const popEffect = once(pulseEffect, {
  name: 'Pop',
  description: 'Brightens something for a moment and lets it settle, once.',
  seconds: 0.35,
  motion: 'flashes',
  about: [
    'A pop is one beat of a pulse: brighter, then itself again.',
    'It is Pulse with its clock changed. A sine of half a turn rises from 0 to 1 and falls back to 0, and how far through the pop it is says how far round that half turn to go.',
  ],
  dropKnobs: ['speed'],
  dropNodes: ['multiply-1', 'divide-2', 'multiply-3'],
  params: {'remap-1': {fromMin: 0}},
  nodes: [
    {
      id: 'half-turn-1',
      type: 'multiply',
      position: {x: -420, y: -120},
      params: {b: 3.14159},
      note: 'Half a turn, in radians, by the time the pop is over.',
    },
  ],
  edges: [
    edge(through, {node: 'half-turn-1', port: 'a'}),
    edge({node: 'half-turn-1', port: 'out'}, {node: 'sine-1', port: 'x'}),
  ],
});

/** One glint across it: Shine, crossing once. */
export const sparkleEffect = once(shineEffect, {
  name: 'Sparkle',
  description: 'Sends one glint of light across something, once.',
  seconds: 0.6,
  about: [
    'A sparkle is a band of light that crosses the picture one time.',
    'It is Shine with its clock changed. Shine wraps a count round and round, so the band comes back. Here how far through the sparkle it is says where the band is, and at the end the band is past the far edge.',
  ],
  dropKnobs: ['speed'],
  dropNodes: ['multiply-1', 'add-phase', 'fract-1', 'divide-2'],
  edges: [edge(through, {node: 'remap-1', port: 'value'})],
});

const dissolving = (
  name: string,
  description: string,
  about: string[],
  backwards: boolean,
): EffectDocument =>
  once(dissolveEffect, {
    name,
    description,
    seconds: 0.6,
    about,
    dropKnobs: ['amount'],
    nodes: [
      ...(backwards
        ? [
            {
              id: 'left-1',
              type: 'subtract',
              position: {x: -420, y: -120},
              params: {a: 1},
              note: 'How much is still to come: 1 at the start, 0 at the end.',
            },
          ]
        : []),
      {
        id: 'percent-1',
        type: 'multiply',
        position: {x: -240, y: -120},
        params: {b: 100},
        note: 'As a percentage, which is what Dissolve’s amount was.',
      },
    ],
    edges: [
      ...(backwards
        ? [
            edge(through, {node: 'left-1', port: 'b'}),
            edge({node: 'left-1', port: 'out'}, {node: 'percent-1', port: 'a'}),
          ]
        : [edge(through, {node: 'percent-1', port: 'a'})]),
      edge({node: 'percent-1', port: 'out'}, {node: 'remap-1', port: 'value'}),
    ],
  });

/** Eaten away to nothing: Dissolve, from none of it to all. */
export const vanishEffect = dissolving(
  'Vanish',
  'Eats something away to nothing. Remove it when the effect is over, or it comes back.',
  [
    'A vanish dissolves the picture away: all there at the start, none of it at the end.',
    'It is Dissolve with its amount turned by a clock in place of a knob. How far through the vanish it is, as a percentage, is how much is eaten.',
    'When the effect is over it is taken off, and the picture is whole again. So what vanishes is removed straight after.',
  ],
  false,
);

/** Filled in from nothing: Vanish, backwards. */
export const appearEffect = dissolving(
  'Appear',
  'Fills something in from nothing, as when it arrives.',
  [
    'An appear is a vanish run backwards: nothing there at the start, all of it at the end.',
    'It is Dissolve with its amount turned by a clock. How much of the appear is still to come, as a percentage, is how much is eaten.',
  ],
  true,
);
