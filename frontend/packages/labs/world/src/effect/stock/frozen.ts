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
 * Turns an actor to ice: icy blues by brightness, and frost along its edges.
 *
 * Two earlier ideas, put to work together. The color is Gradient Scene's: a
 * brightness through a Ramp, here of fixed ice colors. The frost is Edge
 * Detect, which is large only where the brightness changes sharply, so it
 * finds the outline and the lines inside the actor without being told where
 * they are.
 *
 * The frost is added to all four channels as one number, which brightens the
 * alpha too; the picture's own alpha is put back at the end, so the frost
 * lands only on solid parts. Edge Detect finds the outline by its alpha, so
 * the frost rims the shape whatever color it is.
 */
export const frozenEffect: EffectDocument = {
  ...emptyEffectDocument('Frozen'),
  description: 'Freezes something solid: icy blue, with frost on its edges.',
  // Frost gathers on edges, and a shape with see-through space around it has an outline for it to gather on.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'strength',
      name: 'strength',
      type: 'int',
      defaultValue: 80,
      min: 0,
      max: 100,
      description:
        'How icy the colors turn. 0% keeps the picture’s own colors, 100% is all ice.',
    },
    {
      id: 'frost',
      name: 'frost',
      type: 'int',
      defaultValue: 70,
      min: 0,
      max: 200,
      description:
        'How bright the frost on the edges is. 0% has no frost; above 100% it glows extra bright.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 520, y: 40},
      size: {width: 300, height: 300},
      note: [
        'Ice is two things here: icy colors, and white frost on the edges.',
        'For the colors, Brightness Of gives every spot one number, and a Ramp turns it into ice: deep blue where it is dark, pale blue in between, almost white where it is bright.',
        'For the frost, Edge Detect looks around each spot. Where the picture changes suddenly, at an edge or the outline of the shape, it gives a big number. Adding that number makes the edges glow white.',
        'The picture’s alpha is put back at the end, so the frost only lands on the solid parts.',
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
      note: 'Takes the color apart, to hand red, green and blue to Brightness Of and keep the alpha (W) for the end.',
    },
    {
      id: 'combine3-1',
      type: 'combine3',
      position: {x: -200, y: 60},
      note: 'Red, green and blue together, without the alpha.',
    },
    {
      id: 'luminance-1',
      type: 'luminance',
      position: {x: -20, y: 60},
      note: 'How bright this spot is, as one number from 0 to 1.',
    },
    {
      id: 'ramp-1',
      type: 'ramp',
      position: {x: -20, y: 200},
      params: {
        low: [0.08, 0.2, 0.45, 1],
        mid: [0.5, 0.78, 0.95, 1],
        high: [0.92, 0.98, 1, 1],
        midpoint: 0.5,
      },
      note: 'Turns that brightness into an ice color: deep blue when dark, pale blue in the middle, nearly white when bright.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 160, y: 200},
      note: 'Slides from the picture’s own color to the ice color by the strength.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: 180, y: 60},
      params: {b: 100},
      note: 'The strength as a fraction, which is what Mix slides by. A percent is out of 100, so 80% is 0.8.',
    },
    {
      id: 'edgeDetect-1',
      type: 'edgeDetect',
      position: {x: -200, y: 340},
      params: {radius: 1.5},
      note: 'Looks at the spots all around this one. If the picture changes sharply, in brightness or in how solid it is, this is an edge, and the number is big. On a flat color it is 0.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -20, y: 340},
      note: 'The edge times the frost: how much white to add here.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -20, y: 480},
      params: {b: 100},
      note: 'The frost as a number to multiply by. 100% is 1, so 70% is a little less than the edge itself, and 200% twice as much.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: 160, y: 340},
      note: 'Adds the frost to red, green and blue alike. The same amount of all three is white light.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 340, y: 340},
      note: 'Takes the frozen color apart. The frost was added to its alpha as well, so that part is left behind.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 520, y: 400},
      note: 'The frozen color with the picture’s own alpha, so see-through parts stay see-through and frost does not spill out past the edge.',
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
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'ramp-1', port: 'out'}, {node: 'mix-1', port: 'b'}),
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'divide-1', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'edgeDetect-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'edgeDetect-1', port: 'uv'},
    ),
    edge({node: 'edgeDetect-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('frost'), port: GHOST_PORT},
      {node: 'divide-2', port: 'a'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'mix-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'split-2', port: 'in'}),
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
