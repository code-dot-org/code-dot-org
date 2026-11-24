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
 * One wedge of the picture, mirrored round the middle like a kaleidoscope.
 *
 * Teaches folding: To Polar gives every spot an angle, Modulo folds every
 * angle into one pair of wedges, and turning the second of the pair back on
 * itself makes neighbors mirror images, so the seams meet. From Polar reads
 * the picture at the folded angle and the same distance.
 */
export const kaleidoscopeEffect: EffectDocument = {
  ...emptyEffectDocument('Kaleidoscope'),
  description:
    'Mirrors one slice of the picture round and round the middle, like looking through a kaleidoscope.',
  testTexture: 'checker',
  parameters: [
    {
      id: 'slices',
      name: 'slices',
      type: 'float',
      defaultValue: 6,
      min: 2,
      max: 24,
      description:
        'How many slices go round the middle. Each one is a mirror image of the next.',
    },
    {
      id: 'turn',
      name: 'turn',
      type: 'float',
      defaultValue: 15,
      min: 0,
      max: 360,
      description:
        'Which part of the picture the mirrors show, as a turn in degrees.',
    },
    {
      id: 'spin',
      name: 'spin',
      type: 'float',
      defaultValue: 20,
      min: -180,
      max: 180,
      description:
        'How fast the picture turns under the mirrors, in degrees a second. 0 holds it still.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 420, y: 40},
      size: {width: 300, height: 300},
      note: [
        'To Polar gives every spot an angle round the middle. A kaleidoscope shows only one slice of angles, mirrored all the way round.',
        'Modulo folds every angle into the first two slices, as a clock folds every hour into twelve.',
        'The second slice is then turned back on itself, so it reads the first slice in a mirror. Without that, each slice would end with a hard seam where the next began.',
        'From Polar puts the folded angle back with the same distance, and that is where the picture is read.',
      ].join('\n\n'),
    },
    {
      id: 'toPolar-1',
      type: 'toPolar',
      position: {x: -780, y: 60},
      note: 'Which way this spot is from the middle, in degrees, and how far.',
    },
    {
      id: 'multiply-spin',
      type: 'multiply',
      position: {x: -780, y: 240},
      note: 'How far the picture has turned by now: degrees a second times seconds.',
    },
    {
      id: 'add-turn',
      type: 'add',
      position: {x: -780, y: 320},
      note: 'The turn and the spin so far, together.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -600, y: 120},
      note: 'Turns the angle, so a different part of the picture lies under the mirrors.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -780, y: 480},
      params: {a: 360},
      note: 'How many degrees wide one slice is: 360 shared out among the slices.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -600, y: 480},
      params: {b: 2},
      note: 'Two slices’ width: one slice and its mirror image.',
    },
    {
      id: 'modulo-1',
      type: 'modulo',
      position: {x: -420, y: 120},
      note: 'Folds the angle into the first two slices. Every pair of slices round the circle reads the same two.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -240, y: 120},
      note: 'How far the folded angle is from the line between the two slices, before or after it.',
    },
    {
      id: 'abs-1',
      type: 'abs',
      position: {x: -60, y: 120},
      note: 'Drops the sign, so before the line and after it read alike: the mirror.',
    },
    {
      id: 'subtract-2',
      type: 'subtract',
      position: {x: 120, y: 120},
      note: 'Back to an angle inside the first slice, 0 at its edge and a slice wide at the line.',
    },
    {
      id: 'fromPolar-1',
      type: 'fromPolar',
      position: {x: 120, y: 300},
      note: 'The spot at the folded angle and this spot’s own distance from the middle.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 300, y: 300},
      settings: {wrap: 'stretch'},
      note: 'Reads the picture there. Every slice reads the same slice of the picture. Toward the corners the slice reaches past the picture’s edge; Edge is Stretch, so it carries on the edge’s color there.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'toPolar-1', port: 'uv'},
    ),
    edge(
      {node: parameterNodeId('spin'), port: GHOST_PORT},
      {node: 'multiply-spin', port: 'a'},
    ),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-spin', port: 'b'},
    ),
    edge({node: 'toPolar-1', port: 'angle'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-spin', port: 'out'}, {node: 'add-turn', port: 'a'}),
    edge(
      {node: parameterNodeId('turn'), port: GHOST_PORT},
      {node: 'add-turn', port: 'b'},
    ),
    edge({node: 'add-turn', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge(
      {node: parameterNodeId('slices'), port: GHOST_PORT},
      {node: 'divide-1', port: 'b'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge({node: 'add-1', port: 'out'}, {node: 'modulo-1', port: 'x'}),
    edge(
      {node: 'multiply-1', port: 'out'},
      {node: 'modulo-1', port: 'divisor'},
    ),
    edge({node: 'modulo-1', port: 'out'}, {node: 'subtract-1', port: 'a'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'abs-1', port: 'x'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'subtract-2', port: 'a'}),
    edge({node: 'abs-1', port: 'out'}, {node: 'subtract-2', port: 'b'}),
    edge(
      {node: 'subtract-2', port: 'out'},
      {node: 'fromPolar-1', port: 'angle'},
    ),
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
