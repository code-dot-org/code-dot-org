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
 * The two oldest dials on a picture: brighter or darker, and more or less
 * contrast.
 *
 * Teaches scaling around a middle rather than around zero: take away 0.5,
 * multiply, put the 0.5 back, and mid-gray stays where it is while everything
 * else spreads away from it or gathers toward it. Brightness is a plain Add
 * after that, and a Clamp keeps the result a real color.
 */
export const brightnessContrastEffect: EffectDocument = {
  ...emptyEffectDocument('Brightness & Contrast'),
  description:
    'Makes the picture lighter or darker, and its colors punchier or flatter.',
  // A sprite's flat colors show the spread; the blend sample has little to spread.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'brightness',
      name: 'brightness',
      type: 'int',
      defaultValue: 0,
      min: -100,
      max: 100,
      description:
        'How much lighter or darker. Above 0% is lighter, below 0% is darker, 0% leaves it alone. 100% turns it all white.',
    },
    {
      id: 'contrast',
      name: 'contrast',
      type: 'int',
      defaultValue: 160,
      min: 0,
      max: 300,
      description:
        'How far colors spread from the middle gray. 100% leaves them alone, 0% is all gray, above 100% is punchier.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 520, y: 40},
      size: {width: 300, height: 290},
      note: [
        'Brightness is easy: add the same amount to red, green and blue, and everything gets lighter.',
        'Contrast is how far apart the dark and light parts are. To spread them out, we multiply, but not around 0. We multiply around the middle, 0.5.',
        'So we take away 0.5, which puts the middle at 0. Multiply, and everything moves away from the middle (or toward it, below 100%). Then add the 0.5 back.',
        'Clamp keeps every number between 0 and 1, and the alpha is put back as it was.',
      ].join('\n\n'),
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -560, y: 60},
      note: 'Reads the color of the picture at this spot.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -380, y: 60},
      note: 'Takes the color apart, so red, green and blue can be changed and the alpha (W) kept safe.',
    },
    {
      id: 'combine3-1',
      type: 'combine3',
      position: {x: -200, y: 60},
      note: 'Red, green and blue together, without the alpha.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -20, y: 60},
      params: {b: 0.5},
      note: 'Takes away 0.5, so the middle gray is now at 0. Darker parts are below 0, lighter parts above.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -20, y: 200},
      note: 'Times the contrast. Above 1, everything moves further from the middle; below 1, closer to it.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -200, y: 200},
      params: {b: 100},
      note: 'The contrast as a number to multiply by. A percent is out of 100, so 160% is 1.6 and 100% is 1.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: 160, y: 200},
      params: {b: 100},
      note: 'The brightness as a fraction of white. 100% is 1, the whole way from black to white.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -20, y: 340},
      params: {b: 0.5},
      note: 'Puts the 0.5 back, so the middle gray is where it started.',
    },
    {
      id: 'add-2',
      type: 'add',
      position: {x: 160, y: 340},
      note: 'Adds the brightness to red, green and blue alike. More of all three is lighter.',
    },
    {
      id: 'clamp-1',
      type: 'clamp',
      position: {x: 160, y: 480},
      note: 'Pins anything below 0 to 0 and above 1 to 1. A color cannot be darker than black or brighter than white.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 340, y: 480},
      note: 'Takes the new red, green and blue apart, to put them back with the alpha.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 520, y: 480},
      note: 'The new color with the picture’s own alpha, so see-through parts stay see-through.',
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
    edge({node: 'combine3-1', port: 'out'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('contrast'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'add-1', port: 'out'}, {node: 'add-2', port: 'a'}),
    edge(
      {node: parameterNodeId('brightness'), port: GHOST_PORT},
      {node: 'divide-2', port: 'a'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'add-2', port: 'b'}),
    edge({node: 'add-2', port: 'out'}, {node: 'clamp-1', port: 'value'}),
    edge({node: 'clamp-1', port: 'out'}, {node: 'split-2', port: 'in'}),
    edge({node: 'split-2', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-2', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-2', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'split-1', port: 'w'}, {node: 'combine4-1', port: 'w'}),
    edge(
      {node: 'combine4-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
