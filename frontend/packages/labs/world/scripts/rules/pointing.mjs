// What is under the pointer, as blocks.
//
// Shared by the two rules that ask: Mouse, which decides what a press landed
// on, and Gestures, which decides what a drag began on. It was written out in
// Mouse and copied nowhere; the second asker is what makes it a function.
//
// A BOX, not the picture. What is under the pointer is worked out from where
// the actor is and how big it is drawn, which is what every other question
// about an actor's extent uses (`collision size of`, `bounds`, `wrap`). A
// transparent corner counts as a hit, which is the same bargain collisions
// already make and the one a learner already has a feel for.

import {intrinsicSize, position, rotation, scale} from './builtins.mjs';
import {
  absolute,
  add,
  atMost,
  axisOf,
  both,
  canBeReached,
  cosine,
  minus,
  mousePosition,
  moreThan,
  n,
  over,
  pick,
  showsAtPointer,
  sine,
  times,
} from './dsl.mjs';

/** What an actor with no measured picture is assumed to be, per `collisions`. */
const ASSUMED_SIZE = 32;

/**
 * Half the actor's drawn size on one axis — how far its middle reaches.
 *
 * The same arithmetic `bounds` does, and for the same two reasons: an intrinsic
 * size of zero means "nobody has measured this picture" rather than "no size",
 * and `absolute` because a scale of -1 is how a sprite is flipped to face the
 * other way — left as it comes, a flipped actor would have a negative
 * half-width and be unclickable on the side it is facing.
 */
const halfSize = (which, subject) =>
  over(
    times(
      pick(
        moreThan(intrinsicSize.axis(which, subject), n(0)),
        intrinsicSize.axis(which, subject),
        n(ASSUMED_SIZE),
      ),
      absolute(scale.axis(which, subject)),
    ),
    n(2),
  );

/** How far the pointer is from the actor's middle, on one SCREEN axis. */
const offset = (which, subject) =>
  minus(axisOf(which, mousePosition()), position.axis(which, subject));

/**
 * …and the same offset said in the ACTOR's own axes, which is what makes a
 * turned actor's box turn with it.
 *
 * A BOX TEST ONLY WORKS IN THE BOX'S OWN FRAME. Comparing screen distances
 * against half the width is the right test for an actor square on and the
 * wrong one for every other: a button turned forty-five degrees kept a hit
 * box that was still square to the screen, so its corners answered clicks it
 * does not cover and its own corners answered nothing. Rotating the OFFSET is
 * the whole fix, and it is the same arithmetic the scene editor's resize does
 * in the other direction (`sceneEditor/rotatedResize`).
 */
const localOffset = (which, subject) => {
  const turn = rotation.of(subject);
  const dx = offset('x', subject);
  const dy = offset('y', subject);
  return which === 'x'
    ? add(times(dx, cosine(turn)), times(dy, sine(turn)))
    : minus(times(dy, cosine(turn)), times(dx, sine(turn)));
};

/** Whether the pointer is inside the actor's box, one axis at a time. */
const withinAxis = (which, subject) =>
  atMost(absolute(localOffset(which, subject)), halfSize(which, subject));

/**
 * Whether the pointer HITS this actor: over it, and allowed to be.
 *
 * THE REACHABILITY IS IN HERE rather than at the call sites, and that is
 * deliberate. Both askers want the same thing — what a press landed on, what
 * a drag began on — and a hit test that answered "yes" for an actor behind a
 * dialog would be answering a question nobody asks. Putting it here is also
 * one place to be right instead of two to remember, which is exactly the bug
 * this fixes: a key on the on-screen keyboard was pressing the button on the
 * screen behind it (`World.canReach`, specs/MODALITY_PLAN.md). A child a
 * Scroll View has scrolled out of its window is not hit either, though it is
 * still where its position says (`World.showsAtPointer`).
 */
export const under = subject =>
  both(
    both(withinAxis('x', subject), withinAxis('y', subject)),
    both(canBeReached(subject), showsAtPointer(subject)),
  );
