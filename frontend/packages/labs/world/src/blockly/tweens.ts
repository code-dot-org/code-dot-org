// `play a tween on ⟨…⟩`: what its mouth holds, and how a `set` row inside
// it generates. A movement with a name is an actor's animation
// (specs/ANIMATION_EDITOR_PLAN.md, step 5).

import type {Blockly} from '@code-dot-org/blockly';

/**
 * The block that plays a tween with no name, described where it is used.
 *
 * What makes a `set` block a destination, and not a write, is being in its
 * mouth (`inTweenBody`).
 */
export const PLAY_TWEEN_HERE = 'world_play_tween_here';

/** How a tween moves between its ends, as its dropdown offers them. */
export const CURVE_OPTIONS: Array<[string, string]> = [
  ['steadily', 'linear'],
  ['starting slowly', 'ease-in'],
  ['ending slowly', 'ease-out'],
  ['slow at both ends', 'ease-in-out'],
];

/**
 * Whether this block is a tween's destination: in the mouth of `play a
 * tween on`.
 *
 * `getSurroundParent` for the mouth, which is a statement input: a block
 * chained below `play a tween on` is beside it, not in it.
 *
 * A handler ends it: inside a handler the subject is rebound and the block is
 * about a moment rather than about a destination.
 */
export const inTweenBody = (block: Blockly.Block): boolean => {
  for (
    let parent = block.getSurroundParent?.() ?? null;
    parent;
    parent = parent.getSurroundParent?.() ?? null
  ) {
    if (parent.type === PLAY_TWEEN_HERE) {
      return true;
    }
    if (parent.type.startsWith('world_on_')) {
      return false;
    }
  }
  return false;
};

/**
 * One row of a tween's mouth, as generated code.
 *
 * An ordinary `set` block generates a WRITE; inside a tween the same block
 * names a DESTINATION instead. Reusing the blocks rather than inventing a
 * `move ⟨property⟩ to ⟨value⟩` is what keeps the tween's vocabulary exactly
 * the vocabulary of properties — every rule's, every actor's own, and the
 * foundation's — with nothing to keep in step.
 *
 * `from` is not here. It is read when the tween is PLAYED, because a
 * destination is a fact about where to go and not about where you were.
 */
export const tweenStepCode = (property: string, to: string): string =>
  `{property: ${property}, to: ${to}},\n`;
