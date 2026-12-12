// "Walks and jumps like a platformer" — the control scheme, as blocks.
//
// A PLATFORMER'S CONTROLS ARE AN ASSEMBLY, and that is the whole reason this is
// an enhancement rather than a row on the rule shelf. Three traits out of three
// different rules and one key binding: walking left and right, jumping, and
// hearing the keyboard at all. None of them is a platformer alone, and a
// learner who knows they want a character that runs and jumps should not have
// to know that jumping is a separate rule from walking and that both are
// separate from reading a key.
//
// It is the same assembly the stock "Platformer Player" is (`actors/stock/
// player`), and the difference is WHOSE ACTOR IT IS. Importing that gives a
// project a new actor with a stock drawing and a stock name; this gives the
// controls to the actor the learner already has — their picture, their kind,
// their file. A test holds the two to the same blocks, because written twice
// they would drift and the one that drifted would be the one nobody read.
//
// WHAT IT WRITES, all of it in the actor:
//
//   actors/<target>.actor    traits      Jumping#Jumps on the Jump Key
//                                        Arrow Keys#Moves Across
//
// and no code: the trait jumps when the game's jump key is pressed, which is
// what `rules/input` raises as `presses the jump key`.
//
// GRAVITY IS NOT ELECTED, and its absence is the point rather than an
// oversight. "Jumps" is written against "Affected by Gravity" and a trait
// brings its own dependencies, so electing both would say the same thing twice
// — the same reason the stock Player says neither. The rule still lands in the
// project, which is why `brings` names it: what a learner is told is what
// arrives, not which line said so.
//
// ACROSS, NOT DOWN. `Arrow Keys` has two traits and wanting one is not wanting
// the other (`rules/stock/arrows`): "Moves Across" is left and right, "Moves
// Down" is up and down for a game seen from above. A platformer that elected
// down would have an up arrow that flies and a down arrow that beats gravity
// into the floor, so this elects across and leaves the other for the top-down
// game it was written for.
//
// HANDLED, NOT POLLED. A jump is one moment — the frame the key goes down —
// and asking "is space held?" sixty times a second would jump again on every
// one of them. The walking is polled, inside the rule, because holding a
// direction IS a continuous thing to ask about.
//
// THE KEY IS THE GAME'S, `rules/input`'s `jump key`, so a game that jumps with
// W changes one setting, and the keys a game uses are found in one place.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

/** Jumping on the game's jump key, which brings gravity and the keyboard. */
const JUMPS = 'Jumping#JumpsOnTheJumpKeyTrait';
/** Walking. Across only — down is for a top-down game. */
const WALKS = 'Arrow Keys#MovesAcrossTrait';

/** In the order they are written into the file, and read out of it. */
const TRAITS = [JUMPS, WALKS];

/** The rules those traits come out of. Gravity arrives under Jumping. */
const RULES = ['Jumping', 'Arrow Keys', 'Input'];

export const platformerControlsEnhancement: Enhancement = {
  id: 'platformer-controls',
  // The ACTOR's: every trait and the binding land in its own data or in a hat
  // about it, and no world is touched. Where it stands and what it stands on
  // are the world's, and are the world's whether this is applied or not.
  subject: 'actor',
  name: 'Walks and jumps like a platformer',
  description:
    'Gives this actor the side-view control scheme: the left and right arrows walk it, the jump key makes it jump, and gravity pulls it down onto whatever is solid. The jump key is the game’s, space unless it says otherwise, so changing it is one setting. An actor that also elects “Moves Down” will fly rather than fall — that trait is for a game seen from above.',
  brings: [
    'Jumps',
    'Has Gravity',
    'Moves with Arrow Keys',
    'Reads the Keyboard',
  ],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return TRAITS.every(trait => wears(actor, trait));
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, RULES);

    return editActor(current, target, data => electTraits(data, TRAITS));
  },
};
