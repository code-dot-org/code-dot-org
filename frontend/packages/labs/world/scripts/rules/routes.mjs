import {CanMove, position, setPosition, velocity} from './builtins.mjs';
import {
  add,
  atLeast,
  atMost,
  countIn,
  defineRule,
  doc,
  equals,
  itemOf,
  moduleFor,
  n,
  not,
  note,
  pixelsPerUnit,
  pick,
  remainder,
  thisActor,
  times,
  vector,
  vectorLength,
  vectorMinus,
  vectorOver,
  vectorPlus,
  vectorTimes,
  when,
  yes,
  frameTime,
  axisOf,
} from './dsl.mjs';

const rule = defineRule({
  name: 'Routes',
  ability: 'Follows a Route',
  purpose: `**Routes** walks an actor along points you place in the scene: a
guard's round, an enemy's track, a platform that rises and slides.

Give an actor **Follows a Route** and drag its points about in the scene
editor. It walks to each in turn, from where it was placed, and at the last
either walks back the way it came or, set to go round, carries on to the start.`,
  header: `// "Follows a Route" — waypoints placed in the scene, walked in order.
//
// Patrol walks a beat on a clock, so its turning points are wherever the time
// runs out. This walks to PLACES, which a scene editor can draw and a learner
// can drag: the points are offsets from where the actor was placed, so moving
// the actor carries its route with it.
//
// It moves by setting velocity, in \`decide\`, as Patrol does; Physics carries
// it, and so walls and riders work as they do for anything that moves. A point
// within this frame's travel is reached: the actor is put exactly on it and
// turned toward the next, so it neither overshoots nor waits a frame.`,
});
rule.uses('Physics');
rule.uses('Solid Bodies');

const follows = rule
  .trait('Follows a Route')
  .describe('Walks to each of its points in turn, from where it was placed.');
follows.uses(CanMove);

// Offsets from the start, drawn and dragged in the scene editor.
const path = follows.points('path', {path: {loops: 'goes round'}});
const speed = follows.number('route speed', 1, {
  simple: true,
  words: {slow: 0.5, medium: 1, fast: 2},
});
const goesRound = follows.boolean('goes round', false);
const start = follows.point('start', {x: 0, y: 0}, {readonly: true});
const started = follows.boolean('started', false, {readonly: true});
// Which point it is walking to: 0 is the start, 1 the first point.
const toward = follows.number('toward', 1, {readonly: true});
// 1 walking out, -1 walking back.
const heading = follows.number('route heading', 1, {readonly: true});

const target = rule.local('target', 'Vector');
const gap = rule.local('gap', 'Vector');
const reach = rule.local('reach', 'Number');
const last = rule.local('last', 'Number');

/** Where point `index` is: the start, or the start plus its offset. */
const pointAt = index =>
  pick(
    atMost(index, n(0)),
    vector(start.x(thisActor()), start.y(thisActor())),
    vectorPlus(
      vector(start.x(thisActor()), start.y(thisActor())),
      itemOf(path.of(thisActor()), index),
    ),
  );

follows.step('walk the route', 'decide', [
  doc(
    'Where it was placed is where the route starts, so the first frame remembers it.',
  ),
  when([
    [
      not(started.of(thisActor())),
      [
        start.set(
          thisActor(),
          position.x(thisActor()),
          position.y(thisActor()),
        ),
        started.set(thisActor(), yes()),
      ],
    ],
  ]),
  last.let(countIn(path.of(thisActor()))),
  note('No points, no route: it stands where it is.'),
  when(
    [
      [
        atMost(last.get(), n(0)),
        [velocity.set(thisActor(), vector(n(0), n(0)))],
      ],
    ],
    [
      target.let(pointAt(toward.of(thisActor()))),
      gap.let(
        vectorMinus(
          target.get(),
          vector(position.x(thisActor()), position.y(thisActor())),
        ),
      ),
      note('How far it goes this frame, at its speed.'),
      reach.let(
        times(speed.of(thisActor()), times(frameTime(), pixelsPerUnit())),
      ),
      when([
        [
          atMost(vectorLength(gap.get()), reach.get()),
          [
            note('Reached: on it exactly, then on to the next point.'),
            setPosition(
              thisActor(),
              axisOf('x', target.get()),
              axisOf('y', target.get()),
            ),
            when(
              [
                [
                  goesRound.of(thisActor()),
                  [
                    toward.set(
                      thisActor(),
                      remainder(
                        add(toward.of(thisActor()), n(1)),
                        add(last.get(), n(1)),
                      ),
                    ),
                  ],
                ],
              ],
              [
                note('Out and back: turn round at either end.'),
                when([
                  [
                    atLeast(toward.of(thisActor()), last.get()),
                    [heading.set(thisActor(), n(-1))],
                  ],
                  [
                    atMost(toward.of(thisActor()), n(0)),
                    [heading.set(thisActor(), n(1))],
                  ],
                ]),
                toward.set(
                  thisActor(),
                  add(toward.of(thisActor()), heading.of(thisActor())),
                ),
              ],
            ),
            target.set(pointAt(toward.of(thisActor()))),
            gap.set(
              vectorMinus(
                target.get(),
                vector(position.x(thisActor()), position.y(thisActor())),
              ),
            ),
          ],
        ],
      ]),
      note('Head for it at its speed; a point already stood on is no heading.'),
      velocity.set(
        thisActor(),
        pick(
          equals(vectorLength(gap.get()), n(0)),
          vector(n(0), n(0)),
          vectorTimes(
            vectorOver(gap.get(), vectorLength(gap.get())),
            speed.of(thisActor()),
          ),
        ),
      ),
    ],
  ),
]);

export const FollowsARoute = rule.traitRef('Follows a Route');

export default () => moduleFor(rule, 'routes');
