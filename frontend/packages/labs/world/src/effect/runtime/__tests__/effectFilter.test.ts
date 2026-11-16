import {describe, expect, it} from 'vitest';

import {compileEffect} from '../../compiler/compileEffect';
import {
  GHOST_PORT,
  OUTPUT_NODE_ID,
  emptyEffectDocument,
  parameterNodeId,
} from '../../model/constants';
import {edge} from '../../model/document';
import {applyPadding, buildUniformValues} from '../effectFilter';

/**
 * Booting Phaser needs a WebGL context, so the filter classes themselves are
 * verified in the World lab. What is testable here is the value marshalling
 * between an `.effect` document and the uniforms the shader expects.
 */
const document = {
  ...emptyEffectDocument(),
  parameters: [
    {
      id: 'strength',
      name: 'strength',
      type: 'float' as const,
      defaultValue: 1,
      min: 0,
      max: 2,
    },
    {
      id: 'offset',
      name: 'offset',
      type: 'vec2' as const,
      defaultValue: [0, 0],
    },
  ],
  edges: [
    edge(
      {node: parameterNodeId('strength'), port: GHOST_PORT},
      {node: OUTPUT_NODE_ID, port: GHOST_PORT},
    ),
  ],
};

describe('buildUniformValues', () => {
  it('falls back to each parameter default', () => {
    const compiled = compileEffect(document);

    expect(buildUniformValues(compiled)).toEqual(
      new Map<string, number | number[]>([
        ['uParam_strength', 1],
        ['uParam_offset', [0, 0]],
      ]),
    );
  });

  it('applies supplied values by parameter id, not uniform name', () => {
    const compiled = compileEffect(document);

    expect(buildUniformValues(compiled, {strength: 0.5})).toEqual(
      new Map<string, number | number[]>([
        ['uParam_strength', 0.5],
        ['uParam_offset', [0, 0]],
      ]),
    );
  });

  it('holds a scalar to its parameter’s range, whatever supplied it', () => {
    const compiled = compileEffect(document);
    const strength = (value: number) =>
      buildUniformValues(compiled, {strength: value}).get('uParam_strength');

    expect(strength(5)).toBe(2);
    expect(strength(-3)).toBe(0);
    expect(strength(1.5)).toBe(1.5);
    // Not a number is the default, which a shader can take.
    expect(strength(NaN)).toBe(1);
  });

  it('turns an angle round before holding it to its range', () => {
    const compiled = compileEffect({
      ...document,
      parameters: [
        {id: 'turn', name: 'turn', type: 'angle' as const, defaultValue: 0},
      ],
      edges: [
        edge(
          {node: parameterNodeId('turn'), port: GHOST_PORT},
          {node: OUTPUT_NODE_ID, port: GHOST_PORT},
        ),
      ],
    });
    const turn = (value: number) =>
      buildUniformValues(compiled, {turn: value}).get('uParam_turn');

    expect(turn(400)).toBe(40);
    expect(turn(-90)).toBe(270);
    expect(turn(90)).toBe(90);
  });
});

describe('padding', () => {
  it('carries the room an effect asks for to its filter, all round', () => {
    const compiled = compileEffect({...document, padding: 6});
    expect(compiled.padding).toBe(6);
    const calls: number[][] = [];
    applyPadding(
      {setPaddingOverride: (...room: number[]) => calls.push(room)},
      compiled,
    );
    expect(calls).toEqual([[-6, -6, 6, 6]]);
  });

  it('is none when the effect asks for none', () => {
    expect(compileEffect(document).padding).toBe(0);
  });
});
