import {CanMove, position, rotation, velocity} from './builtins.mjs';
import {CanCollide} from './collisions.mjs';
import {
  add,
  anyOf,
  atLeast,
  axisOf,
  both,
  defineRule,
  doc,
  either,
  equals,
  give,
  hasTrait,
  lessThan,
  minus,
  moduleFor,
  moreThan,
  n,
  no,
  not,
  note,
  param,
  pick,
  time,
  times,
  thisActor,
  vector,
  vectorDirection,
  vectorFromAngle,
  vectorLength,
  vectorMinus,
  vectorOver,
  vectorTimes,
  when,
  yes,
} from './dsl.mjs';

const rule = defineRule({
  name: 'Steering',
  ability: 'Chases and Flees',
  purpose: `**Steering** is an actor that goes after another one — or runs away.

The smallest rule that makes an actor *behave*. Everything else here is about
what happens *to* a thing; this is a thing with an intention.

Give a hunter **Chases** and a coward **Flees**, say who, and set how fast. In
a room with walls, Path is the smarter cousin.`,
  header: `// "Chases and Flees" — an actor that goes after another one.
//
// Nothing in the library made an actor BEHAVE. Every other rule is about what
// happens to a thing — it falls, it bumps, it is carried by the arrow keys —
// and an enemy that follows the player had to be written by hand, per frame, in
// the learner's own blocks. This is the smallest rule that changes that.
//
// The camera has had this since it existed ("Follows an Actor", with easing and
// a deadzone beside it). This is the same idea one level down, and the same
// shape: a property naming what to follow, a step that reads it, and nothing
// clever in between.
//
// TWO abilities, because chasing and fleeing want different numbers. A chaser
// stops when it is close enough; a fleer only runs when the thing is too near.
// The same actor may elect both — a wolf that hunts the sheep and runs from the
// farmer — and the two steps compose the way any two do, which is to say the
// last one to run wins the frame. That is worth knowing and is not worth
// preventing: an actor told to do two contradictory things is a thing a learner
// can see and fix.
//
// IT SETS VELOCITY, so it composes with everything Physics already does —
// solid bodies stop a chaser at a wall, drag slows it, and \`position before\`
// still means what it meant. It does not move anything itself.
//
// \`chases up and down\` is what lets one rule serve two genres. In a top-down
// game a chaser should move on both axes; in a platformer it should walk toward
// you and let gravity own the vertical, which is exactly what Arrow Keys does
// ("we only set sideways speed — up and down belongs to gravity"). Turning it
// off leaves the vertical alone.
//
// \`turn to face ⟨actor⟩\` is here because the maths blocks grew
// \`direction of ⟨…⟩\` for it. Writing this rule is what found that gap: rotation
// is degrees, the way to a point is an arctangent, and the language had no
// arctangent — no angle-of-a-vector block of any kind — so aiming, thrust and
// look-at were all unsayable. The fix belonged in the maths blocks rather than
// in this rule, and once it landed the block was four lines.`,
});
rule.uses('Physics');
// Its bodies stop at walls; a wall alone no longer brings the push-out.
rule.uses('Solid Bodies');
rule.uses('Collisions');

const chases = rule
  .trait('Chases')
  .describe('Goes after another actor until it is close enough.');
chases.uses(CanMove);
const flees = rule
  .trait('Flees')
  .describe('Runs from another actor when it comes too near.');
flees.uses(CanMove);

export const Chases = rule.traitRef('Chases');
export const Flees = rule.traitRef('Flees');

/**
 * How far apart two actors are, in pixels.
 *
 * Here rather than in the maths blocks because steering is what wants it, and
 * because it had nowhere else to live: the language could ask for "the actor
 * with the least ⟨something⟩" and had no way to say the something a game
 * actually sorts by (specs/ACTOR_LISTS.md). `the actor ⟨e⟩ in ⟨any Enemy⟩ with
 * the least ⟨distance from ⟨this actor⟩ to ⟨e⟩⟩` is the sentence this makes
 * possible, and it is the one every game with an enemy wants first.
 *
 * PIXELS, like every other length here — positions are pixels and speeds are
 * units (engine/core/units), and a distance is a position thing.
 */
/**
 * The vector from one actor to another — what everything here is built on.
 *
 * Its length is the distance, its direction is the way to face, and divided by
 * its length it is the way to walk. Three questions, one subtraction.
 */
const apart = rule.block({
  returns: 'vector',
  description: 'The vector from the first actor to the second.',
  say: ['from', param('a', 'actor'), 'to', param('b', 'actor')],
  body: ({a, b}) => [
    doc(
      '**Subtracting one position from another.** The arrow from `a` to `b` is `(b.x - a.x, b.y - a.y)`: how far you would have to travel across, and how far down, to get from one to the other.\n\nEverything else in this rule is built on it. Its LENGTH is the distance between them, its DIRECTION is the way one lies from the other, and dividing it by its own length gives a step of exactly one pixel that way.',
    ),
    give(
      vector(
        minus(position.x(b.get()), position.x(a.get())),
        minus(position.y(b.get()), position.y(a.get())),
      ),
    ),
  ],
});

const distance = rule.block({
  returns: 'number',
  description: 'How far apart two actors are, in pixels.',
  say: ['distance from', param('a', 'actor'), 'to', param('b', 'actor')],
  body: ({a, b}) => [
    doc(
      '**Pythagoras.** The arrow from `a` to `b` has an across part and a down part; they meet at a right angle, so the straight-line distance is `sqrt(across^2 + down^2)` — which is what taking the length of the vector does.',
    ),
    give(vectorLength(apart({a: a.get(), b: b.get()}))),
  ],
});

/**
 * `⟨me⟩ turn to face ⟨you⟩` — point at another actor.
 *
 * This could not be written until the maths blocks grew `direction of ⟨…⟩`:
 * rotation is degrees, the way to a point is an arctangent, and the language
 * had no arctangent of any kind. It is here rather than under a trait because
 * facing is not a thing you elect — anything with a rotation can do it, and a
 * turret that never moves wants it most.
 */
rule.block({
  returns: 'none',
  description: 'Turn this actor to point at another one.',
  say: [param('turner', 'actor'), 'turn to face', param('target', 'actor')],
  body: ({turner, target}) => [
    doc(
      '**Which way is that?** Take the arrow from this actor to the other one and ask for its direction — the angle whose tangent is `down / across`, worked out so that it comes back right in all four quarters of the circle.\n\nThat is an arctangent, and this block could not be written until the maths blocks grew one. Rotation is degrees, and the direction of a vector is exactly the degrees to turn to.',
    ),
    rotation.set(
      turner.get(),
      vectorDirection(apart({a: turner.get(), b: target.get()})),
    ),
  ],
});

/** Who to go after. Empty until something says, which is the usual first frame. */
const quarry = chases.actor('actor to chase');
/** How fast, in units per second — `1.5` is a brisk walk. */
const chaseSpeed = chases.number('chase speed', 1.5, {
  simple: true,
  words: {slow: 0.5, medium: 1, fast: 1.5},
});
/**
 * How close is close enough, in pixels.
 *
 * Zero means "stand on top of it", which is what a homing missile wants and
 * what a wolf does not: a chaser with no gap jitters on the spot, overshooting
 * and turning round every frame. Anything with a body wants a gap about as big
 * as the two bodies.
 */
const keepAway = chases.number('keep distance', 0);
/**
 * Whether to chase vertically as well as sideways.
 *
 * On for a top-down game. OFF for a platformer, where walking toward the player
 * and letting gravity own the vertical is the whole of what a ground enemy
 * does — and setting the vertical would be a chaser that flies.
 */
const chaseBothWays = chases.boolean('chases up and down', true);
/**
 * How near its quarry has to be before it gives chase, in pixels; nothing
 * means from anywhere. What turns a chaser into a guard: it minds its own
 * business until somebody comes close, and gives up when they get away.
 */
const sightRange = chases.number('sight range', 0, {
  simple: true,
  words: {anywhere: 0, near: 120, far: 300},
});
/** Whether it is giving chase now, so that starting and stopping are moments. */
const chasing = chases.boolean('chasing', 'false', {readonly: true});

/** `when ⟨Bat⟩ notices ⟨whom⟩`, and `when ⟨Bat⟩ loses sight of ⟨whom⟩`. */
const noticesIt = chases.event(['notices', param('whom', 'actor')], {
  simple: true,
});
const losesIt = chases.event(['loses sight of', param('whom', 'actor')], {
  simple: true,
});

/** Who to run from. */
const threat = flees.actor('actor to avoid');
/** How fast, in units per second. */
const fleeSpeed = flees.number('flee speed', 1.5);
/**
 * How close is too close, in pixels.
 *
 * A fleer that always ran would leave the level. This is the range it notices
 * the threat at; outside it, it does nothing and whatever else moves it can.
 */
const safeDistance = flees.number('safe distance', 200);

/**
 * The vertical this chaser should take, given the one it is heading with.
 *
 * The whole of `chases up and down` in one expression: take the heading's
 * vertical when it chases that way, and otherwise leave whatever the actor
 * already had — which is gravity's, and is why a ground enemy walks instead of
 * flying at you.
 */
const verticalOf = (heading_, who) =>
  pick(
    chaseBothWays.of(who),
    axisOf('y', heading_),
    axisOf('y', velocity.of(who)),
  );

const gap = rule.local('gap', 'Number');
const heading = rule.local('heading', 'Vector');

/**
 * The unit vector from `here` to `there`, given the distance between them.
 *
 * The distance is passed in rather than measured again: the callers have it
 * already, and it is the one number that must not be recomputed, since dividing
 * by a DIFFERENT measurement than the one that was tested for zero is how a
 * step ends up dividing by zero.
 */
const towards = rule.block({
  returns: 'vector',
  description: 'A one-pixel step from the first actor toward the second.',
  say: [
    'from',
    param('here', 'actor'),
    'toward',
    param('there', 'actor'),
    'over',
    param('gapBetween', 'number'),
  ],
  body: ({here, there, gapBetween}) => [
    doc(
      '**Making an arrow one pixel long.** Divide a vector by its own length and what is left points the same way but measures one — a `unit vector`. Multiply that by a speed and you have a step of exactly that speed in exactly that direction.\n\nThe length is passed in rather than worked out here because the caller has already measured it, and a square root is not worth doing twice in a frame for every chaser in the level.',
    ),
    give(vectorOver(apart({a: here.get(), b: there.get()}), gapBetween.get())),
  ],
});

chases.step('chase', 'push', [
  note('Nothing to chase is the state every chaser starts in.'),
  when([
    [
      anyOf(quarry.of(thisActor())),
      [
        gap.let(distance({a: thisActor(), b: quarry.of(thisActor())})),
        doc(
          'In sight, or not: a sight range of nothing sees from anywhere. Noticing and losing sight are each said once, on the frame it changes, and a chaser that has lost its quarry stops where it is rather than gliding on at the speed it last had. After that its velocity is left alone, for whatever else moves it.',
        ),
        when(
          [
            [
              either(
                equals(sightRange.of(thisActor()), n(0)),
                lessThan(gap.get(), sightRange.of(thisActor())),
              ),
              [
                when([
                  [
                    not(chasing.of(thisActor())),
                    [
                      chasing.set(thisActor(), yes()),
                      noticesIt({whom: quarry.of(thisActor())}, thisActor()),
                    ],
                  ],
                ]),
              ],
            ],
          ],
          [
            when([
              [
                chasing.of(thisActor()),
                [
                  chasing.set(thisActor(), no()),
                  velocity.set(
                    thisActor(),
                    vector(n(0), verticalOf(vector(n(0), n(0)), thisActor())),
                  ),
                  losesIt({whom: quarry.of(thisActor())}, thisActor()),
                ],
              ],
            ]),
          ],
        ),
        when(
          [
            [
              both(
                chasing.of(thisActor()),
                moreThan(gap.get(), keepAway.of(thisActor())),
              ),
              [
                note('Head for it at the chase speed.'),
                heading.let(
                  vectorTimes(
                    towards({
                      here: thisActor(),
                      there: quarry.of(thisActor()),
                      gapBetween: gap.get(),
                    }),
                    chaseSpeed.of(thisActor()),
                  ),
                ),
                doc(
                  'Sideways always; up and down only if it is that kind of chaser — otherwise the vertical is gravity’s.',
                ),
                velocity.set(
                  thisActor(),
                  vector(
                    axisOf('x', heading.get()),
                    verticalOf(heading.get(), thisActor()),
                  ),
                ),
              ],
            ],
          ],
          [
            note('Close enough. Stop, rather than jitter on the spot.'),
            when([
              [
                chasing.of(thisActor()),
                [
                  velocity.set(
                    thisActor(),
                    vector(n(0), verticalOf(vector(n(0), n(0)), thisActor())),
                  ),
                ],
              ],
            ]),
          ],
        ),
      ],
    ],
  ]),
]);

flees.step('flee', 'push', [
  when([
    [
      anyOf(threat.of(thisActor())),
      [
        gap.let(distance({a: thisActor(), b: threat.of(thisActor())})),
        doc(
          'Only when it is too near, and never when it is exactly here: there is no direction to run in from a distance of nothing.',
        ),
        when([
          [
            both(
              lessThan(gap.get(), safeDistance.of(thisActor())),
              moreThan(gap.get(), n(0)),
            ),
            [
              heading.let(
                vectorTimes(
                  towards({
                    here: thisActor(),
                    there: threat.of(thisActor()),
                    gapBetween: gap.get(),
                  }),
                  times(fleeSpeed.of(thisActor()), n(-1)),
                ),
              ),
              velocity.set(thisActor(), heading.get()),
            ],
          ],
        ]),
      ],
    ],
  ]),
]);

// ── Wandering ────────────────────────────────────────────────────────────────

/**
 * Goes somewhere, and then somewhere else: the enemy with nothing on its
 * mind. Its way is chosen afresh every so often and held between, so it
 * walks in lines rather than shaking on the spot.
 *
 * DECIDED BEFORE A CHASE PUSHES. This writes its velocity in \`decide\` and a
 * chase writes in \`push\`, so something that wanders and chases wanders until
 * it notices its quarry, chases, and wanders again when it loses sight.
 */
const wanders = rule
  .trait('Wanders')
  .describe('Goes one way for a while, then picks another.');
wanders.uses(CanMove);
// So that a wall stops it: without, a wanderer walks out of the room.
wanders.uses(CanCollide);

const wanderSpeed = wanders.number('wander speed', 1, {
  simple: true,
  words: {slow: 0.5, medium: 1, fast: 1.5},
});
/** Seconds it holds a way before choosing another. */
const changesEvery = wanders.number('changes way every', 2);
/**
 * Whether it wanders up and down as well as across. On for a game seen from
 * above; off for a walker, whose up and down is gravity's.
 */
const wandersBothWays = wanders.boolean('wanders up and down', true);
/** The way it is going, in degrees, and when it next chooses. */
const wanderWay = wanders.number('wander way', 0, {readonly: true});
const nextChange = wanders.number('next change', 0, {readonly: true});

/** A whole number from \`low\` to \`high\`, chosen afresh each time it is asked. */
const anyNumber = (low, high) => ({
  type: 'math_random_int',
  inputs: {FROM: {block: n(low)}, TO: {block: n(high)}},
});

const wayNow = rule.local('wayNow', 'Vector');

wanders.step('wander', 'decide', [
  when([
    [
      atLeast(time(), nextChange.of(thisActor())),
      [
        doc(
          'Any way at all, or for a walker one of the two it has: left or right.',
        ),
        wanderWay.set(
          thisActor(),
          pick(
            wandersBothWays.of(thisActor()),
            anyNumber(0, 359),
            times(anyNumber(0, 1), n(180)),
          ),
        ),
        nextChange.set(thisActor(), add(time(), changesEvery.of(thisActor()))),
      ],
    ],
  ]),
  wayNow.let(
    vectorFromAngle(wanderSpeed.of(thisActor()), wanderWay.of(thisActor())),
  ),
  velocity.set(
    thisActor(),
    vector(
      axisOf('x', wayNow.get()),
      pick(
        wandersBothWays.of(thisActor()),
        axisOf('y', wayNow.get()),
        axisOf('y', velocity.of(thisActor())),
      ),
    ),
  ),
]);

// ── Going home ───────────────────────────────────────────────────────────────

/**
 * Goes back to where it started when it has nothing to chase, and stands
 * there: a chase does not drag a guard across the map for good. Where it
 * started is where it was the first time this ran.
 */
const goesHome = rule
  .trait('Goes Home')
  .describe('Goes back to where it started, when it is not chasing.');
goesHome.uses(CanMove);

const homeSpeed = goesHome.number('home speed', 1);
const home = goesHome.vector('home', {x: 0, y: 0}, {readonly: true});
const knowsHome = goesHome.boolean('knows home', 'false', {readonly: true});

const wayHome = rule.local('wayHome', 'Vector');
const farFromHome = rule.local('farFromHome', 'Number');

goesHome.step('go home', 'decide', [
  when([
    [
      not(knowsHome.of(thisActor())),
      [
        home.set(
          thisActor(),
          vector(position.x(thisActor()), position.y(thisActor())),
        ),
        knowsHome.set(thisActor(), yes()),
      ],
    ],
  ]),
  doc(
    'Not while it is giving chase. A chaser that sees from anywhere is always chasing, and never goes home.',
  ),
  when([
    [
      not(
        both(
          hasTrait(thisActor(), rule.traitRef('Chases')),
          chasing.of(thisActor()),
        ),
      ),
      [
        wayHome.let(
          vectorMinus(
            home.of(thisActor()),
            vector(position.x(thisActor()), position.y(thisActor())),
          ),
        ),
        farFromHome.let(vectorLength(wayHome.get())),
        when(
          [
            [
              moreThan(farFromHome.get(), n(4)),
              [
                velocity.set(
                  thisActor(),
                  vectorTimes(
                    vectorOver(wayHome.get(), farFromHome.get()),
                    homeSpeed.of(thisActor()),
                  ),
                ),
              ],
            ],
          ],
          [velocity.set(thisActor(), vector(n(0), n(0)))],
        ),
      ],
    ],
  ]),
]);

export default () => moduleFor(rule, 'steering');
