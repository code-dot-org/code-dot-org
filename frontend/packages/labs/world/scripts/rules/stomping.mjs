import {CanMove, position, velocity} from './builtins.mjs';
import {CanCollide, collisionSizeOf, contacts} from './collisions.mjs';
import {
  add,
  atMost,
  axisOf,
  both,
  defineRule,
  doc,
  filter,
  forEach,
  hasTrait,
  minus,
  moduleFor,
  moreThan,
  n,
  over,
  param,
  thisActor,
  times,
  vector,
  when,
} from './dsl.mjs';
import {HasHealth, spare} from './health.mjs';

const rule = defineRule({
  name: 'Stomping',
  ability: 'Has Stomping',
  purpose: `**Stomping** is a way of touching: something that stomps comes down on top
of something that can be stomped.

Give the stomper **Stomps** and what it lands on **Can Be Stomped**. Two traits,
as collecting is, so that a crate falling on an enemy is not a stomp unless it
is meant to be. A stomp raises \`stomps\` on one side and \`is stomped by\` on
the other, and sends the stomper back up. What it MEANS is the game's: hurting
the stomped thing, angering it, or nothing at all are handlers.

A stomper standing on something that deals damage is spared from it, through
Health's \`is spared from\`, for as long as it stays on top.`,
  header: `// "Has Stomping" — coming down on top of something, and being told so.
//
// Its own rule rather than part of Collisions, so a game that only collects
// does not carry it. It reads Collisions' contacts and asks Health to spare a
// stomper; Health knows nothing of stomping.`,
});
rule.uses('Collisions');
rule.uses('Health');

const stomps = rule
  .trait('Stomps')
  .describe('Stomps what it lands on top of, if that can be stomped.');
stomps.uses(CanCollide);
stomps.uses(CanMove);
stomps.expects(rule.traitRef('Can Be Stomped'), 'can be stomped', 'What');

/**
 * How hard a stomp sends it back up, in the units a jump is. Its own: a
 * hero bounces, and a crate or a rock given none lands with its weight.
 */
const stompBounce = stomps.number('stomp bounce', 3, {
  simple: true,
  words: {none: 0, low: 2, medium: 3, high: 5},
});

const stompable = rule
  .trait('Can Be Stomped')
  .describe('Is told when something that stomps lands on top of it.');
stompable.uses(CanCollide);
stompable.expects(rule.traitRef('Stomps'), 'can stomp on this');

/**
 * How much of a stomper's bounce it gives back: one is all of it, nothing
 * is a thing that is landed on and stays landed on, two a thing that springs.
 * Multiplied, so a stomper that does not bounce bounces off nothing.
 */
const springiness = stompable.number('springiness', 1, {
  simple: true,
  words: {none: 0, normal: 1, extra: 2},
});

/** `when ⟨Hero⟩ stomps ⟨what⟩`, and `when ⟨Blob⟩ is stomped by ⟨who⟩`. */
const stompsIt = stomps.event(
  ['stomps', param('what', 'actor', {wears: rule.traitRef('Can Be Stomped')})],
  {
    simple: true,
  },
);
const stompedBy = stompable.event(
  ['is stomped by', param('who', 'actor', {wears: rule.traitRef('Stomps')})],
  {
    simple: true,
  },
);

/**
 * Whether one actor's feet are above another's middle: it came down on top
 * of it, rather than walking into its side. Two of a size side by side have
 * their feet level, which is below the other's middle.
 */
export const feetAbove = (upper, lower) =>
  atMost(
    add(
      position.y(upper),
      over(axisOf('y', collisionSizeOf({sizeActor: upper})), n(2)),
    ),
    position.y(lower),
  );

/** Whether `upper` is stomping `lower`: it can, the other can be, and it is on top. */
export const isStomping = (upper, lower) =>
  both(
    both(
      hasTrait(upper, rule.traitRef('Stomps')),
      hasTrait(lower, rule.traitRef('Can Be Stomped')),
    ),
    feetAbove(upper, lower),
  );

const bounce = rule.local('bounce', 'Number');
/** What has just arrived against this, which `starts touching` carries. */
const lander = () => ({type: 'world_object_actor'});

stompable.reacts('world_on_Collisions_StartsTouchingEvent', [
  doc(
    'On ARRIVING, not every frame it rests there: one landing is one stomp. A reaction to `starts touching` rather than a step, because that is said once contacts are known, and a step in their own phase could read them before or after. The stomper is sent back up before anyone is told, so a handler that removes this actor still leaves a stomper that bounced.',
  ),
  when([
    [
      isStomping(lander(), thisActor()),
      [
        bounce.let(
          times(stompBounce.of(lander()), springiness.of(thisActor())),
        ),
        doc(
          'No bounce is no push at all: a rock that stomps keeps the fall it had, rather than being stopped for a frame.',
        ),
        when([
          [
            moreThan(bounce.get(), n(0)),
            [
              velocity.set(
                lander(),
                vector(
                  axisOf('x', velocity.of(lander())),
                  minus(n(0), bounce.get()),
                ),
              ),
            ],
          ],
        ]),
        stompedBy({who: lander()}, thisActor()),
        stompsIt({what: thisActor()}, lander()),
      ],
    ],
  ]),
]);

const under = rule.local('under', 'Actor');

stomps.step('spare what it stands on', 'settle', [
  doc(
    'Before Health checks for damage, which is in `react`: on every frame it is on top, not only the one it landed, so a stomper that rests there is not hurt a frame later.',
  ),
  when([
    [
      hasTrait(thisActor(), HasHealth),
      [
        forEach(under, {
          from: filter(under, {
            from: contacts.of(thisActor()),
            where: isStomping(thisActor(), under.get()),
          }),
          body: [spare({spareFrom: under.get()}, thisActor())],
        }),
      ],
    ],
  ]),
]);

export default () => moduleFor(rule, 'stomping');
