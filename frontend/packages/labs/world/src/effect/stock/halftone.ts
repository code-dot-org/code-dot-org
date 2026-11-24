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
 * The picture printed as dots, bigger where it is darker, like a comic.
 *
 * Teaches cells: Pixelate's rounding gives each square of a grid one
 * answer, and here every spot also knows where its square's middle is, so
 * each square can draw a shape of its own. One reading at the middle decides
 * the dot's color, alpha and size; the distance from the middle decides
 * whether this spot is inside it. Paper fills between the dots only inside
 * the shape, and only as solid as its own alpha, which starts at 0.
 */
export const halftoneEffect: EffectDocument = {
  ...emptyEffectDocument('Halftone'),
  description:
    'Draws the picture as dots, big where it is dark and small where it is light, like an old comic book. Give the paper some alpha to print them on paper.',
  // The sprite's dark eyes and pale face give dots of every size.
  testTexture: 'sprite',
  parameters: [
    {
      id: 'size',
      name: 'size',
      type: 'float',
      defaultValue: 6,
      min: 3,
      max: 32,
      description: 'How many pixels across each dot’s square is.',
    },
    {
      id: 'paper',
      name: 'paper',
      type: 'vec4',
      defaultValue: [1, 0.97, 0.88, 0],
      description:
        'The color between the dots, inside the shape. Its alpha is 0 at first, so only the dots show; raise it to print them on paper.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 560, y: 40},
      size: {width: 300, height: 300},
      note: [
        'Pixelate rounded each spot to its square of a grid, so a whole square read one color. This goes one step further: each square draws a dot.',
        'Every spot works out the middle of its square and reads the picture there. All the spots in a square read the same middle, so they agree on the dot’s color and on how big it is.',
        'A dark middle makes a big dot and a light one a small dot. A spot near enough to the middle is inside the dot and takes its color, alpha and all, so a dot may hang past the outline.',
        'Between the dots is paper, as solid as the paper’s own alpha but only where the picture is. At first the paper is see-through and the dots alone make the shape.',
      ].join('\n\n'),
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: -960, y: 60},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -780, y: 60},
      note: 'The spot counted in pixels, so the squares are square on any picture.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -600, y: 60},
      note: 'The spot counted in squares instead of pixels.',
    },
    {
      id: 'floor-1',
      type: 'floor',
      position: {x: -420, y: 60},
      note: 'Rounds down to the square this spot is in, as in Pixelate.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: -240, y: 60},
      params: {b: 0.5},
      note: 'Half a square on: the middle of this square, still counted in squares.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -60, y: 60},
      note: 'The middle of the square back in pixels.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: -60, y: 200},
      note: 'The middle of the square in UV, so the picture can be read there.',
    },
    {
      id: 'sample-cell',
      type: 'sample',
      position: {x: 120, y: 200},
      note: 'Reads the picture at the middle of the square. Every spot in the square reads this same color.',
    },
    {
      id: 'split-cell',
      type: 'split',
      position: {x: 300, y: 200},
      note: 'Takes that color’s red, green and blue.',
    },
    {
      id: 'combine3-1',
      type: 'combine3',
      position: {x: 300, y: 340},
      note: 'The color without its alpha, which Brightness Of wants.',
    },
    {
      id: 'luminance-1',
      type: 'luminance',
      position: {x: 300, y: 460},
      note: 'How bright the middle of the square is.',
    },
    {
      id: 'subtract-1',
      type: 'subtract',
      position: {x: 120, y: 460},
      params: {a: 1},
      note: '1 take away the brightness: how dark it is, so dark parts get big dots.',
    },
    {
      id: 'multiply-4',
      type: 'multiply',
      position: {x: -60, y: 460},
      params: {b: 0.7},
      note: 'The dot’s radius in pixels: how dark, times the square’s size, times 0.7. At 0.7 a black square’s dot just covers its corners.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: -240, y: 460},
      note: 'How dark, times the square’s size.',
    },
    {
      id: 'distance-1',
      type: 'distance',
      position: {x: 120, y: 60},
      note: 'How many pixels this spot is from the middle of its square.',
    },
    {
      id: 'step-1',
      type: 'step',
      position: {x: 300, y: 60},
      note: '1 if this spot is inside the dot, 0 if it is on the paper.',
    },
    {
      id: 'multiply-5',
      type: 'multiply',
      position: {x: 480, y: 60},
      note: 'No dot where the middle of the square is see-through, so the edge of a shape is paper, not black.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 480, y: 340},
      note: 'Paper outside the dot; inside it, the square’s color with its own alpha.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: -60, y: 620},
      note: 'Reads the picture at this very spot, for its alpha.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: 120, y: 620},
      note: 'Takes the picture’s alpha (W) here: its shape.',
    },
    {
      id: 'split-paper',
      type: 'split',
      position: {x: 120, y: 760},
      note: 'Takes the paper apart into its color and its alpha.',
    },
    {
      id: 'multiply-paper',
      type: 'multiply',
      position: {x: 300, y: 680},
      note: 'The paper’s alpha times the picture’s: paper only inside the shape, and only as solid as you made it.',
    },
    {
      id: 'combine4-paper',
      type: 'combine4',
      position: {x: 480, y: 620},
      note: 'The paper’s color with that alpha. Outside the shape it is see-through.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'divide-2', port: 'a'}),
    edge(
      {node: parameterNodeId('size'), port: GHOST_PORT},
      {node: 'divide-2', port: 'b'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'floor-1', port: 'x'}),
    edge({node: 'floor-1', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'add-1', port: 'out'}, {node: 'multiply-1', port: 'a'}),
    edge(
      {node: parameterNodeId('size'), port: GHOST_PORT},
      {node: 'multiply-1', port: 'b'},
    ),
    edge({node: 'multiply-1', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'multiply-2', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-cell', port: 'texture'},
    ),
    edge({node: 'multiply-2', port: 'out'}, {node: 'sample-cell', port: 'uv'}),
    edge(
      {node: 'sample-cell', port: 'color'},
      {node: 'split-cell', port: 'in'},
    ),
    edge({node: 'split-cell', port: 'x'}, {node: 'combine3-1', port: 'x'}),
    edge({node: 'split-cell', port: 'y'}, {node: 'combine3-1', port: 'y'}),
    edge({node: 'split-cell', port: 'z'}, {node: 'combine3-1', port: 'z'}),
    edge(
      {node: 'combine3-1', port: 'out'},
      {node: 'luminance-1', port: 'color'},
    ),
    edge({node: 'luminance-1', port: 'out'}, {node: 'subtract-1', port: 'b'}),
    edge({node: 'subtract-1', port: 'out'}, {node: 'multiply-3', port: 'a'}),
    edge(
      {node: parameterNodeId('size'), port: GHOST_PORT},
      {node: 'multiply-3', port: 'b'},
    ),
    edge({node: 'multiply-3', port: 'out'}, {node: 'multiply-4', port: 'a'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'distance-1', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'distance-1', port: 'b'}),
    edge({node: 'distance-1', port: 'out'}, {node: 'step-1', port: 'edge'}),
    edge({node: 'multiply-4', port: 'out'}, {node: 'step-1', port: 'x'}),
    edge({node: 'combine4-paper', port: 'out'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'sample-cell', port: 'color'}, {node: 'mix-1', port: 'b'}),
    edge({node: 'step-1', port: 'out'}, {node: 'multiply-5', port: 'a'}),
    edge({node: 'split-cell', port: 'w'}, {node: 'multiply-5', port: 'b'}),
    edge({node: 'multiply-5', port: 'out'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'uv'},
    ),
    edge({node: 'sample-1', port: 'color'}, {node: 'split-1', port: 'in'}),
    edge(
      {node: parameterNodeId('paper'), port: GHOST_PORT},
      {node: 'split-paper', port: 'in'},
    ),
    edge({node: 'split-paper', port: 'w'}, {node: 'multiply-paper', port: 'a'}),
    edge({node: 'split-1', port: 'w'}, {node: 'multiply-paper', port: 'b'}),
    edge({node: 'split-paper', port: 'x'}, {node: 'combine4-paper', port: 'x'}),
    edge({node: 'split-paper', port: 'y'}, {node: 'combine4-paper', port: 'y'}),
    edge({node: 'split-paper', port: 'z'}, {node: 'combine4-paper', port: 'z'}),
    edge(
      {node: 'multiply-paper', port: 'out'},
      {node: 'combine4-paper', port: 'w'},
    ),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
