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
 * The middle of the picture swollen like a fishbowl, or pinched when the
 * amount is negative.
 *
 * Swirl's partner: To Polar again, but now the DISTANCE is changed and the
 * direction kept. Inside the radius each spot reads from
 *
 *     d × (1 − amount × (1 − d / radius)²)
 *
 * which is d × (1 − amount) at the middle and exactly d at the radius, where
 * its slope is also 1, so the lens has no visible rim. Past the radius
 * d / radius is held at 1 and the picture is untouched. The curve keeps
 * outward order for any amount from −1 to 1, so it never folds over. Both
 * knobs are percents, divided by 100 before they are used.
 */
export const bulgeEffect: EffectDocument = {
  ...emptyEffectDocument('Bulge'),
  description:
    'Swells up the middle of the picture like a fishbowl, or pinches it in.',
  // Square cells show the swelling as rounded, stretched squares; a soft image would hide it.
  testTexture: 'checker',
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 50,
      min: -100,
      max: 100,
      description:
        'How much the middle swells, in percent. Negative pinches it in instead; 0 leaves it alone.',
    },
    {
      id: 'radius',
      name: 'radius',
      type: 'int',
      defaultValue: 50,
      min: 5,
      max: 80,
      description:
        'How far from the middle the lens reaches, in percent of the picture’s width: 50 reaches the sides. Past it, the picture is left alone.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 480, y: 40},
      size: {width: 300, height: 320},
      note: [
        'A fishbowl makes things in the middle look bigger. To make something look bigger, read its color from a spot CLOSER to the middle than it really is.',
        'To Polar gives each spot a direction and a distance from the middle. We keep the direction and shrink the distance: a lot near the middle, less further out, and not at all at the radius.',
        'From Polar turns that back into a spot to read. A negative amount grows the distance instead, and the middle pinches in.',
      ].join('\n\n'),
    },
    {
      id: 'toPolar-1',
      type: 'toPolar',
      position: {x: -600, y: 60},
      note: 'Which direction this spot is from the middle, and how far away it is.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -600, y: 200},
      params: {b: 100},
      note: 'The radius as a fraction of the picture. A percent is out of 100, so 50% is a half.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -420, y: 200},
      note: 'The distance as a part of the radius: 0 at the middle, 1 at the radius, more than 1 beyond it.',
    },
    {
      id: 'minimum-1',
      type: 'minimum',
      position: {x: -240, y: 200},
      params: {b: 1},
      note: 'Never more than 1. Everything past the radius counts as being right at it, and that is where the lens does nothing.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: -60, y: 200},
      params: {a: 1},
      note: '1 take away that: 1 at the middle, 0 at the radius and beyond.',
    },
    {
      id: 'power-1',
      type: 'power',
      position: {x: -60, y: 320},
      params: {exponent: 2},
      note: 'Squares it: multiplies it by itself. It still runs from 1 at the middle to 0 at the radius, but flattens out near the radius, so the lens melts into the picture with no hard rim.',
    },
    {
      id: 'divide-3',
      type: 'divide',
      position: {x: 120, y: 200},
      params: {b: 100},
      note: 'The amount as a fraction: 100% swells the very middle all the way, -100% pinches it as far.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: 120, y: 320},
      note: 'Times the amount: how much this spot’s distance is shrunk.',
    },
    {
      id: 'subtract-2',
      type: 'subtract',
      position: {x: 120, y: 440},
      params: {a: 1},
      note: '1 take away that. Below 1 means read from closer in, which magnifies; above 1, from further out, which pinches.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 300, y: 440},
      note: 'The spot’s own distance times that: the new distance to read from.',
    },
    {
      id: 'fromPolar-1',
      type: 'fromPolar',
      position: {x: 300, y: 100},
      note: 'The same direction as before but the new distance, turned back into a spot on the picture.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 300, y: 580},
      note: 'Reads the color at that spot. Near the middle it is closer in than the spot being drawn, so the middle looks bigger.',
    },
  ],
  edges: [
    // Each spot as a direction and a distance from the middle.
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'toPolar-1', port: 'uv'},
    ),
    // How deep inside the lens this spot is: 1 at the middle, 0 at the rim.
    edge({node: 'toPolar-1', port: 'distance'}, {node: 'divide-1', port: 'a'}),
    edge(
      {node: parameterNodeId('radius'), port: GHOST_PORT},
      {node: 'divide-2', port: 'a'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'minimum-1', port: 'a'}),
    edge({node: 'minimum-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'power-1', port: 'base'}),
    // How much to shrink the distance by, and the new distance.
    edge({node: 'power-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'divide-3', port: 'a'},
    ),
    edge({node: 'divide-3', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'subtract-2', port: 'b'}),
    edge(
      {node: 'toPolar-1', port: 'distance'},
      {node: 'multiply-2', port: 'a'},
    ),
    edge({node: 'subtract-2', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    // Back into a spot to read.
    edge(
      {node: 'toPolar-1', port: 'angle'},
      {node: 'fromPolar-1', port: 'angle'},
    ),
    edge(
      {node: 'multiply-2', port: 'out'},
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
