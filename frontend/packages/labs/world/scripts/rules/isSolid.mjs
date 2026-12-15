import {defineRule, moduleFor, param} from './dsl.mjs';

const rule = defineRule({
  name: 'Solid',
  ability: 'Is Solid',
  purpose: `**Solid** marks a thing nothing passes through: a wall, a floor, a door.

It does nothing by itself. Rules that move things read it: **Solid Bodies**
pushes a moving body back out of a solid one, and **Grid** refuses a step onto a
solid square. Each of them says \`is bumped by\` when it stops something.

A solid thing is not touched unless it also has **Can Collide**.`,
  header: `// "Is Solid" — the mark the movement rules read, and nothing else.
//
// Kept apart from Solid Bodies so a turn-based game can have walls without
// Collisions and Physics: the push-out is real-time work, the mark is not.`,
});

const solidTrait = rule
  .trait('Solid')
  .describe('Cannot pass through another solid thing, nor be passed through.');

/** The surface, as Solid Bodies reads it; a grid step ignores all three. */
export const bounciness = solidTrait.number('bounciness', 0);
export const friction = solidTrait.number('friction', 0);
export const drag = solidTrait.number('drag', 0);

/**
 * `when ⟨bumped⟩ is bumped by ⟨what bumped it⟩` — raised by whichever rule stopped it,
 * once as it arrives, not again while it stays pressed against this.
 */
export const bumpedBy = solidTrait.event(
  ['is bumped by', param('what bumped it', 'actor')],
  {simple: true, subject: 'bumped'},
);

/**
 * Solid Bodies' record of the bodies it pushed out of this one, this frame and
 * the last: the difference is what makes `is bumped by` a moment.
 */
export const pressedBy = solidTrait.actors('pressed by', {readonly: true});
export const pressedBefore = solidTrait.actors('pressed by before', {
  readonly: true,
});

export const Solid = rule.traitRef('Solid');

export default () => moduleFor(rule, 'isSolid');
