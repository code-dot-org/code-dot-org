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
 * A bright band that glides across the picture now and then, like light
 * catching a coin.
 *
 * Teaches a repeat with a rest in it: the clock wrapped by Fraction runs 0 to
 * 1 over and over, and stretched to run well past both edges of the picture,
 * the band spends part of each round out of sight. Smooth Step around the
 * band's place gives a soft stripe, added to the color but not the alpha.
 */
export const shineEffect: EffectDocument = {
  ...emptyEffectDocument('Shine'),
  description:
    'Sends a gleam of light across something every so often, like a shiny coin.',
  // The gleam must stop at the shape's edge, which a sprite shows and a checker would not.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'speed',
      name: 'speed',
      type: 'int',
      defaultValue: 30,
      min: 0,
      max: 180,
      description:
        'How often the gleam comes round, in sweeps a minute. 60 is one a second; 0 stops it.',
    },
    {
      id: 'angle',
      name: 'angle',
      type: 'angle',
      defaultValue: 30,
      description:
        'Which way the gleam travels, in degrees: 0 is to the right, 90 is down.',
    },
    {
      id: 'width',
      name: 'width',
      type: 'int',
      defaultValue: 12,
      min: 1,
      max: 50,
      description:
        'How wide the gleam is, in percent of the picture, from its middle to where it fades out.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 70,
      min: 0,
      max: 100,
      description:
        'How bright the gleam is, in percent. 0% has no gleam at all.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 300},
      note: [
        'A gleam is a stripe of brightness in a place that moves.',
        'Fraction keeps only the part of the clock after the decimal point, so it climbs from 0 to 1 and jumps back, over and over. That is where the gleam is, once round each time.',
        'The picture spans 0 to 1, but the gleam’s place is stretched to run from -1 to 2. For most of each round it is off the picture, and that is the pause between gleams.',
        'Only the red, green and blue are brightened, so the see-through parts stay see-through.',
      ].join('\n\n'),
    },
    {
      id: 'multiply-0',
      type: 'multiply',
      position: {x: -600, y: 60},
      params: {b: 0.0174533},
      note: 'Turns the angle from degrees into the units Rotate counts in: one degree is about 0.0175 of them.',
    },
    {
      id: 'rotate-1',
      type: 'rotate',
      position: {x: -420, y: 60},
      note: 'Turns each spot around the middle of the picture. After the turn, "across" points the way you chose.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -240, y: 60},
      note: 'Takes X, how far the spot is along the chosen direction. Spots in a line across it share an X, so the gleam is a straight stripe.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -600, y: 220},
      note: 'The clock times the sweeps a second: how many gleams have gone by.',
    },
    {
      id: 'add-phase',
      type: 'add',
      position: {x: -510, y: 340},
      params: {b: 0.5},
      note: 'Half a gleam on, so the first one is crossing the middle of the picture the moment the effect starts, not waiting off the edge.',
    },
    {
      id: 'fract-1',
      type: 'fract',
      position: {x: -420, y: 220},
      note: 'Keeps only the part after the decimal point: 0 to 1, then back to 0. Each time round is one gleam.',
    },
    {
      id: 'remap-1',
      type: 'remap',
      position: {x: -240, y: 220},
      params: {fromMin: 0, fromMax: 1, toMin: -1, toMax: 2},
      note: 'Stretches 0 to 1 into -1 to 2, so the gleam starts well before the picture and ends well after it. The time it spends off the picture is the pause.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -60, y: 140},
      note: 'How far this spot is from the gleam, along the direction.',
    },
    {
      id: 'abs-1',
      type: 'abs',
      position: {x: 120, y: 140},
      note: 'Drops the minus sign, so in front of the gleam and behind it count the same.',
    },
    {
      id: 'smoothstep-1',
      type: 'smoothstep',
      position: {x: 120, y: 280},
      params: {edge0: 0},
      note: 'Eases from 0 at the gleam’s middle up to 1 at the width away from it. That gives the gleam soft sides.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -780, y: 220},
      params: {b: 60},
      note: 'Sweeps a minute into sweeps a second, because the clock counts seconds. A minute is 60 of them, so 30 a minute is half a sweep each second.',
    },
    {
      id: 'divide-3',
      type: 'divide',
      position: {x: -60, y: 280},
      params: {b: 100},
      note: 'The width as a fraction of the picture, which runs 0 to 1: 12% is 0.12.',
    },
    {
      id: 'subtract-2',
      type: 'subtract',
      position: {x: 300, y: 280},
      params: {a: 1},
      note: '1 take away that: now it is 1 in the middle of the gleam and 0 away from it.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 300, y: 400},
      note: 'The gleam times the strength: how much brighter this spot gets.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 120, y: 480},
      params: {w: 0},
      note: 'White light as bright as the gleam here, with an alpha of 0. Adding it leaves the picture’s alpha just as it was.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -60, y: 560},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: 300, y: 560},
      note: 'Adds the light to the picture. Its red, green and blue get brighter; its alpha does not change, so only the solid parts shine.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 480, y: 400},
      params: {b: 100},
      note: 'The strength as a fraction. A percent is out of 100, so 70% is 0.7 of full white.',
    },
  ],
  edges: [
    edge(
      {node: parameterNodeId('angle'), port: GHOST_PORT},
      {node: 'multiply-0', port: 'a'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'rotate-1', port: 'uv'},
    ),
    edge({node: 'multiply-0', port: 'out'}, {node: 'rotate-1', port: 'angle'}),
    edge({node: 'rotate-1', port: 'out'}, {node: 'split-1', port: 'in'}),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'divide-2', port: 'a'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-phase', port: 'a'}),
    edge({node: 'add-phase', port: 'out'}, {node: 'fract-1', port: 'x'}),
    edge({node: 'fract-1', port: 'out'}, {node: 'remap-1', port: 'value'}),
    edge({node: 'split-1', port: 'x'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'remap-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'abs-1', port: 'x'}),
    edge({node: 'abs-1', port: 'out'}, {node: 'smoothstep-1', port: 'x'}),
    edge(
      {node: parameterNodeId('width'), port: GHOST_PORT},
      {node: 'divide-3', port: 'a'},
    ),
    edge(
      {node: 'divide-3', port: 'out'},
      {node: 'smoothstep-1', port: 'edge1'},
    ),
    edge({node: 'smoothstep-1', port: 'out'}, {node: 'subtract-2', port: 'b'}),
    edge({node: 'subtract-2', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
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
    edge({node: 'sample-1', port: 'color'}, {node: 'add-1', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge(
      {node: 'add-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
