import {UNIFORM_RESOLUTION, UNIFORM_WRAP} from '../../glsl/symbols';
import type {EffectNodeDefinition} from '../types';

import {defineNode, floatInput, port} from './helpers';

const READ = 'effectRead';
/**
 * A texture's color at a point, and past its edges what the effect's wrap
 * says (`EffectWrap`): nothing, the edge pixels, or the picture again. Phaser
 * wraps a power-of-two texture with REPEAT and any other with CLAMP_TO_EDGE,
 * so the wrap is never left to the texture.
 */
const READ_SOURCE = [
  `vec4 ${READ}(sampler2D picture, vec2 uv)`,
  '{',
  `    if (${UNIFORM_WRAP} > 1.5) {`,
  '        return texture2D(picture, fract(uv));',
  '    }',
  `    if (${UNIFORM_WRAP} > 0.5) {`,
  '        return texture2D(picture, clamp(uv, 0.0, 1.0));',
  '    }',
  '    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));',
  '    return texture2D(picture, uv) * inside.x * inside.y;',
  '}',
].join('\n');

const BLUR = 'effectBlur';
const BLUR_TAP = 'effectBlurTap';
/**
 * The average of thirteen readings around a point: itself, eight on a ring
 * `radius` pixels out, and four halfway, weighted toward the middle so a small
 * radius softens rather than doubles.
 *
 * Each reading counts its color by how solid it is, and the sum is divided
 * by the alpha after, so the color under a transparent pixel, which is
 * often black, does not darken the edge it is averaged into.
 */
const BLUR_SOURCE = [
  `vec4 ${BLUR_TAP}(sampler2D picture, vec2 uv, float weight)`,
  '{',
  `    vec4 color = ${READ}(picture, uv);`,
  '    return vec4(color.rgb * color.a, color.a) * weight;',
  '}',
  `vec4 ${BLUR}(sampler2D picture, vec2 uv, float radius)`,
  '{',
  `    vec2 reach = radius / ${UNIFORM_RESOLUTION};`,
  '    vec2 across = vec2(reach.x, 0.0);',
  '    vec2 down = vec2(0.0, reach.y);',
  '    vec2 slant = reach * 0.7071;',
  '    vec2 other = vec2(slant.x, -slant.y);',
  `    vec4 sum = ${BLUR_TAP}(picture, uv, 4.0);`,
  `    sum += ${BLUR_TAP}(picture, uv + across * 0.5, 2.0);`,
  `    sum += ${BLUR_TAP}(picture, uv - across * 0.5, 2.0);`,
  `    sum += ${BLUR_TAP}(picture, uv + down * 0.5, 2.0);`,
  `    sum += ${BLUR_TAP}(picture, uv - down * 0.5, 2.0);`,
  `    sum += ${BLUR_TAP}(picture, uv + across, 1.0);`,
  `    sum += ${BLUR_TAP}(picture, uv - across, 1.0);`,
  `    sum += ${BLUR_TAP}(picture, uv + down, 1.0);`,
  `    sum += ${BLUR_TAP}(picture, uv - down, 1.0);`,
  `    sum += ${BLUR_TAP}(picture, uv + slant, 1.0);`,
  `    sum += ${BLUR_TAP}(picture, uv - slant, 1.0);`,
  `    sum += ${BLUR_TAP}(picture, uv + other, 1.0);`,
  `    sum += ${BLUR_TAP}(picture, uv - other, 1.0);`,
  '    sum /= 20.0;',
  '    return vec4(sum.rgb / max(sum.a, 0.0001), sum.a);',
  '}',
].join('\n');

/**
 * Reading pixels out of a texture.
 *
 * `texture` has no default: a sampler cannot be conjured from a literal, so an
 * unwired Sample node is a compile error rather than a silent black pixel.
 */
const EDGES = 'effectEdges';
/**
 * How sharply a picture changes at a point: the Sobel measure, across and
 * down, over the eight neighbours `radius` pixels away, of brightness and of
 * alpha, whichever is the sharper. 0 on a flat color, up to about 1 on a hard
 * edge. Brightness is weighed by alpha, so the color a see-through pixel
 * happens to hold does not count, and alpha makes a shape's outline an edge
 * however dark the shape is.
 */
const EDGES_SOURCE = [
  `vec2 ${EDGES}Read(sampler2D picture, vec2 uv)`,
  '{',
  `    vec4 c = ${READ}(picture, uv);`,
  '    return vec2(dot(c.rgb, vec3(0.299, 0.587, 0.114)) * c.a, c.a);',
  '}',
  '',
  `float ${EDGES}(sampler2D picture, vec2 uv, float radius)`,
  '{',
  `    vec2 d = radius / ${UNIFORM_RESOLUTION};`,
  `    vec2 tl = ${EDGES}Read(picture, uv + vec2(-d.x, d.y));`,
  `    vec2 t = ${EDGES}Read(picture, uv + vec2(0.0, d.y));`,
  `    vec2 tr = ${EDGES}Read(picture, uv + vec2(d.x, d.y));`,
  `    vec2 l = ${EDGES}Read(picture, uv + vec2(-d.x, 0.0));`,
  `    vec2 r = ${EDGES}Read(picture, uv + vec2(d.x, 0.0));`,
  `    vec2 bl = ${EDGES}Read(picture, uv + vec2(-d.x, -d.y));`,
  `    vec2 b = ${EDGES}Read(picture, uv + vec2(0.0, -d.y));`,
  `    vec2 br = ${EDGES}Read(picture, uv + vec2(d.x, -d.y));`,
  '    vec2 across = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);',
  '    vec2 down = (tl + 2.0 * t + tr) - (bl + 2.0 * b + br);',
  '    float light = length(vec2(across.x, down.x));',
  '    float shape = length(vec2(across.y, down.y));',
  '    return clamp(max(light, shape) / 4.0, 0.0, 1.0);',
  '}',
].join('\n');

export const textureNodes: readonly EffectNodeDefinition[] = [
  defineNode({
    type: 'sample',
    label: 'Sample',
    category: 'texture',
    description:
      'Reads the color of a texture at a UV coordinate. This is how you see the original image.',
    inputs: [
      port('texture', 'Texture', 'sampler2D'),
      {
        id: 'uv',
        label: 'UV',
        type: 'vec2',
        defaultValue: [0.5, 0.5],
        description: 'Which point of the texture to read.',
      },
    ],
    outputs: [port('color', 'Color', 'vec4')],
    emit: context => {
      context.helper(READ, READ_SOURCE);
      const {texture, uv} = context.inputs;
      return {color: `${READ}(${texture}, ${uv})`};
    },
  }),

  defineNode({
    type: 'sampleNearby',
    label: 'Sample Nearby',
    category: 'texture',
    description:
      'Reads the color a few pixels away from a point: X pixels across and Y up. How an outline finds the edge, and a shadow its shape.',
    inputs: [
      port('texture', 'Texture', 'sampler2D'),
      {
        id: 'uv',
        label: 'UV',
        type: 'vec2',
        defaultValue: [0.5, 0.5],
        description: 'The point to read near.',
      },
      {
        id: 'offset',
        label: 'Offset',
        type: 'vec2',
        defaultValue: [1, 0],
        description: 'How far away to read, in pixels: across, then up.',
      },
    ],
    outputs: [port('color', 'Color', 'vec4')],
    emit: context => {
      context.helper(READ, READ_SOURCE);
      const {texture, uv, offset} = context.inputs;
      return {
        color: `${READ}(${texture}, ${uv} + ${offset} / ${UNIFORM_RESOLUTION})`,
      };
    },
  }),

  defineNode({
    type: 'blur',
    label: 'Blur',
    category: 'texture',
    description:
      'Reads the colors all around a point and averages them, so the picture goes soft. A bigger radius is softer.',
    inputs: [
      port('texture', 'Texture', 'sampler2D'),
      {
        id: 'uv',
        label: 'UV',
        type: 'vec2',
        defaultValue: [0.5, 0.5],
        description: 'The point to blur around.',
      },
      floatInput('radius', 'Radius', 2),
    ],
    outputs: [port('color', 'Color', 'vec4')],
    emit: context => {
      context.helper(READ, READ_SOURCE);
      context.helper(BLUR, BLUR_SOURCE);
      const {texture, uv, radius} = context.inputs;
      return {color: `${BLUR}(${texture}, ${uv}, ${radius})`};
    },
  }),

  defineNode({
    type: 'edgeDetect',
    label: 'Edge Detect',
    category: 'texture',
    description:
      'How sharply the picture changes around a point, in brightness or in how solid it is: 0 on a flat color, up to 1 on a hard edge or a shape’s outline. Draw it dark for an inked comic look.',
    inputs: [
      port('texture', 'Texture', 'sampler2D'),
      {
        id: 'uv',
        label: 'UV',
        type: 'vec2',
        defaultValue: [0.5, 0.5],
        description: 'The point to look around.',
      },
      floatInput('radius', 'Radius', 1),
    ],
    outputs: [port('out', 'Edge', 'float')],
    emit: context => {
      context.helper(READ, READ_SOURCE);
      context.helper(EDGES, EDGES_SOURCE);
      const {texture, uv, radius} = context.inputs;
      return {out: `${EDGES}(${texture}, ${uv}, ${radius})`};
    },
  }),
];
