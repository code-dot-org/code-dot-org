import {StaysAcross, StaysDown} from './bounds.mjs';
import {
  Appearance,
  Positional,
  position,
  setDrawnOffset,
  setPosition,
} from './builtins.mjs';
import {
  add,
  allWithTrait,
  anyOf,
  atMost,
  axisOf,
  both,
  either,
  equals,
  defineRule,
  doc,
  filter,
  firstActor,
  forEach,
  give,
  hasTrait,
  kindOf,
  lessThan,
  minus,
  moreThan,
  moduleFor,
  n,
  no,
  not,
  note,
  over,
  param,
  sceneSize,
  thisActor,
  time,
  times,
  vector,
  vectorLength,
  vectorMinus,
  vectorPlus,
  vectorTimes,
  when,
  withTraitNear,
  yes,
} from './dsl.mjs';
import {Solid, bumpedBy} from './isSolid.mjs';

const rule = defineRule({
  name: 'Grid',
  ability: 'Moves on a Grid',
  purpose: `**Grid** moves things a whole tile at a time instead of by pixels.

Every other kind of movement here is continuous — a speed, applied every frame.
That is right for a platformer and wrong for Sokoban, Pac-Man, Snake or
anything on a board, where a thing is *on* a square rather than between two.

Give the mover **Steps on the Grid**, anything occupying a square **Solid**, and
anything shovable **Can Be Pushed**. A solid thing a step is refused by hears
\`is bumped by\`.`,
  header: `// "Moves on a Grid" — a world of whole tiles instead of pixels.
//
// Every other way of moving in this library is CONTINUOUS: Physics gives an
// actor a speed and moves it by that speed every frame, and Arrow Keys, Drive,
// Patrol and Steering all work by setting one. That is right for a platformer
// and wrong for a whole family of games that were never expressible here —
// Sokoban, Pac-Man, Snake, a roguelike, anything on a board. In those the
// question is never "how fast", it is "which square next".
//
// So this moves an actor ONE TILE AT A TIME, and refuses a step it cannot
// finish. An actor is either standing on a tile or crossing to the next one,
// and never anywhere else — which is what makes a board game a board game: the
// state is countable, and two things cannot half-share a square.
//
// IT DOES NOT USE PHYSICS, and that is deliberate rather than an omission. A
// velocity would let a step be interrupted mid-tile by anything else that
// writes one, and an actor stopped between squares is a game with no legal
// answer to "where is it". This writes \`position\` directly, in \`move\`, and
// owns the actor's whereabouts for the length of a step.
//
// THREE TRAITS, because a board has three kinds of thing on it:
//
//   Steps on the Grid  — a thing that moves a square at a time. The player.
//   Solid              — a thing a step cannot enter. A wall. Solid's rule
//                        owns it, so a real-time wall is a grid wall too.
//   Can Be Pushed      — a wall that gives way. A crate.
//
// A wall is the second alone; a crate is all three, because a crate blocks you
// AND moves AND yields. That is the whole of Sokoban's rule set, and it falls
// out of naming the three kinds separately rather than inventing a "sokoban
// mode".
//
// PUSHING IS PART OF STEPPING, not a thing the project writes. It has to be:
// deciding whether a step is legal means looking at what is in the target
// square, and if that thing can be pushed the answer depends on the square
// BEYOND it. A project that had to write that would be writing the rule's own
// refusal logic in blocks, and getting it subtly wrong — the classic bug being
// a crate pushed into another crate.
//
// A STEP TAKES TIME so the eye can follow it, and only the PICTURE crosses the
// square. The actor stays on the square it left until the deadline, its drawn
// offset gliding toward the next one, and then moves there whole. Its box is
// never between two squares, so nothing beside the path is touched on the way.
//
// TILE SIZE IS THE ACTOR'S, not the world's. The engine has a tile size and the
// scene editor draws that grid, but an actor is the thing that has to agree with
// its own neighbors, and a project with two grids in it (a board and a
// sidebar) is a project this does not have to argue with. The default is the
// scene editor's, so an actor placed on the grid steps along it.`,
});
// For its two traits: a step asks whether its actor stays in the scene.
rule.uses('Boundaries');
rule.uses('Solid');

// ── The three kinds of thing on a board ──────────────────────────────────────

// A thing a step cannot enter is Solid, the same mark a real-time wall wears.
export {Solid};

const mover = rule
  .trait('Steps on the Grid')
  .describe('Moves a whole square at a time, and only where it fits.');
mover.uses(Appearance);

/**
 * How big a square is, in pixels.
 *
 * The scene editor's tile by default, so an actor dropped on the grid steps
 * along it. An actor's own rather than the world's, so two boards at two
 * scales can share a project.
 */
export const tileSize = mover.number('tile size', 32);

/** How long one square takes. Short enough to feel responsive, long enough to see. */
const stepTime = mover.number('step time', 0.12);

/**
 * Whether a step is in progress.
 *
 * Read-only, and the guard on everything: a second step cannot begin while one
 * is running, which is what stops a held key from sliding an actor smoothly
 * across the board and turning it back into Physics.
 */
const stepping = mover.boolean('is stepping', false, {readonly: true});

/**
 * The square being crossed to. Meaningless while not stepping.
 *
 * A vector rather than a point, so it can be added to and subtracted from in
 * one expression — `position` is a point and reports one axis at a time, which
 * is right for a learner reading "the x of" and wrong for arithmetic.
 */
const target = mover.vector('step target', {x: 0, y: 0}, {readonly: true});

/** Which way the last step went, in squares: what a slide carries on along. */
const heading = mover.vector('step heading', {x: 0, y: 0}, {readonly: true});

/** The moment the step is due to finish. A deadline, not a speed — see the header. */
const arriveAt = mover.number('step ends at', 0, {readonly: true});

/**
 * A wall that gives way.
 *
 * Uses both of the others, and has to: something pushed must block you (or
 * stepping into it would not push it) and must move (or it could not go
 * anywhere).
 */
const pushable = rule
  .trait('Can Be Pushed')
  .describe('Slides a square along when something steps into it.');
pushable.uses(Solid);
pushable.uses(rule.traitRef('Steps on the Grid'));
export const CanBePushed = rule.traitRef('Can Be Pushed');
export const StepsOnTheGrid = rule.traitRef('Steps on the Grid');

// ── Events ───────────────────────────────────────────────────────────────────

/**
 * A step that does not stop at one square.
 *
 * It pushes nothing on the way: what it reaches stops it. One slide is one
 * step to everything that listens, so `finishes a step` is said where it
 * comes to rest.
 */
const slider = rule
  .trait('Slides on the Grid')
  .describe('Once stepping, keeps going until something stops it.');
slider.uses(rule.traitRef('Steps on the Grid'));
const SlidesOnTheGrid = rule.traitRef('Slides on the Grid');

/**
 * A square that says when something lands on it.
 *
 * Fills nothing by itself: a mark on the floor, a pit, a pressure plate.
 */
const marker = rule
  .trait('Marks a Tile')
  .describe('Says when something steps onto its square.');

/** `when ⟨Pit⟩ is entered by ⟨what⟩` — once for each square a step lands on. */
const entered = marker.event(['is entered by', param('what', 'actor')], {
  simple: true,
});
const MarksATile = rule.traitRef('Marks a Tile');

/**
 * A filled square that is open to one kind of actor.
 *
 * Asked of whoever is moving, so a crate pushed at water goes in though the
 * actor pushing it could not.
 */
const sieve = rule
  .trait('Lets Through')
  .describe('Solid to everything except the actors it names.');
sieve.uses(Solid);
sieve.uses(MarksATile);
const LetsThrough = rule.traitRef('Lets Through');

/** One of the kind that may step onto it. Empty until something says. */
const letsThrough = sieve.actor('lets through');

/**
 * The kind that is, as a name.
 *
 * Kept apart from the actor because the step asks about a KIND: every crate
 * goes in, and still does once the one that was named has gone.
 */
const kindLetThrough = sieve.string('kind let through', '', {readonly: true});

sieve.step('remember the kind', 'sense', [
  when([
    [
      anyOf(letsThrough.of(thisActor())),
      [
        kindLetThrough.set(
          thisActor(),
          kindOf(firstActor(letsThrough.of(thisActor()))),
        ),
      ],
    ],
  ]),
]);

/**
 * A square that wants one kind of actor resting on it.
 *
 * It says when it is covered and when it is not, and the rule says when
 * every goal is: the end of a Sokoban, which a project used to count itself.
 */
const goal = rule
  .trait('Is a Goal')
  .describe('A square that wants one kind of actor resting on it.');
goal.uses(MarksATile);
const IsAGoal = rule.traitRef('Is a Goal');

/** One of the kind it wants. Empty until something says. */
const goalFor = goal.actor('goal for');
/** That kind, as a name: any of the kind covers it, the named one gone or not. */
const kindWanted = goal.string('kind wanted', '', {readonly: true});
/** Whether one of them rests on it now. */
const covered = goal.boolean('covered', false, {readonly: true});

/** `when ⟨Mark⟩ is covered` and its other half, each said on the change. */
const isCovered = goal.event(['is covered'], {simple: true});
const isUncovered = goal.event(['is uncovered'], {simple: true});
/** `when all goals are covered` — said when the last one is. */
const allCovered = rule.event(['all goals are covered'], {simple: true});

const unmet = rule.local('unmet', 'Actor');

/** `all goals are covered?` — false with no goals, so nothing is won at birth. */
rule.block({
  returns: 'boolean',
  simple: true,
  description:
    'Whether every goal square has one of the kind it wants resting on it. False when there are no goals.',
  say: ['all goals are covered?'],
  body: () => [
    give(
      both(
        anyOf(allWithTrait(IsAGoal)),
        not(
          anyOf(
            filter(unmet, {
              from: allWithTrait(IsAGoal),
              where: not(covered.of(unmet.get())),
            }),
          ),
        ),
      ),
    ),
  ],
});

goal.step('remember the kind wanted', 'sense', [
  when([
    [
      anyOf(goalFor.of(thisActor())),
      [
        kindWanted.set(
          thisActor(),
          kindOf(firstActor(goalFor.of(thisActor()))),
        ),
      ],
    ],
  ]),
]);

const resting = rule.local('resting', 'Actor');
/** Half the scene editor's tile: a goal is not a mover and has no tile size. */
const GOAL_REACH = 16;

goal.step('see what rests on it', 'react', [
  doc(
    'An actor crossing to a square is still on the one it left, so only what has arrived counts.',
  ),
  resting.let(
    firstActor(
      filter(resting, {
        from: withTraitNear(
          Positional,
          n(GOAL_REACH),
          vector(position.x(thisActor()), position.y(thisActor())),
        ),
        where: equals(kindOf(resting.get()), kindWanted.of(thisActor())),
      }),
    ),
  ),
  when([
    [
      both(anyOf(resting.get()), not(covered.of(thisActor()))),
      [
        covered.set(thisActor(), yes()),
        isCovered({}, thisActor()),
        when([
          [
            not(
              anyOf(
                filter(unmet, {
                  from: allWithTrait(IsAGoal),
                  where: not(covered.of(unmet.get())),
                }),
              ),
            ),
            [allCovered({})],
          ],
        ]),
      ],
    ],
    [
      both(not(anyOf(resting.get())), covered.of(thisActor())),
      [covered.set(thisActor(), no()), isUncovered({}, thisActor())],
    ],
  ]),
]);

const place = param('place', 'vector');
/** The scene editor's square: the blocks below have no mover to ask. */
const SQUARE = 32;
for (const [word, across, down] of [
  ['above', 0, -1],
  ['below', 0, 1],
  ['left of', -1, 0],
  ['right of', 1, 0],
]) {
  rule.block({
    returns: 'vector',
    simple: true,
    description: `The place one square ${word} another, on the scene editor's grid.`,
    say: ['the square', word, place],
    body: refs => [
      give(
        vectorPlus(
          refs.place.get(),
          vector(n(across * SQUARE), n(down * SQUARE)),
        ),
      ),
    ],
  });
}

/** `when ⟨Player⟩ finishes a step` — raised on arrival, where it comes to rest. */
const arrives = mover.event(['finishes a step']);

/**
 * `when ⟨Player⟩ is blocked` — raised when a step was asked for and refused.
 *
 * Worth an event of its own because it is the moment a game wants a sound, a
 * bump animation, or a hint. Silence would leave a project unable to tell
 * "walked into a wall" from "never pressed anything".
 */
const blocked = mover.event(['is blocked']);
/**
 * `when ⟨what bumped it⟩ bumps into ⟨bumped⟩` — raised beside `is blocked`, when what
 * was in the way is an actor rather than nothing to step onto. It carries
 * what was bumped, and does no more: hurting it, or anything else a bump
 * means, is a handler's.
 */
const bumps = mover.event(['bumps into', param('bumped', 'actor')], {
  simple: true,
  subject: 'what bumped it',
});

// ── Reading the board ────────────────────────────────────────────────────────

const found = rule.local('found', 'Actor');

/** Half a tile: near enough the same square, whatever floating point did. */
const half = () => over(tileSize.of(thisActor()), n(2));

/**
 * `⟨Player⟩ is stepping?` — for a project that wants to wait for an arrival.
 */
mover.block({
  returns: 'boolean',
  description: 'Whether this actor is part-way between two squares.',
  say: ['is stepping?'],
  body: () => [give(stepping.of(thisActor()))],
});

/** An actor's position as one value, for arithmetic. */
const posOf = who => vector(position.x(who), position.y(who));

/** Put an actor exactly on a point. */
const moveTo = (who, where) =>
  setPosition(who, axisOf('x', where), axisOf('y', where));

/** One square along `by` (a tile offset like 0,-1), from a point. */
const oneOver = (from, by) =>
  vectorPlus(from, vectorTimes(by, tileSize.of(thisActor())));

const seen = rule.local('seen', 'Actor');

/** What `fills` last found in this actor's way: a local does not outlive the block. */
const inTheWay = mover.actor('in the way', {readonly: true});

/**
 * `something fills ⟨1⟩ ⟨0⟩ squares over?` — whether a step that way is shut
 * to this actor, by something on that square or stepping onto it.
 *
 * WITHIN HALF A TILE counts as the same square. Positions are floats and a
 * step lands on its target exactly, but an actor placed by hand in the scene
 * editor is only as square as the person who dragged it.
 */
const fills = mover.block({
  returns: 'boolean',
  description:
    'Whether something fills the square that many across and down from this actor, counting only what does not let this actor through.',
  say: [
    'something fills',
    param('across', 'number'),
    param('down', 'number'),
    'squares over?',
  ],
  body: ({across, down}) => {
    const where = () =>
      oneOver(posOf(thisActor()), vector(across.get(), down.get()));
    const near = point =>
      atMost(vectorLength(vectorMinus(point, where())), half());
    const there = () =>
      either(
        near(posOf(found.get())),
        // The square a filler is crossing to is taken from the step's start.
        both(
          hasTrait(found.get(), StepsOnTheGrid),
          both(stepping.of(found.get()), near(target.of(found.get()))),
        ),
      );
    const stops = () =>
      not(
        both(
          hasTrait(found.get(), LetsThrough),
          equals(kindOf(thisActor()), kindLetThrough.of(found.get())),
        ),
      );
    const blocking = extra =>
      firstActor(
        filter(found, {
          from: allWithTrait(Solid),
          where: both(extra, both(stops(), there())),
        }),
      );
    return [
      note(
        'What cannot be pushed first: a crate over water is not a way onto the water.',
      ),
      seen.let(blocking(not(hasTrait(found.get(), CanBePushed)))),
      when([[not(anyOf(seen.get())), [seen.let(blocking(yes()))]]]),
      when([[anyOf(seen.get()), [inTheWay.set(thisActor(), seen.get())]]]),
      give(anyOf(seen.get())),
    ];
  },
});

/**
 * `step ⟨1⟩ ⟨0⟩ leaves the scene?` — whether that step would cross an edge
 * this actor stays inside of.
 *
 * Boundaries' own traits, asked before the step: its pull back to the edge
 * comes after one, which would spend the turn and never say `is blocked`.
 */
const leavesTheScene = mover.block({
  returns: 'boolean',
  description:
    'Whether stepping that many squares across and down would take this actor past an edge of the scene it stays inside of.',
  say: [
    'step',
    param('across', 'number'),
    param('down', 'number'),
    'leaves the scene?',
  ],
  body: ({across, down}) => {
    const where = () =>
      oneOver(posOf(thisActor()), vector(across.get(), down.get()));
    const past = which =>
      either(
        lessThan(axisOf(which, where()), n(0)),
        moreThan(axisOf(which, where()), axisOf(which, sceneSize())),
      );
    return [
      give(
        either(
          both(hasTrait(thisActor(), StaysAcross), past('x')),
          both(hasTrait(thisActor(), StaysDown), past('y')),
        ),
      ),
    ];
  },
});

// ── Stepping ─────────────────────────────────────────────────────────────────

const into = rule.local('into', 'Actor');

/** Book a step: where it ends, and when. */
const begin = (who, by) => [
  heading.set(who, by),
  target.set(who, oneOver(posOf(who), by)),
  arriveAt.set(who, add(time(), stepTime.of(who))),
  stepping.set(who, yes()),
];

/**
 * The step, once.
 *
 * `across` and `down` are TILE offsets, not pixels: -1, 0 or 1 each. The four
 * named actions below are this with the numbers filled in, and they exist
 * because `step ⟨Player⟩ up` is what a learner means. This one exists because
 * they are all the same dozen blocks, and four copies is four places for the
 * answer to differ — Patrol's argument, and the reason this rule is a quarter
 * of the size it was when they were four copies.
 *
 * It is also useful on its own: a diagonal is `across 1 down 1`, and a knight
 * moves `across 1 down 2`, neither of which anybody had to think about here.
 *
 * THE ORDER OF THE TESTS IS THE GAME. Nothing there, go. Something there that
 * cannot be pushed, refuse. Something there that can, look one further: a free
 * square moves both, an occupied one refuses both. That last case is the one a
 * project would get wrong by hand, and it is the difference between Sokoban
 * and a game where crates eat each other.
 */
export const stepBy = mover.block({
  returns: 'none',
  description:
    'Move a whole number of squares across and down, if the way is clear. Pushes what can be pushed, and raises “is blocked” when it cannot.',
  say: ['step', param('across', 'number'), param('down', 'number')],
  body: ({across, down}) => {
    const by = () => vector(across.get(), down.get());
    return [
      note('One step at a time: a held key must not slide us off the grid.'),
      when([
        [
          not(stepping.of(thisActor())),
          [
            when([
              [
                leavesTheScene(
                  {across: across.get(), down: down.get()},
                  thisActor(),
                ),
                [
                  note('The edge of the scene, to something that stays in it.'),
                  blocked({}, thisActor()),
                ],
              ],
              [
                not(
                  fills({across: across.get(), down: down.get()}, thisActor()),
                ),
                [note('Nothing in the way.'), ...begin(thisActor(), by())],
              ],
              [
                yes(),
                [
                  into.let(firstActor(inTheWay.of(thisActor()))),
                  note(
                    'A crate goes only if the square past it is free to IT: the difference between Sokoban and crates eating crates.',
                  ),
                  when([
                    [
                      both(
                        both(
                          hasTrait(into.get(), CanBePushed),
                          not(stepping.of(into.get())),
                        ),
                        both(
                          not(
                            fills(
                              {across: across.get(), down: down.get()},
                              into.get(),
                            ),
                          ),
                          not(
                            leavesTheScene(
                              {across: across.get(), down: down.get()},
                              into.get(),
                            ),
                          ),
                        ),
                      ),
                      [...begin(into.get(), by()), ...begin(thisActor(), by())],
                    ],
                    [
                      yes(),
                      [
                        blocked({}, thisActor()),
                        bumps({bumped: into.get()}, thisActor()),
                        bumpedBy({'what bumped it': thisActor()}, into.get()),
                      ],
                    ],
                  ]),
                ],
              ],
            ]),
          ],
        ],
      ]),
    ];
  },
});

/**
 * `step ⟨Player⟩ up` and its three siblings.
 *
 * Thin: each is the general step with its numbers filled in. What they buy is
 * that a learner writing a keyboard handler says the direction rather than
 * spelling it as a pair of numbers whose sign convention they have to know.
 */
const named = (which, across, down) =>
  mover.block({
    returns: 'none',
    description: `Move one square ${which}, if the way is clear.`,
    say: ['step', which],
    body: () => [stepBy({across: n(across), down: n(down)}, thisActor())],
  });

named('up', 0, -1);
named('down', 0, 1);
named('left', -1, 0);
named('right', 1, 0);

// ── Crossing ─────────────────────────────────────────────────────────────────

const remaining = rule.local('remaining', 'Number');
const mark = rule.local('mark', 'Actor');
const gone = rule.local('gone', 'Number');

mover.step('cross the square', 'move', [
  when([
    [
      stepping.of(thisActor()),
      [
        remaining.let(minus(arriveAt.of(thisActor()), time())),
        when([
          [
            atMost(remaining.get(), n(0)),
            [
              doc(
                'Due, or overdue. Land exactly on the square — an actor a pixel off its tile is a board that stops adding up.',
              ),
              moveTo(thisActor(), target.of(thisActor())),
              setDrawnOffset(thisActor(), n(0), n(0)),
              forEach(mark, {
                from: filter(mark, {
                  from: allWithTrait(MarksATile),
                  where: atMost(
                    vectorLength(
                      vectorMinus(posOf(mark.get()), posOf(thisActor())),
                    ),
                    half(),
                  ),
                }),
                body: [entered({what: thisActor()}, mark.get())],
              }),
              when([
                [
                  both(
                    hasTrait(thisActor(), SlidesOnTheGrid),
                    both(
                      moreThan(vectorLength(heading.of(thisActor())), n(0)),
                      both(
                        not(
                          fills(
                            {
                              across: axisOf('x', heading.of(thisActor())),
                              down: axisOf('y', heading.of(thisActor())),
                            },
                            thisActor(),
                          ),
                        ),
                        not(
                          leavesTheScene(
                            {
                              across: axisOf('x', heading.of(thisActor())),
                              down: axisOf('y', heading.of(thisActor())),
                            },
                            thisActor(),
                          ),
                        ),
                      ),
                    ),
                  ),
                  [
                    note('Ice: the next square is free, so it keeps going.'),
                    ...begin(thisActor(), heading.of(thisActor())),
                  ],
                ],
                [
                  yes(),
                  [stepping.set(thisActor(), no()), arrives({}, thisActor())],
                ],
              ]),
            ],
          ],
          [
            yes(),
            [
              doc(
                'Only the picture moves: it is drawn the part of the way that the step’s time has run. The actor itself stays on the square it left until it arrives.',
              ),
              gone.let(
                minus(n(1), over(remaining.get(), stepTime.of(thisActor()))),
              ),
              when([[lessThan(gone.get(), n(0)), [gone.set(n(0))]]]),
              setDrawnOffset(
                thisActor(),
                times(
                  minus(
                    axisOf('x', target.of(thisActor())),
                    position.x(thisActor()),
                  ),
                  gone.get(),
                ),
                times(
                  minus(
                    axisOf('y', target.of(thisActor())),
                    position.y(thisActor()),
                  ),
                  gone.get(),
                ),
              ),
            ],
          ],
        ]),
      ],
    ],
  ]),
]);

export default () => moduleFor(rule, 'grid');
