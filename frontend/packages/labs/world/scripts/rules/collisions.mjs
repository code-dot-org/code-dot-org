import {
  CanMove,
  Positional,
  intrinsicSize,
  position,
  scale,
  velocity,
} from './builtins.mjs';
import {
  absolute,
  add,
  allWithTrait,
  anyOf,
  atMost,
  both,
  axisOf,
  clearActors,
  noActors,
  defineRule,
  doc,
  equals,
  filter,
  forEach,
  give,
  hasTrait,
  isIn,
  lessThan,
  minus,
  moduleFor,
  moreThan,
  n,
  not,
  note,
  over,
  param,
  pushActor,
  thisActor,
  times,
  vector,
  extremeActor,
  vectorLength,
  vectorTimes,
  when,
  withTraitNear,
} from './dsl.mjs';

const rule = defineRule({
  name: 'Collisions',
  ability: 'Notices Collisions',
  purpose: `**Collisions** works out who is touching whom, once, for everybody.

It only *notices*. What to do about a touch — push apart, land on it, take
damage, collect it — belongs to whichever rule reads the list, which is why
this is its own rule rather than part of any of them.

Give anything that should be noticed **Can Collide**. Most other rules here
need it.`,
  header: `// "Notices Collisions" — who is touching whom, worked out once.
//
// It only NOTICES. What to do about a contact — push apart, land, take damage,
// collect a coin — belongs to whoever reads the list, which is why this rule
// and Solid Bodies are two rules rather than one.
//
// It runs in \`touch\`, after positions have been integrated and before anything
// responds: an overlap is a fact about where things ARE, so it has to be worked
// out from where they ended up.`,
});
rule.uses('Physics');

const canCollide = rule
  .trait('Can Collide')
  .describe('Notices what it touches, and when it stops touching.');
canCollide.uses(Positional);

/** Set it yourself, or leave it at zero and let the picture decide. */
const box = canCollide.point('size', {x: 0, y: 0});
/**
 * Whether this actor is there as far as touching is concerned.
 *
 * ONE LEVER FOR EVERY RULE THAT READS A CONTACT, which is the reason it is
 * here rather than on each of them. "This wall is switched off" has to mean
 * that it stops blocking (`Solid`), stops holding things up (`Acts as
 * Ground`), stops being a floor with an opinion (`Surfaces`), stops hurting
 * (`Health`) and stops being collectable — and every one of those is written
 * as "for each thing I am touching". Turning the contact off turns all of
 * them off at once, and no rule has to learn a word for it.
 *
 * A TRAIT CANNOT BE TAKEN AWAY at runtime, which is the other half of why this
 * exists. A wall that a switch removes is not an actor that stops electing
 * `Solid`; it is an actor that is still exactly what it was and is not in the
 * way this moment.
 *
 * It hides the actor from BOTH sides. A body that passes through things has no
 * contacts of its own, and appears in nobody else's — the asymmetric version
 * of this is a wall that a player walks through while the wall insists it is
 * being stood on.
 */
const passable = canCollide.boolean('passes through things', 'false');
/** Everything this actor is touching, as of this tick. Written by the step. */
const contacts = canCollide.actors('contacts', {readonly: true});

export const CanCollide = rule.traitRef('Can Collide');
export {box as size, contacts, passable};

/**
 * How far the BIGGEST collider in the world reaches from its middle.
 *
 * Half its diagonal, which is what makes the question below a safe one to ask
 * with a radius. Two boxes overlap when their middles are close on both axes,
 * so if they overlap their middles are within `‖(ax,ay)‖ + ‖(bx,by)‖` of each
 * other — my half-diagonal plus theirs. Nobody knows whose "theirs" until the
 * answer comes back, so the biggest one in the world stands in for it: too wide
 * is a longer list to sift, and too narrow would MISS a collision, which is the
 * one thing a broadphase may never do.
 *
 * Worked out once a frame, in a single pass over the colliders, which is the
 * whole of what this addition costs against the n² it removes.
 *
 * Read-only: the step owns it. A project setting it by hand would be telling
 * the world a lie about how big things are, and the lie would present as
 * collisions that stopped happening at a distance.
 */
const reach = rule.number('biggest reach', 0, {readonly: true});

const working = rule.local('box', 'Vector');

/**
 * How big an actor is for bumping.
 *
 * Three answers in order of preference, because an actor may have said nothing:
 * what you set, what its picture is, and failing both a 32 by 32 square.
 */
export const collisionSizeOf = rule.block({
  returns: 'vector',
  description:
    'How big this actor is for bumping: its size, its picture, or 32 by 32.',
  say: ['collision size of', param('sizeActor', 'actor')],
  body: ({sizeActor}) => {
    /** Whether we have a real box yet — zero on either axis means we do not. */
    const decided = both(
      moreThan(axisOf('x', working.get()), n(0)),
      moreThan(axisOf('y', working.get()), n(0)),
    );
    return [
      doc(
        'How big is this actor for bumping into things? First choice: the size you set on the actor yourself.',
      ),
      note('A solid wall need not collide, and then has no size of its own.'),
      working.let(vector(n(0), n(0))),
      when([
        [
          hasTrait(sizeActor.get(), CanCollide),
          [working.set(vector(box.x(sizeActor.get()), box.y(sizeActor.get())))],
        ],
      ]),
      note('If you left it at 0, use the size of the picture instead.'),
      when([
        [
          not(decided),
          [
            working.set(
              vector(
                intrinsicSize.x(sizeActor.get()),
                intrinsicSize.y(sizeActor.get()),
              ),
            ),
          ],
        ],
      ]),
      note('And if there is no picture either, use a 32 by 32 square.'),
      when([[not(decided), [working.set(vector(n(32), n(32)))]]]),
      note(
        'Bigger or smaller actors get bigger or smaller boxes: multiply by scale.',
      ),
      give(
        vectorTimes(
          working.get(),
          vector(
            absolute(scale.x(sizeActor.get())),
            absolute(scale.y(sizeActor.get())),
          ),
        ),
      ),
    ];
  },
});

const boxA = rule.local('boxA', 'Vector');
const boxB = rule.local('boxB', 'Vector');

/** Whether two boxes overlap: their middles are close on both axes. */
export const isTouching = rule.block({
  returns: 'boolean',
  description: 'Whether these two actors’ boxes are overlapping right now.',
  say: [
    param('a', 'actor', {wears: rule.traitRef('Can Collide')}),
    'is touching',
    param('b', 'actor', {wears: rule.traitRef('Can Collide')}),
  ],
  body: ({a, b}) => {
    const closeOn = which =>
      lessThan(
        absolute(
          minus(position.axis(which, a.get()), position.axis(which, b.get())),
        ),
        over(add(axisOf(which, boxA.get()), axisOf(which, boxB.get())), n(2)),
      );
    return [
      note(
        'Two boxes overlap when their middles are close on BOTH directions.',
      ),
      note(
        'Close enough means: less than half of one box plus half of the other.',
      ),
      boxA.let(collisionSizeOf({sizeActor: a.get()})),
      boxB.let(collisionSizeOf({sizeActor: b.get()})),
      give(both(closeOn('x'), closeOn('y'))),
    ];
  },
});

const body = rule.local('body', 'Actor');
const other = rule.local('other', 'Actor');
const found = rule.local('found', 'Actor');
const widest = rule.local('widest', 'Actor');

/** Half the diagonal of an actor's collision box. */
const halfDiagonal = who =>
  over(vectorLength(collisionSizeOf({sizeActor: who})), n(2));

rule.step('find', 'touch', [
  doc(
    'Who is touching whom, worked out once and written down. What to DO about it belongs to whoever reads this. First: how far the biggest collider reaches, which is what makes the neighborhood below wide enough to be safe. Nothing to collide with is a reach of nothing — asked first, because the biggest of no actors is not an actor to measure.',
  ),
  reach.set(n(0)),
  when([
    [
      anyOf(allWithTrait(CanCollide)),
      [
        reach.set(
          halfDiagonal(
            extremeActor(widest, {
              from: allWithTrait(CanCollide),
              end: 'most',
              key: halfDiagonal(widest.get()),
            }),
          ),
        ),
      ],
    ],
  ]),
  forEach(body, {
    from: allWithTrait(CanCollide),
    body: [
      found.let(noActors()),
      doc(
        'ASKED OF THE WORLD, not walked. Pairing every collider with every other one is n² a frame, and a thousand actors is a million questions; this asks the index for the few whose middles are near enough to be able to overlap, and the test below is the same test it always was.',
      ),
      forEach(other, {
        from: filter(other, {
          from: withTraitNear(
            CanCollide,
            add(halfDiagonal(body.get()), reach.of()),
            vector(position.x(body.get()), position.y(body.get())),
          ),
          where: both(
            not(equals(other.get(), body.get())),
            not(passable.of(other.get())),
          ),
        }),
        body: [
          when([
            [
              isTouching({a: body.get(), b: other.get()}),
              [pushActor(found, other.get())],
            ],
          ]),
        ],
      }),
      doc(
        '…and it touches nothing either, which is the other half: the one-sided version of this is a wall a player walks through while the wall goes on insisting it is being stood on.',
      ),
      when([[passable.of(body.get()), [clearActors(found)]]]),
      contacts.set(body.get(), found.get()),
    ],
  }),
]);

/**
 * What was touching this actor at the END of the last tick.
 *
 * The one thing a contact set cannot answer about itself: `contacts` says who
 * is touching now, and "now" is true every frame an overlap lasts. Comparing
 * the two is what turns a state into the moments it begins and ends.
 *
 * Read-only, and written by the step below rather than by `find`: it has to be
 * updated AFTER the comparison, so a rule that wrote it where the contacts are
 * worked out would erase the very thing being compared against.
 */
const contactsBefore = canCollide.actors('contacts before', {readonly: true});

/**
 * Contact as MOMENTS, not as a state — and the sets those moments are about.
 *
 * `is touching` and `contacts` are both polls: true for every frame an overlap
 * lasts. That is the honest answer to the question they ask, and it is the
 * wrong shape for almost everything a game does about a collision — a brick
 * that scores while it is being touched scores sixty times, and a bounce
 * applied every frame of an overlap is not a bounce.
 *
 * So: the same edge pair as everywhere else here. `rules/input` turns held keys
 * into `presses`/`releases`, Gravity turns falling into `starts`/`stops
 * falling`, and this turns an overlap into its two ends.
 *
 * ONE EVENT PER CONTACT, carrying the actor — the same shape `rules/input` uses
 * when it raises its key event once per key it is looping over. A first draft
 * raised one event per FRAME in which anything new arrived, which is a
 * different thing wearing the same name: a ball clipping two bricks in one
 * frame started touching twice and would have been told once.
 *
 * The handler reads what arrived with `event value`, which is untyped for
 * exactly this reason and so plugs into any actor socket:
 *
 *     when ⟨this actor⟩ starts touching
 *       if ⟨event value⟩ is a ⟨Brick⟩ → remove actor ⟨event value⟩
 *
 * The lists stay, because they answer a question the events cannot: what is
 * true NOW, pollable from a step the way `contacts` is. An event is a moment
 * that has passed by the time anything else looks.
 */
const newlyTouching = canCollide.actors('newly touching', {readonly: true});
const noLongerTouching = canCollide.actors('no longer touching', {
  readonly: true,
});

// `touched`: what the hat's other actor is called, the one touched.
export const startsTouching = canCollide.event([
  'starts touching',
  param('touched', 'actor', {wears: rule.traitRef('Can Collide')}),
]);
export const stopsTouching = canCollide.event([
  'stops touching',
  param('touched', 'actor', {wears: rule.traitRef('Can Collide')}),
]);

const met = rule.local('met', 'Actor');
const gone = rule.local('gone', 'Actor');
const arrived = rule.local('arrived', 'Actor');
const left = rule.local('left', 'Actor');
const told = rule.local('told', 'Actor');
const untold = rule.local('untold', 'Actor');

// In `react`, after `touch` has worked out the contacts and `settle` has pushed
// bodies apart. Both halves of that matter. Running before `touch` would compare
// against contacts nobody had computed yet; running before `settle` would raise
// the event while the actors were still overlapping, so a handler setting a
// velocity would have it overwritten by the push-out a moment later — which is
// exactly what steering a ball off a paddle has to survive.
canCollide.step('notice contacts', 'react', [
  note('Touching now and not before: those arrived this frame.'),
  arrived.let(noActors()),
  forEach(met, {
    from: filter(met, {
      from: contacts.of(thisActor()),
      where: not(isIn(met.get(), contactsBefore.of(thisActor()))),
    }),
    body: [pushActor(arrived, met.get())],
  }),
  note('Touching before and not now: those left.'),
  left.let(noActors()),
  forEach(gone, {
    from: filter(gone, {
      from: contactsBefore.of(thisActor()),
      where: not(isIn(gone.get(), contacts.of(thisActor()))),
    }),
    body: [pushActor(left, gone.get())],
  }),
  note(
    'Write the lists down BEFORE raising anything: a handler may read them.',
  ),
  newlyTouching.set(thisActor(), arrived.get()),
  noLongerTouching.set(thisActor(), left.get()),
  note('One event per contact, carrying the actor it is about.'),
  forEach(told, {
    from: arrived.get(),
    body: [startsTouching({touched: told.get()}, thisActor())],
  }),
  forEach(untold, {
    from: left.get(),
    body: [stopsTouching({touched: untold.get()}, thisActor())],
  }),
  note('Last of all, move the goalposts for the next comparison.'),
  contactsBefore.set(thisActor(), contacts.of(thisActor())),
]);

// ── Stomping ─────────────────────────────────────────────────────────────────
//
// A way of touching: something that stomps comes down on top of something
// that can be stomped. Two traits, as collecting is, so that a crate falling
// on an enemy is not a stomp and nothing has to say which things count.
//
// IT ONLY SAYS SO. A stomp raises an event on each side and sends the stomper
// back up; what it MEANS is the game's. Hurting the stomped thing, angering
// it, or doing nothing until some condition is met are all handlers on
// `is stomped by`, and a rule that took health off would have decided.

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

/**
 * Whether `upper` is stomping `lower`: for a rule that must not treat that
 * touch as any other, as Health does not hurt a stomper with it.
 */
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

export default () => moduleFor(rule, 'collisions');
