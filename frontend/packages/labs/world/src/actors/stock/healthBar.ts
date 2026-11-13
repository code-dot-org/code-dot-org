// "Health Bar" — a Progress Bar for showing health.
//
// IT HAS NO CODE. What moves it is the code of whatever it shows, or a
// screen's: `when this actor is damaged` in the actor (the Health
// enhancement writes that), or `when any ⟨Player⟩ is damaged` in the screen
// the bar sits on. A bar about another actor, heard in the bar's own code,
// was a handler nobody reading that actor's code would find
// (specs/ACTOR_SUBJECT_PLAN.md).
//
// WHERE IT SITS IS A SEPARATE QUESTION, deliberately. A bar in the corner of
// the screen shows the player and must not follow the player; a bar over an
// enemy's head must. So position is the project's, and a floating one is this
// actor with its `parent` set to the same thing (specs/PARENTING.md). One
// intention each. An earlier version used the rider's `attached to` for
// both, which made the commonest health bar there is — the one in the HUD —
// impossible to write.
//
// IT ACTS LIKE A PROGRESS BAR, which is the whole of what it has in common
// with one: the `Shows Progress` trait, the `fraction` it draws, the two
// colors it draws in, and the picture. That used to be a `use trait` row and a
// call to `progressBarDrawing()` — a share written in TypeScript, so a learner
// opening `healthBar.actor` saw a bar that happened to look like the other one
// and nothing saying it WAS one.
//
// It says so now, in a row they can read and delete (`ActorBuilder.actsLike`).
// The bar's own header already claimed "the whole claim of a Health Bar is
// that it IS a Progress Bar"; this is that claim in the file.
//
// AND IT IS STILL NOT ONE. `any ⟨Progress Bar⟩` asks what an instance was
// placed from, so a Health Bar is never among them — a world's `set fraction
// of ⟨any ⟨Progress Bar⟩⟩` does not reach into the health bars. What carries
// is the trait, which is the relationship that asks what a thing can do.

import {actorDocument} from '../actorDocument';

export const healthBarActor = actorDocument({
  name: 'Health Bar',
  actsLike: 'actors/progressBar',
  icon: 'health',
});
