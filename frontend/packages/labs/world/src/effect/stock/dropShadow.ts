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
 * A soft dark copy of the shape, offset behind it.
 *
 * Teaches reading somewhere else to move a thing: the shadow is the picture
 * read a few pixels back along the direction, so it lands a few pixels
 * forward. It then lays one layer over another properly, where a see-through
 * picture lets part of the shadow show through it.
 */
export const dropShadowEffect: EffectDocument = {
  ...emptyEffectDocument('Drop Shadow'),
  description:
    'Puts a soft shadow behind the picture, as if it floats above the page.',
  // A shadow is cast by a shape onto the see-through space beside it.
  testTexture: 'sprite',
  // The shadow lands as far as the largest distance, and blurs past that by the largest softness.
  padding: 24,
  parameters: [
    {
      id: 'distance',
      name: 'distance',
      type: 'float',
      defaultValue: 6,
      min: 0,
      max: 16,
      description: 'How far the shadow sits from the picture, in pixels.',
    },
    {
      id: 'direction',
      name: 'direction',
      type: 'angle',
      defaultValue: 45,
      description:
        'Which way the shadow falls, in degrees: 0 is to the right, 90 is down.',
    },
    {
      id: 'softness',
      name: 'softness',
      type: 'float',
      defaultValue: 3,
      min: 0,
      max: 8,
      description: 'How blurry the shadow is, in pixels. 0 is a sharp copy.',
    },
    {
      id: 'color',
      name: 'color',
      type: 'vec4',
      defaultValue: [0, 0, 0, 0.6],
      description:
        'The color of the shadow. Its alpha sets how dark the shadow is.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 660, y: 40},
      size: {width: 320, height: 320},
      note: [
        'A drop shadow is the shape again, blurred, painted in the shadow color, and moved a little.',
        'To move it we read the picture from a spot a few pixels BACK along the direction. Whatever is there shows up here, so the copy lands a few pixels forward.',
        'Then the picture goes on top. Where the picture is solid it hides the shadow; where it is see-through, some of the shadow shows through it, just as it would through colored glass.',
      ].join('\n\n'),
    },
    {
      id: 'fromPolar-1',
      type: 'fromPolar',
      position: {x: -600, y: 60},
      params: {center: [0, 0]},
      note: 'Turns the direction and distance into a step: so many pixels across, so many down.',
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: -600, y: 200},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -420, y: 120},
      note: 'Turns the step from pixels into UV, the units the picture is read in.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -240, y: 60},
      note: 'Steps BACK from this spot. Reading from behind is what moves the copy forward.',
    },
    {
      id: 'blur-1',
      type: 'blur',
      position: {x: -60, y: 60},
      note: 'Reads the picture at that spot, smeared by the softness. This blurry copy becomes the shadow.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: 120, y: 60},
      note: 'Takes the alpha (W) of the copy: solid where the moved shape is, fading at its blurry edge.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 120, y: 200},
      note: 'Takes the alpha (W) of your shadow color, so a see-through color makes a lighter shadow.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 300, y: 120},
      note: 'How solid the shadow is here: the copy’s alpha times your color’s alpha.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -60, y: 340},
      note: 'Reads the color of the picture at this spot, not moved at all.',
    },
    {
      id: 'split-3',
      type: 'split',
      position: {x: 120, y: 340},
      note: 'Takes the picture’s own alpha (W): how solid the picture is here.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 480, y: 160},
      params: {b: 1},
      note: 'How solid the result is. Where the picture is solid, fully solid; where it is see-through, as solid as the shadow showing through.',
    },
    {
      id: 'maximum-1',
      type: 'maximum',
      position: {x: 480, y: 300},
      params: {b: 0.0001},
      note: 'Keeps that above 0, so the Divide next to it never divides by nothing.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 480, y: 440},
      note: 'How much of the color here comes from the picture rather than the shadow: the picture’s part of how solid the result is.',
    },
    {
      id: 'mix-2',
      type: 'mix',
      position: {x: 300, y: 540},
      note: 'Blends from the shadow color toward the picture’s color by that share.',
    },
    {
      id: 'split-4',
      type: 'split',
      position: {x: 480, y: 580},
      note: 'Splits the blended color so its red, green and blue can be joined to the new alpha.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 660, y: 440},
      note: 'The blended color with the alpha from the first Mix: the picture, with its shadow behind it.',
    },
  ],
  edges: [
    edge(
      {node: parameterNodeId('direction'), port: GHOST_PORT},
      {node: 'fromPolar-1', port: 'angle'},
    ),
    edge(
      {node: parameterNodeId('distance'), port: GHOST_PORT},
      {node: 'fromPolar-1', port: 'distance'},
    ),
    edge({node: 'fromPolar-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'subtract-1', port: 'a'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'blur-1', port: 'texture'},
    ),
    edge({node: 'subtract-1', port: 'out'}, {node: 'blur-1', port: 'uv'}),
    edge(
      {node: parameterNodeId('softness'), port: GHOST_PORT},
      {node: 'blur-1', port: 'radius'},
    ),
    edge({node: 'blur-1', port: 'color'}, {node: 'split-1', port: 'in'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'split-2', port: 'in'},
    ),
    edge({node: 'split-1', port: 'w'}, {node: 'multiply-2', port: 'a'}),
    edge({node: 'split-2', port: 'w'}, {node: 'multiply-2', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-3', port: 'in'}),
    edge({node: 'multiply-2', port: 'out'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'split-3', port: 'w'}, {node: 'mix-1', port: 'amount'}),
    edge({node: 'mix-1', port: 'out'}, {node: 'maximum-1', port: 'a'}),
    edge({node: 'split-3', port: 'w'}, {node: 'divide-1', port: 'a'}),
    edge({node: 'maximum-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge(
      {node: parameterNodeId('color'), port: GHOST_PORT},
      {node: 'mix-2', port: 'a'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-2', port: 'b'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'mix-2', port: 'amount'}),
    edge({node: 'mix-2', port: 'out'}, {node: 'split-4', port: 'in'}),
    edge({node: 'split-4', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-4', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-4', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'mix-1', port: 'out'}, {node: 'combine4-1', port: 'w'}),
    edge(
      {node: 'combine4-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
