import {position, setPosition} from './builtins.mjs';
import {
  CanCollide,
  collisionSizeOf,
  isTouching,
  passable,
} from './collisions.mjs';
import {
  absolute,
  add,
  allWithTrait,
  anyOf,
  atMost,
  axisOf,
  both,
  defineRule,
  doc,
  either,
  equals,
  extremeActor,
  filter,
  forEach,
  frameTime,
  give,
  hasTrait,
  isIn,
  keptBetween,
  minus,
  moduleFor,
  moreThan,
  n,
  negated,
  noActors,
  not,
  note,
  over,
  param,
  pick,
  power,
  pushActor,
  times,
  vector,
  vectorLength,
  vectorOver,
  vectorPlus,
  when,
  withTraitNear,
} from './dsl.mjs';
import {
  Solid,
  bounciness,
  bumpedBy,
  drag,
  friction,
  pressedBefore,
  pressedBy,
} from './isSolid.mjs';
import {
  CanMove,
  cornerReach,
  ignoresWalls,
  positionBefore,
  velocity,
} from './motion.mjs';

const rule = defineRule({
  name: 'Solid Bodies',
  ability: 'Has Solid Bodies',
  purpose: `**Solid Bodies** stops a moving actor ending up inside a solid one.

A body that has moved into a wall is pushed back out along whichever way it came,
so a player walks along a floor instead of through it. The wall hears \`is bumped
by\` as the body arrives.

Give walls, floors and anything else impassable **Solid**. Movers need **Can
Move** and **Can Collide**; the wall needs neither.`,
  header: `// "Has Solid Bodies" — a moving body cannot end up inside a solid one.
//
// It runs in \`settle\`, after movement and before anything reacts to where
// things ended up. It finds the solids near each mover itself rather than
// through Collisions' contacts, so a wall costs nothing unless something moves
// near it, and need not collide to be solid.
//
// ONE AXIS AT A TIME, sideways first. Doing both at once is what used to make a
// jump stick to a wall: a body moving up against a wall overlaps it on both
// axes, and resolving them together picks an arbitrary one to undo.
//
// The surface decides what happens to the speed: \`bounciness\` reverses part of
// the speed into the wall, \`drag\` scales the speed along it, and \`friction\`
// takes a fixed amount off — which is what lets a grippy wall HOLD a body
// rather than letting it slide down.`,
});
rule.uses('Physics');
rule.uses('Collisions');
rule.uses('Solid');

/** How hard friction can hold, in speed per second — the world's own dial. */
const gripStrength = rule.number('grip strength', 9);

/**
 * A 0..1 dial, clamped — these three are meaningless outside that range.
 *
 * Below zero would push the body the wrong way; above one would give it more
 * speed than it arrived with, every single bounce.
 *
 * A HELPER HERE AND NOT A MEMBER. It was a `define block` this rule added to
 * the palette, back when clamping was something a rule had to write for
 * itself. Math has it now, in the same words, so a member would be a block
 * that only says what the general one says — and one more thing in a drawer
 * for a learner to tell apart from it.
 */
const kept = value => keptBetween(value, n(0), n(1));

/** Take a fixed amount off a speed — never past a stop, never reversed. */
const slowedBy = rule.block({
  returns: 'number',
  description:
    'A speed with some taken off it — never turned around, and never past a stop.',
  say: [param('v', 'number'), 'slowed by', param('drop', 'number')],
  body: ({v, drop}) => [
    note('A surface with no grip takes nothing away.'),
    when([[atMost(drop.get(), n(0)), [give(v.get())]]]),
    doc(
      'If the grip is stronger than the speed, the speed is gone — not reversed, which is what makes a grippy wall HOLD a body.',
    ),
    when([[atMost(absolute(v.get()), drop.get()), [give(n(0))]]]),
    when([[moreThan(v.get(), n(0)), [give(minus(v.get(), drop.get()))]]]),
    give(add(v.get(), drop.get())),
  ],
});

const reach = rule.local('reach', 'Vector');
const was = rule.local('was', 'Vector');
/** How deep into a solid body this one is, across — see `Slips Round Corners`. */
const into = rule.local('into', 'Number');
/** A solid's record of pushes, being added to. */
const held = rule.local('held', 'Actor');

// ── The pieces both passes are built from ───────────────────────────────────
// Each of these appears three or four times across the two push-out blocks. In
// the workspace they are that many identical block trees, which you can only
// tell apart by reading them; here they are named once.

/** How much a surface can hold onto a body this frame. */
const grip = (solid, frame) =>
  times(times(kept(friction.of(solid.get())), gripStrength.of()), frame.get());

/** The speed along the surface after drag has scaled it. */
const slid = (which, body, solid, frame) =>
  times(
    axisOf(which, velocity.of(body.get())),
    power(minus(n(1), kept(drag.of(solid.get()))), frame.get()),
  );

/** Whether the grip is strong enough to stop the body sliding at all. */
const heldBy = (which, body, solid, frame) =>
  both(
    moreThan(grip(solid, frame), n(0)),
    atMost(absolute(slid(which, body, solid, frame)), grip(solid, frame)),
  );

/** Held still, it stays where it was; sliding, it keeps what it has. */
const alongSurface = (which, body, solid, frame) =>
  pick(
    heldBy(which, body, solid, frame),
    axisOf(which, was.get()),
    position.axis(which, body.get()),
  );

/** The speed into the surface, reversed by however bouncy it is. */
const bounce = (which, body, solid) =>
  negated(
    times(
      kept(bounciness.of(solid.get())),
      axisOf(which, velocity.of(body.get())),
    ),
  );

/** Whether the boxes overlap on an axis, going by where the body is NOW. */
const overlapsNow = (which, body, solid) =>
  moreThan(
    minus(
      axisOf(which, reach.get()),
      absolute(
        minus(
          position.axis(which, body.get()),
          position.axis(which, solid.get()),
        ),
      ),
    ),
    n(0),
  );

/**
 * Where a solid was before this frame's moving: a solid that also moves,
 * such as a falling crate, has moved since, and a body it fell onto did not
 * come in from the side.
 */
const solidWas = (which, solid) =>
  pick(
    hasTrait(solid.get(), CanMove),
    which === 'x'
      ? positionBefore.x(solid.get())
      : positionBefore.y(solid.get()),
    position.axis(which, solid.get()),
  );

/** …and going by where both were before they moved this frame. */
const overlappedBefore = (which, solid) =>
  moreThan(
    minus(
      axisOf(which, reach.get()),
      absolute(minus(axisOf(which, was.get()), solidWas(which, solid))),
    ),
    n(0),
  );

/** What a push adds to the solid's record, and `is bumped by` if it is new. */
const sayBumped = (body, solid) => [
  when([
    [
      not(isIn(body.get(), pressedBefore.of(solid.get()))),
      [bumpedBy({'what bumped it': body.get()}, solid.get())],
    ],
  ]),
  held.let(pressedBy.of(solid.get())),
  pushActor(held, body.get()),
  pressedBy.set(solid.get(), held.get()),
];

/** The two lines every pass opens with. */
const measure = (body, solid) => [
  note('How far apart the two middles must be for the boxes to just touch.'),
  reach.let(
    vectorOver(
      vectorPlus(
        collisionSizeOf({sizeActor: body.get()}),
        collisionSizeOf({sizeActor: solid.get()}),
      ),
      n(2),
    ),
  ),
  doc(
    'Where this actor was at the top of the frame, before anything moved it — Physics writes it down, so this is a record, not a guess.',
  ),
  was.let(vector(positionBefore.x(body.get()), positionBefore.y(body.get()))),
];

// ── The two passes ──────────────────────────────────────────────────────────

const pushOutSideways = rule.block({
  returns: 'none',
  description:
    'Pushes an actor out of a solid one sideways, if it came in from the side.',
  say: [
    'push',
    param('body', 'actor'),
    'out of',
    param('solid', 'actor'),
    'sideways, over',
    param('frame', 'number'),
  ],
  body: ({body, solid, frame}) => [
    ...measure(body, solid),
    note(
      'Only push sideways if it was ALREADY overlapping vertically before it',
    ),
    doc(
      'moved: otherwise it arrived from above or below, and that is the other pass to make.',
    ),
    when([
      [
        both(
          both(overlapsNow('x', body, solid), overlappedBefore('y', solid)),
          // Already across it, it did not come in from the side: what rests
          // in a column sinks into the one below by a little every frame.
          not(overlappedBefore('x', solid)),
        ),
        [
          ...sayBumped(body, solid),
          note('Put it back against the face it came in through, and stop it.'),
          when(
            [
              [
                atMost(axisOf('x', was.get()), position.x(solid.get())),
                [
                  setPosition(
                    body.get(),
                    minus(position.x(solid.get()), axisOf('x', reach.get())),
                    alongSurface('y', body, solid, frame),
                  ),
                ],
              ],
            ],
            [
              setPosition(
                body.get(),
                add(position.x(solid.get()), axisOf('x', reach.get())),
                alongSurface('y', body, solid, frame),
              ),
            ],
          ),
          velocity.set(
            body.get(),
            vector(
              bounce('x', body, solid),
              slowedBy({
                v: slid('y', body, solid, frame),
                drop: grip(solid, frame),
              }),
            ),
          ),
        ],
      ],
    ]),
  ],
});

const pushOutUpOrDown = rule.block({
  returns: 'none',
  description:
    'Pushes an actor out of a solid one up or down, if it came in from above or below.',
  say: [
    'push',
    param('body', 'actor'),
    'out of',
    param('solid', 'actor'),
    'up or down, over',
    param('frame', 'number'),
  ],
  body: ({body, solid, frame}) => [
    ...measure(body, solid),
    note(
      'Only push up or down if it overlaps sideways NOW — the sideways pass',
    ),
    doc(
      'has already run, so a body it pushed clear of a wall is clear here and keeps the speed it was climbing with. How far into it this body is, across. A small number here is a CORNER — the body is mostly past the block and is being caught by an edge — which is the one case worth treating differently.',
    ),
    into.let(
      minus(
        axisOf('x', reach.get()),
        absolute(minus(position.x(body.get()), position.x(solid.get()))),
      ),
    ),
    when([
      [
        both(overlapsNow('y', body, solid), overlapsNow('x', body, solid)),
        [
          when(
            [
              [
                both(
                  moreThan(cornerReach.of(body.get()), n(0)),
                  both(
                    atMost(into.get(), cornerReach.of(body.get())),
                    // GOING PAST IT, not along it. A body walking a flat
                    // floor picks up a fraction of downward speed every
                    // frame, and arrives at the next tile with a sliver of
                    // overlap — which read as a corner, so it was nudged back
                    // out and the walk was canceled exactly at the tile
                    // edge. Slipping round a corner is for a body going by
                    // vertically and catching an edge, so that is what it
                    // asks: is the vertical speed the larger one.
                    moreThan(
                      absolute(axisOf('y', velocity.of(body.get()))),
                      absolute(axisOf('x', velocity.of(body.get()))),
                    ),
                  ),
                ),
                [
                  doc(
                    'SLIP ROUND IT. Nudged clear across and left going the way it was going — see `Slips Round Corners`. The velocity is not touched at all: being stopped is the thing this exists to avoid.',
                  ),
                  setPosition(
                    body.get(),
                    add(
                      position.x(body.get()),
                      times(
                        into.get(),
                        pick(
                          moreThan(
                            position.x(body.get()),
                            position.x(solid.get()),
                          ),
                          n(1),
                          n(-1),
                        ),
                      ),
                    ),
                    position.y(body.get()),
                  ),
                ],
              ],
            ],
            [
              ...sayBumped(body, solid),
              note(
                'Put it back against the face it came in through, and stop it.',
              ),
              when(
                [
                  [
                    atMost(axisOf('y', was.get()), position.y(solid.get())),
                    [
                      setPosition(
                        body.get(),
                        alongSurface('x', body, solid, frame),
                        minus(
                          position.y(solid.get()),
                          axisOf('y', reach.get()),
                        ),
                      ),
                    ],
                  ],
                ],
                [
                  setPosition(
                    body.get(),
                    alongSurface('x', body, solid, frame),
                    add(position.y(solid.get()), axisOf('y', reach.get())),
                  ),
                ],
              ),
              velocity.set(
                body.get(),
                vector(
                  slowedBy({
                    v: slid('x', body, solid, frame),
                    drop: grip(solid, frame),
                  }),
                  bounce('y', body, solid),
                ),
              ),
            ],
          ),
        ],
      ],
    ]),
  ],
});

const mover = rule.local('mover', 'Actor');
const solid = rule.local('solid', 'Actor');

/** How far the biggest solid reaches from its middle, worked out each frame. */
const solidReach = rule.local('solid reach', 'Number');
const widest = rule.local('widest', 'Actor');

/** Half the diagonal of an actor's box. */
const halfDiagonal = who =>
  over(vectorLength(collisionSizeOf({sizeActor: who})), n(2));

/** The solids overlapping this mover now, found near it rather than walked. */
const solidsOn = () =>
  filter(solid, {
    from: withTraitNear(
      Solid,
      add(halfDiagonal(mover.get()), solidReach.get()),
      vector(position.x(mover.get()), position.y(mover.get())),
    ),
    where: both(
      both(
        not(equals(solid.get(), mover.get())),
        not(both(hasTrait(solid.get(), CanCollide), passable.of(solid.get()))),
      ),
      isTouching({a: mover.get(), b: solid.get()}),
    ),
  });

/** The bodies this rule moves: they can move, collide, and do not pass through. */
const movers = () =>
  filter(mover, {
    from: allWithTrait(CanMove),
    where: both(
      hasTrait(mover.get(), CanCollide),
      both(
        not(passable.of(mover.get())),
        // A GHOST IS A FACT ABOUT THE GHOST, so the flag is the mover's and
        // is read only here — a body that ignores walls still touches, still
        // damages, still collects and still gets landed on.
        not(ignoresWalls.of(mover.get())),
      ),
    ),
  });

rule.step('resolve', 'settle', [
  doc(
    'Nothing solid, or nothing moving, is nothing to do: a board of walls with no bodies on it costs one look.',
  ),
  when([
    [
      both(anyOf(allWithTrait(Solid)), anyOf(movers())),
      [
        solidReach.let(
          halfDiagonal(
            extremeActor(widest, {
              from: allWithTrait(Solid),
              end: 'most',
              key: halfDiagonal(widest.get()),
            }),
          ),
        ),
        note(
          'Last frame’s pushes become the record this frame is told apart from.',
        ),
        forEach(solid, {
          from: filter(solid, {
            from: allWithTrait(Solid),
            where: either(
              anyOf(pressedBy.of(solid.get())),
              anyOf(pressedBefore.of(solid.get())),
            ),
          }),
          body: [
            pressedBefore.set(solid.get(), pressedBy.of(solid.get())),
            pressedBy.set(solid.get(), noActors()),
          ],
        }),
        doc(
          'Push out sideways FIRST, then up and down — one axis at a time. Doing both at once is what used to make a jump stick to a wall.',
        ),
        forEach(mover, {
          from: movers(),
          body: [
            forEach(solid, {
              from: solidsOn(),
              body: [
                pushOutSideways({
                  body: mover.get(),
                  solid: solid.get(),
                  frame: frameTime(),
                }),
              ],
            }),
            forEach(solid, {
              from: solidsOn(),
              body: [
                pushOutUpOrDown({
                  body: mover.get(),
                  solid: solid.get(),
                  frame: frameTime(),
                }),
              ],
            }),
          ],
        }),
      ],
    ],
  ]),
]);

export default () => moduleFor(rule, 'solid');
