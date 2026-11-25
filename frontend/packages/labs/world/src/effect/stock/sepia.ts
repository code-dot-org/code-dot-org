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
 * The warm brown of an old photograph.
 *
 * Teaches that Grayscale's one brightness number can be colored in any way
 * you like: a Ramp maps dark to deep brown and light to cream, which is all
 * sepia is.
 */
export const sepiaEffect: EffectDocument = {
  ...emptyEffectDocument('Sepia'),
  description: 'Turns the picture the warm brown of a very old photograph.',
  // An old photograph is a picture OF something; a smooth blend would only turn into a brown blend.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 100,
      min: 0,
      max: 100,
      description:
        'How sepia the picture is, in percent. 0% leaves the colors alone, 100% is fully sepia.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 290, height: 250},
      note: [
        'Very old photographs were not gray but brown: dark parts a deep brown, bright parts a creamy yellow.',
        'So we start as Grayscale does, with one number for how bright each spot is. Then, instead of making it gray, a Ramp turns that number into a brown: dark brown at 0, cream at 1.',
        'The alpha is put back, and Mix lets the strength knob fade the old look in.',
      ].join('\n\n'),
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -440, y: 60},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -260, y: 60},
      note: 'Takes the color apart, so the red, green and blue can go to Brightness Of and the alpha can be kept for later.',
    },
    {
      id: 'combine3-1',
      type: 'combine3',
      position: {x: -80, y: 60},
      note: 'Puts red, green and blue back together as one color, without the alpha.',
    },
    {
      id: 'luminance-1',
      type: 'luminance',
      position: {x: -80, y: 200},
      note: 'Works out how bright that color is, as a single number from 0 to 1.',
    },
    {
      id: 'ramp-1',
      type: 'ramp',
      position: {x: 100, y: 200},
      params: {
        low: [0.16, 0.09, 0.04, 1],
        mid: [0.6, 0.43, 0.27, 1],
        high: [1, 0.94, 0.8, 1],
      },
      note: 'Turns the brightness into a brown: dark spots deep brown, middle ones tan, bright ones cream.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 280, y: 200},
      note: 'Splits the brown so its red, green and blue can be joined to the picture’s alpha.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 280, y: 340},
      note: 'The brown with the picture’s own alpha, so see-through parts stay see-through.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 460, y: 340},
      note: 'Slides between the real color and the sepia one. Turn the strength down and the color comes back.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 280, y: 480},
      params: {b: 100},
      note: 'The strength as a fraction for Mix. A percent is out of 100, so 100% is 1 and 50% is a half.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-1', port: 'in'}),
    edge({node: 'split-1', port: 'x'}, {node: 'combine3-1', port: 'x'}),
    edge({node: 'split-1', port: 'y'}, {node: 'combine3-1', port: 'y'}),
    edge({node: 'split-1', port: 'z'}, {node: 'combine3-1', port: 'z'}),
    edge(
      {node: 'combine3-1', port: 'out'},
      {node: 'luminance-1', port: 'color'},
    ),
    edge({node: 'luminance-1', port: 'out'}, {node: 'ramp-1', port: 't'}),
    edge({node: 'ramp-1', port: 'out'}, {node: 'split-2', port: 'in'}),
    edge({node: 'split-2', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-2', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-2', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'split-1', port: 'w'}, {node: 'combine4-1', port: 'w'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'mix-1', port: 'b'}),
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
