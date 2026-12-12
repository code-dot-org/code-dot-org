import {edge, emptyEffectDocument} from '../model';
import {
  GHOST_PORT,
  INPUT_TEXTURE_NODE_ID,
  INPUT_UV_NODE_ID,
  OUTPUT_NODE_ID,
  parameterNodeId,
} from '../model/constants';
import type {EffectDocument} from '../model/types';

/**
 * Edges that darken, leaving the middle bright.
 *
 * Teaches distance from a point as a mask, softened by Smooth Step: a number
 * that is 0 in the middle and 1 at the edges, with a gentle slope between, is
 * a recipe for "how much" that any effect can use.
 */
export const vignetteEffect: EffectDocument = {
  ...emptyEffectDocument('Vignette'),
  description:
    'Darkens the edges and keeps the middle bright, like an old photo. Works on the whole world as well as on one sprite.',
  // A picture that fills every corner, so the dark edges have something to darken.
  testTexture: 'checker',
  parameters: [
    {
      id: 'inner',
      name: 'inner',
      type: 'int',
      defaultValue: 30,
      min: 0,
      max: 100,
      description:
        'How far from the middle the darkening starts, in percent of the picture: 50% is the edge. Inside this, nothing changes.',
    },
    {
      id: 'outer',
      name: 'outer',
      type: 'int',
      defaultValue: 75,
      min: 0,
      max: 150,
      description:
        'How far from the middle it is fully dark, in percent of the picture. A corner is about 71% away. Keep it bigger than inner.',
    },
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 70,
      min: 0,
      max: 100,
      description: 'How dark the edges get, in percent. 100% is black.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 330, y: 40},
      size: {width: 285, height: 245},
      note: [
        'Every spot is some distance from the middle. That one number decides how dark the spot gets.',
        'Smooth Step turns the distance into a gentle 0-to-1 slope: 0 inside the inner circle, 1 past the outer one, and an easy blend between. Soft edges are what make it look like light falling off, not a hole cut out.',
        'Used on the whole world, it frames the scene and draws the eye to the middle.',
      ].join('\n\n'),
    },
    {
      id: 'distance-1',
      type: 'distance',
      position: {x: -260, y: 60},
      note: 'How far this spot is from the middle of the picture, as a fraction of it: 0 at the center, 0.5 at an edge, about 0.7 in a corner.',
    },
    {
      id: 'smoothstep-1',
      type: 'smoothstep',
      position: {x: -60, y: 60},
      note: '0 inside the inner circle, 1 past the outer one, easing smoothly in between.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -60, y: 190},
      note: 'How much to darken here: the slope times the strength.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -60, y: 310},
      params: {a: 1},
      note: '1 take away the darkening: how much light is left. 1 in the middle, lower toward the edges.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 120, y: 310},
      params: {w: 1},
      note: 'The same amount for red, green and blue, and 1 for alpha, so the shape is kept exactly.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -260, y: 440},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 120, y: 440},
      note: 'Darkens the color by the light that is left. Alpha is times 1, so it does not change.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -260, y: 190},
      params: {b: 100},
      note: 'The strength as a fraction. A percent is out of 100, so 70% darkens the edges by 0.7.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -160, y: -70},
      params: {b: 100},
      note: 'Inner as a fraction of the picture, the way Distance counts: 30% is 0.3.',
    },
    {
      id: 'divide-3',
      type: 'divide',
      position: {x: 40, y: -70},
      params: {b: 100},
      note: 'Outer as a fraction of the picture too, so both edges of the slope are counted the same way.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'distance-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('inner'), port: GHOST_PORT},
      {node: 'divide-2', port: 'a'},
    ),
    edge(
      {node: 'divide-2', port: 'out'},
      {node: 'smoothstep-1', port: 'edge0'},
    ),
    edge(
      {node: parameterNodeId('outer'), port: GHOST_PORT},
      {node: 'divide-3', port: 'a'},
    ),
    edge(
      {node: 'divide-3', port: 'out'},
      {node: 'smoothstep-1', port: 'edge1'},
    ),
    edge({node: 'distance-1', port: 'out'}, {node: 'smoothstep-1', port: 'x'}),
    edge({node: 'smoothstep-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'combine4-1', port: 'z'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'multiply-2', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    edge(
      {node: 'multiply-2', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
