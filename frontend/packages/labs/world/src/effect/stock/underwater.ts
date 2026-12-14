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
 * The picture seen through water: swaying both ways, and tinted.
 *
 * Wave pushed one way by one sine. Here two waves cross: a sine of the height
 * sways rows sideways and a cosine of the width sways columns up and down, so
 * the picture rolls rather than flaps. The water's color is multiplied in as
 * far as its alpha says, as Tint does.
 */
export const underwaterEffect: EffectDocument = {
  ...emptyEffectDocument('Underwater'),
  motion: 'moves',
  description:
    'Makes the picture sway gently both ways and turn the color of the water, as if seen from under the sea.',
  testTexture: 'gradient',
  parameters: [
    {
      id: 'amount',
      name: 'amount',
      type: 'int',
      defaultValue: 2,
      min: 0,
      max: 8,
      description: 'How many pixels the picture sways at most, either way.',
    },
    {
      id: 'size',
      name: 'size',
      type: 'int',
      defaultValue: 12,
      min: 2,
      max: 64,
      description:
        'How long the waves are. Small is a quick ripple, big a slow roll.',
    },
    {
      id: 'speed',
      name: 'speed',
      type: 'int',
      defaultValue: 20,
      min: 0,
      max: 80,
      description:
        'How many times a minute the water sways back and forth. 0 holds it still.',
    },
    {
      id: 'water',
      name: 'water',
      type: 'vec4',
      defaultValue: [0.35, 0.65, 1, 0.6],
      description:
        'The water’s color. Its opacity is how far the picture takes it on: 0 leaves the colors alone.',
    },
  ],
  nodes: [
    {
      id: 'comment-1',
      type: 'comment',
      position: {x: 520, y: -40},
      size: {width: 290, height: 270},
      note: [
        'Two waves, crossed. Wave pushed columns one way; here the height of a spot decides how far it moves sideways, and its place across decides how far it moves up or down.',
        'Sine and Cosine are the same wave a quarter turn apart, so the two never line up and the picture rolls, as things do under water.',
        'Then the picture is multiplied by the water’s color, as in Tint, and the water’s alpha says how much of that to keep.',
      ].join('\n\n'),
    },
    {
      id: 'pixelSize-1',
      type: 'pixelSize',
      position: {x: -720, y: 60},
      note: 'How big one pixel is in UV.',
    },
    {
      id: 'divide-1',
      type: 'divide',
      position: {x: -540, y: 60},
      note: 'The spot counted in pixels, so the waves are the same length on any picture.',
    },
    {
      id: 'split-1',
      type: 'split',
      position: {x: -360, y: 60},
      note: 'Takes the spot’s X and Y apart.',
    },
    {
      id: 'multiply-1',
      type: 'multiply',
      position: {x: -540, y: 320},
      note: 'The clock times the speed: how far along both waves are by now.',
    },
    {
      id: 'divide-4',
      type: 'divide',
      position: {x: -900, y: 320},
      params: {b: 60},
      note: 'Sways a minute into sways a second, since the clock counts seconds. There are 60 seconds in a minute.',
    },
    {
      id: 'multiply-5',
      type: 'multiply',
      position: {x: -720, y: 320},
      params: {b: 6.283},
      note: 'Sine and Cosine go once round, there and back, every 6.283 (that is twice pi). Multiplying by it makes one sway one whole wave.',
    },
    {
      id: 'divide-2',
      type: 'divide',
      position: {x: -180, y: 0},
      note: 'The height over the size. A bigger size makes the height change the wave more slowly: longer waves.',
    },
    {
      id: 'add-1',
      type: 'add',
      position: {x: 0, y: 0},
      note: 'Plus how far along the wave is, so it moves.',
    },
    {
      id: 'sine-1',
      type: 'sine',
      position: {x: 180, y: 0},
      note: 'The sideways sway, -1 to 1, for this height.',
    },
    {
      id: 'divide-3',
      type: 'divide',
      position: {x: -180, y: 160},
      note: 'The place across over the size, for the second wave.',
    },
    {
      id: 'add-2',
      type: 'add',
      position: {x: 0, y: 160},
      note: 'Plus how far along the wave is.',
    },
    {
      id: 'cosine-1',
      type: 'cosine',
      position: {x: 180, y: 160},
      note: 'The up-and-down sway, -1 to 1, for this place across. A quarter turn off the Sine.',
    },
    {
      id: 'combine2-1',
      type: 'combine2',
      position: {x: 360, y: 60},
      note: 'The two sways as one push: sideways and up-and-down.',
    },
    {
      id: 'multiply-2',
      type: 'multiply',
      position: {x: 360, y: 180},
      note: 'Times the amount: the push in pixels.',
    },
    {
      id: 'multiply-3',
      type: 'multiply',
      position: {x: 360, y: 300},
      note: 'The push back in UV, which is what Sample reads by.',
    },
    {
      id: 'add-3',
      type: 'add',
      position: {x: 360, y: 420},
      note: 'Moves each spot by its push.',
    },
    {
      id: 'sample-1',
      type: 'sample',
      position: {x: 360, y: 540},
      note: 'Reads the picture at the moved spot.',
    },
    {
      id: 'split-2',
      type: 'split',
      position: {x: 0, y: 660},
      note: 'Takes the water apart into its color and its alpha.',
    },
    {
      id: 'combine4-1',
      type: 'combine4',
      position: {x: 180, y: 660},
      params: {w: 1},
      note: 'The water’s color with an alpha of 1, so multiplying by it leaves the picture’s alpha alone.',
    },
    {
      id: 'multiply-4',
      type: 'multiply',
      position: {x: 540, y: 600},
      note: 'The picture multiplied by the water, as Tint does: white parts take the water’s color, dark ones stay dark.',
    },
    {
      id: 'mix-1',
      type: 'mix',
      position: {x: 540, y: 720},
      note: 'From the picture as it was to the tinted one, by the water’s alpha.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'divide-1', port: 'a'},
    ),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'divide-1', port: 'b'}),
    edge({node: 'divide-1', port: 'out'}, {node: 'split-1', port: 'in'}),
    edge(
      {node: INPUT_TIME_NODE_ID, port: GHOST_PORT},
      {node: 'multiply-1', port: 'a'},
    ),
    edge(
      {node: parameterNodeId('speed'), port: GHOST_PORT},
      {node: 'divide-4', port: 'a'},
    ),
    edge({node: 'divide-4', port: 'out'}, {node: 'multiply-5', port: 'a'}),
    edge({node: 'multiply-5', port: 'out'}, {node: 'multiply-1', port: 'b'}),
    edge({node: 'split-1', port: 'y'}, {node: 'divide-2', port: 'a'}),
    edge(
      {node: parameterNodeId('size'), port: GHOST_PORT},
      {node: 'divide-2', port: 'b'},
    ),
    edge({node: 'divide-2', port: 'out'}, {node: 'add-1', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-1', port: 'b'}),
    edge({node: 'add-1', port: 'out'}, {node: 'sine-1', port: 'x'}),
    edge({node: 'split-1', port: 'x'}, {node: 'divide-3', port: 'a'}),
    edge(
      {node: parameterNodeId('size'), port: GHOST_PORT},
      {node: 'divide-3', port: 'b'},
    ),
    edge({node: 'divide-3', port: 'out'}, {node: 'add-2', port: 'a'}),
    edge({node: 'multiply-1', port: 'out'}, {node: 'add-2', port: 'b'}),
    edge({node: 'add-2', port: 'out'}, {node: 'cosine-1', port: 'x'}),
    edge({node: 'sine-1', port: 'out'}, {node: 'combine2-1', port: 'x'}),
    edge({node: 'cosine-1', port: 'out'}, {node: 'combine2-1', port: 'y'}),
    edge({node: 'combine2-1', port: 'out'}, {node: 'multiply-2', port: 'a'}),
    edge(
      {node: parameterNodeId('amount'), port: GHOST_PORT},
      {node: 'multiply-2', port: 'b'},
    ),
    edge({node: 'multiply-2', port: 'out'}, {node: 'multiply-3', port: 'a'}),
    edge({node: 'pixelSize-1', port: 'out'}, {node: 'multiply-3', port: 'b'}),
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'add-3', port: 'a'},
    ),
    edge({node: 'multiply-3', port: 'out'}, {node: 'add-3', port: 'b'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample-1', port: 'texture'},
    ),
    edge({node: 'add-3', port: 'out'}, {node: 'sample-1', port: 'uv'}),
    edge(
      {node: parameterNodeId('water'), port: GHOST_PORT},
      {node: 'split-2', port: 'in'},
    ),
    edge({node: 'split-2', port: 'x'}, {node: 'combine4-1', port: 'x'}),
    edge({node: 'split-2', port: 'y'}, {node: 'combine4-1', port: 'y'}),
    edge({node: 'split-2', port: 'z'}, {node: 'combine4-1', port: 'z'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'multiply-4', port: 'a'}),
    edge({node: 'combine4-1', port: 'out'}, {node: 'multiply-4', port: 'b'}),
    edge({node: 'sample-1', port: 'color'}, {node: 'mix-1', port: 'a'}),
    edge({node: 'multiply-4', port: 'out'}, {node: 'mix-1', port: 'b'}),
    edge({node: 'split-2', port: 'w'}, {node: 'mix-1', port: 'amount'}),
    edge(
      {node: 'mix-1', port: 'out'},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};
