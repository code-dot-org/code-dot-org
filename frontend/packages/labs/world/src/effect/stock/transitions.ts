// Transitions: one-shots for the screen, played as one scene ends and the
// next begins (specs/SCENE_TRANSITIONS_PLAN.md).
//
// Each is an Iris Wipe with its ends set, so a learner picks "close" and
// "open" by name rather than by which way round two percentages go.

import type {EffectDocument} from '../model/types';

import {irisWipeEffect} from './irisWipe';

/** Iris Wipe from `from` percent open to `to`, called `name`. */
const iris = (
  name: string,
  description: string,
  from: number,
  to: number,
): EffectDocument => ({
  ...irisWipeEffect,
  name,
  description,
  parameters: irisWipeEffect.parameters.map(parameter =>
    parameter.id === 'from'
      ? {...parameter, defaultValue: from}
      : parameter.id === 'to'
        ? {...parameter, defaultValue: to}
        : parameter,
  ),
});

export const irisCloseEffect = iris(
  'Iris Close',
  'Closes the screen down to a circle around its center, then black: the end of a scene.',
  100,
  0,
);

export const irisOpenEffect = iris(
  'Iris Open',
  'Opens the screen out from a circle around its center: the start of a scene.',
  0,
  100,
);
