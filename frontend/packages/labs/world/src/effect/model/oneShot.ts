// A one-shot: an effect that plays once from the moment it is added and is
// then over (specs/SIMPLE_EFFECTS_PLAN.md). It reads Effect Time and never
// Time, so "is a one-shot" and "counts from its own start" cannot come apart.

import {INPUT_EFFECT_TIME_NODE_ID, INPUT_TIME_NODE_ID} from './constants';
import type {EffectDocument, EffectGraphScope} from './types';

const reads = (scope: EffectGraphScope, node: string): boolean =>
  scope.edges.some(edge => edge.source.node === node);

const anywhere = (document: EffectDocument, node: string): boolean =>
  reads(document, node) || document.functions.some(fn => reads(fn, node));

/** Why this effect cannot be a one-shot as it is, or nothing. */
export function oneShotProblem(document: EffectDocument): string | undefined {
  if (anywhere(document, INPUT_TIME_NODE_ID)) {
    return 'It reads Time, which never starts over. A one-shot reads Effect Time.';
  }
  if (!anywhere(document, INPUT_EFFECT_TIME_NODE_ID)) {
    return 'It does not read Effect Time, so it has no start to count from.';
  }
  const seconds = document.oneShot?.seconds;
  if (typeof seconds === 'object') {
    const knob = document.parameters.find(one => one.id === seconds.parameter);
    if (!knob || knob.type !== 'float') {
      return `Its length names “${seconds.parameter}”, which is not a number setting of it.`;
    }
  }
  return undefined;
}

/** How long a one-shot plays, with these settings; nothing for a loop. */
export function oneShotSeconds(
  document: EffectDocument,
  values: Readonly<Record<string, unknown>> = {},
): number | undefined {
  const seconds = document.oneShot?.seconds;
  if (seconds === undefined) {
    return undefined;
  }
  if (typeof seconds === 'number') {
    return seconds;
  }
  const knob = document.parameters.find(one => one.id === seconds.parameter);
  const said = values[seconds.parameter] ?? knob?.defaultValue;
  return typeof said === 'number' ? said : undefined;
}
