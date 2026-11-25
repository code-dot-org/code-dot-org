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
 * The picture breaks up into noise and vanishes as the amount rises.
 *
 * Teaches a threshold: Step against a noise pattern turns a smooth number into
 * a yes-or-no mask, and moving the threshold eats the picture away patch by
 * patch. A second Step a little above the first marks the spots about to go,
 * which glow. The threshold starts a little below 0 so that at amount 0% no
 * spot is in that band and nothing glows. The amount is a percent, so Remap
 * reads it from 0 to 100.
 */
export const dissolveEffect: EffectDocument = {
  ...emptyEffectDocument('Dissolve'),
  description:
    'Breaks something up into speckles that burn away, until it is gone.',
  // Holes eaten into a shape read clearly; on a checker they would be lost in the pattern.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 40,
      min: 0,
      max: 100,
      description: 'How much has dissolved. 0% is all there, 100% is all gone.',
    },
    {
      id: 'scale',
      name: 'scale',
      type: 'int',
      defaultValue: 12,
      min: 1,
      max: 40,
      description:
        'How small the speckles are. Bigger makes more, smaller ones.',
    },
    {
      id: 'edgeColor',
      name: 'edgeColor',
      type: 'vec4',
      defaultValue: [1, 0.55, 0.1, 1],
      description: 'The color that glows around the edges of the holes.',
    },
    {
      id: 'edgeWidth',
      name: 'edgeWidth',
      type: 'int',
      defaultValue: 6,
      min: 0,
      max: 20,
      description:
        'How thick the glowing edge is, as a part of the whole way from all there to all gone. 0% has no glow at all.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 300},
      note: [
        'Noise gives every spot a number between 0 and 1, in soft patches. Step asks one question of each spot: is your number at least the amount? Yes gives 1, no gives 0.',
        'That 1 or 0 is a mask. Multiply the picture’s alpha by it and every "no" spot turns see-through. As the amount rises, more spots answer no, and the picture is eaten away patch by patch.',
        'The spots whose number is only just above the amount are the next to go. A second Step finds them, and they glow.',
      ].join('\n\n'),
    },
    {
      id: 'noise-1',
      type: 'noise',
      position: {x: -420, y: 60},
      note: 'A number between 0 and 1 for every spot, in soft patches. Scale sets how small the patches are.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -600, y: 220},
      params: {a: 0},
      note: 'The edge width below 0. Starting there means that at amount 0% nothing has begun to burn.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -600, y: 380},
      params: {b: 100},
      note: 'The edge width as a fraction. A percent is out of 100, so 6% is 0.06, the same scale as the noise.',
    },
    {
      id: 'remap-1',
      type: 'remap',
      position: {x: -420, y: 220},
      params: {fromMin: 0, fromMax: 100, toMax: 1},
      note: 'Turns the amount, 0% to 100%, into the line each spot is measured against. It starts just below 0, so nothing glows yet, and ends at 1, where every spot has gone.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -240, y: 300},
      note: 'A second line, the edge width above the first. Spots between the two lines are about to go.',
    },
    {
      id: 'step-1',
      type: 'step',
      position: {x: -240, y: 140},
      note: 'The mask: 1 where the noise is at least the line and the picture stays, 0 where it has dissolved.',
    },
    {
      id: 'step-2',
      type: 'step',
      position: {x: -60, y: 300},
      note: '1 where the noise is above the second line too: spots that are safe for now.',
    },
    {
      id: 'subtract-2',
      type: 'subtract',
      position: {x: 120, y: 220},
      note: 'Still there, take away safe for now: 1 only in the thin band about to go. That band is the glowing edge.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -240, y: 480},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 120, y: 400},
      note: 'Paints the edge color over the glowing band. Everywhere else the picture is untouched.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: 300, y: 400},
      note: 'Takes the color apart, to change only its alpha.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: -60, y: 560},
      note: 'Takes the picture’s own alpha (W), how solid it is here.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: 120, y: 560},
      note: 'The picture’s alpha times the mask. Where the mask is 0 the spot vanishes; where it is 1 the alpha is unchanged.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 480, y: 480},
      note: 'Puts the color back together with the new alpha. See-through parts of the picture stay see-through.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'noise-1', port: 'position'},
    ),
    edge(
      {node: parameterNodeId('scale'), port: GHOST_PORT},
      {node: 'noise-1', port: 'scale'},
    ),
    edge(
      {node: parameterNodeId('edgeWidth'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'remap-1', port: 'value'},
    ),
    edge({node: 'subtract-1', port: 'out'}, {node: 'remap-1', port: 'toMin'}),
    edge({node: 'remap-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'remap-1', port: 'out'}, {node: 'step-1', port: 'edge'}),
    edge({node: 'noise-1', port: 'out'}, {node: 'step-1', port: 'x'}),
    edge({node: 'add-1', port: 'out'}, {node: 'step-2', port: 'edge'}),
    edge({node: 'noise-1', port: 'out'}, {node: 'step-2', port: 'x'}),
    edge({node: 'step-1', port: 'out'}, {node: 'subtract-2', port: 'a'}),
    edge({node: 'step-2', port: 'out'}, {node: 'subtract-2', port: 'b'}),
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
      {node: parameterNodeId('edgeColor'), port: GHOST_PORT},
      {node: 'mix-1', port: 'b'},
    ),
    edge({node: 'subtract-2', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge({node: 'mix-1', port: 'out'}, {node: 'split-1', port: 'in'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-2', port: 'in'}),
    edge({node: 'split-2', port: 'w'}, {node: 'multiply-1', port: 'a'}),
    edge({node: 'step-1', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'split-1', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-1', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-1', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'combine4-1', port: 'w'}),
    edge(
      {node: 'combine4-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
