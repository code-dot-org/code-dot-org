// "Stays inside the scene" — the Boundaries rule's two traits as rows, the
// mirror of `wraps`: an actor that walks into an edge stops there instead of
// going off. One row elects both, which is what a player in a room wants;
// the other two are one direction each, for a platformer's player that
// stops at the sides and may still fall off the bottom. The three are one
// choice, so an actor holds one of them at a time.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

const ACROSS = 'Boundaries#StaysAcrossTrait';
const DOWN = 'Boundaries#StaysDownTrait';

/** Both of the rule's traits; a row wears some of them, and not the rest. */
const BOTH = [ACROSS, DOWN];

/**
 * A row electing `traits` and none of the rule's others: held while the actor
 * wears exactly those, so the three rows are one choice of which edges stop
 * it, and giving one replaces another.
 */
const staysRow = (
  id: string,
  traits: readonly string[],
  name: string,
  description: string,
  brings: readonly string[],
): Enhancement => ({
  id,
  subject: 'actor',
  name,
  description,
  brings,
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return BOTH.every(trait => wears(actor, trait) === traits.includes(trait));
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Boundaries']);
    return editActor(current, target, data =>
      electTraits(
        {
          ...data,
          traits: (data.traits ?? []).filter(
            trait => !BOTH.includes(trait) || traits.includes(trait),
          ),
        },
        [...traits],
      ),
    );
  },
  remove(source: MultiFileSource, target: EnhanceTarget) {
    return editActor(source, target, data => ({
      ...data,
      traits: (data.traits ?? []).filter(trait => !traits.includes(trait)),
    }));
  },
});

export const staysInsideEnhancement = staysRow(
  'stays-inside',
  [ACROSS, DOWN],
  'Stays inside the scene',
  'Stops this actor at every edge of the scene, so it can never walk, fall or be pushed off it. A paddle that may fall off the bottom wants only “Stops at the sides”.',
  ['Stays Across', 'Stays Down'],
);

export const staysAcrossEnhancement = staysRow(
  'stays-across',
  [ACROSS],
  'Stops at the sides',
  'Stops this actor at the left and right edges of the scene. The top and bottom are left alone, so it can still fall off the bottom.',
  ['Stays Across'],
);

export const staysDownEnhancement = staysRow(
  'stays-down',
  [DOWN],
  'Stops at the top and bottom',
  'Stops this actor at the top and bottom edges of the scene, and leaves the sides alone.',
  ['Stays Down'],
);
