// One knob of an applied effect, read or turned without restating the rest.

import type {AppliedEffectSpec} from './types';

/** A place an effect plays that is not an actor; "layer" is a layer's own. */
export type EffectPlaceKind = 'world' | 'screen' | 'layer' | 'background';

/** What one knob holds: a number, a flag, a color's or a point's floats, a picture. */
export type EffectKnobValue = number | number[] | boolean | string;

/**
 * Set one knob of the effect at `path` in `effects`, in place, keeping its
 * other knobs; whether it was there.
 */
export function patchEffectValue(
  effects: AppliedEffectSpec[],
  path: string,
  knob: string,
  value: EffectKnobValue,
): boolean {
  const index = effects.findIndex(effect => effect.path === path);
  if (index < 0) {
    return false;
  }
  // A new object, so the driver's per-frame comparison sees the change.
  effects[index] = {
    ...effects[index],
    values: {...effects[index].values, [knob]: value},
  };
  return true;
}

/** One knob of the effect at `path`, else `fallback`: not playing, or unset. */
export function effectValueIn(
  effects: readonly AppliedEffectSpec[],
  path: string,
  knob: string,
  fallback: EffectKnobValue,
): EffectKnobValue {
  return (
    effects.find(effect => effect.path === path)?.values?.[knob] ?? fallback
  );
}
