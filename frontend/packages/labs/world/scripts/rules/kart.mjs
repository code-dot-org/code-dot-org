import {CanMove, rotation, velocity} from './builtins.mjs';
import {pushedForward, speedAhead} from './drive.mjs';
import {
  add,
  atLeast,
  both,
  defineRule,
  doc,
  equals,
  frameTime,
  keptBetween,
  keyDown,
  minus,
  moduleFor,
  moreThan,
  n,
  no,
  not,
  note,
  over,
  pick,
  root,
  thisActor,
  times,
  vector,
  vectorLength,
  vectorMinus,
  vectorPlus,
  vectorTimes,
  when,
  yes,
} from './dsl.mjs';

const rule = defineRule({
  name: 'Kart Drive',
  ability: 'Drives Like a Kart',
  purpose: `**Kart Drive** is the arrow keys as an arcade kart racer reads them.

Up speeds it up to a top speed, down brakes and then backs up, and letting go
rolls it to a stop. Left and right steer, more the faster it goes and not at
all standing still. It slides a little through a turn before its grip pulls it
straight.

Hold **space** while turning to drift: it turns tighter, slides wider and
charges a boost, which it gets when you let go.

Give an actor **Drives Like a Kart**. It does its own slowing, so it wants no
Drag.`,
  header: `// "Drives Like a Kart" — a top speed, steering that needs speed, grip, a drift.
//
// Arrow Drive adds thrust to a velocity and lets Drag take it away; a ship.
// This keeps ONE number, how fast it is going along its nose, and moves that
// toward what the pedals ask for at a rate that depends on which pedal: so a
// kart has a top speed, brakes harder than it speeds up, and rolls to a stop.
//
// What is left of the velocity is sideways, the slide. Grip takes some of it
// each frame and adds it to the speed along the nose, so a turn costs no
// speed: eating the slide instead stalled a kart in any long turn. Turning changes which way the nose points before the two are split,
// so a turn at speed makes slide and a turn at a crawl makes none.
//
// A drift is a second set of the same two numbers, a tighter turn and less
// grip, held while space is. Its length charges a boost.
//
// One step, in \`decide\`, in that order: steer, pedals, drift, then the
// velocity put back together. Physics moves it.`,
});
rule.uses('Physics');
rule.uses('Arrow Drive');

const kart = rule
  .trait('Drives Like a Kart')
  .describe(
    'Speeds up to a top speed, steers by how fast it goes, and drifts with space.',
  );
kart.uses(CanMove);

export const DrivesLikeAKart = rule.traitRef('Drives Like a Kart');

const topSpeed = kart.number('top speed', 3);
const acceleration = kart.number('acceleration', 2);
const braking = kart.number('braking', 5);
const reverseSpeed = kart.number('reverse speed', 1);
// Speeds are in the velocity's units, about three tiles a second each.
/** How fast it loses speed with no pedal down. */
const rolling = kart.number('rolling', 1.2);
const turnSpeed = kart.number('turn speed', 130);
/** The speed from which it steers at its full turn speed. */
const steersFullyAt = kart.number('steers fully at', 1.2);
/** How much of its slide goes each second; 1 is all of it in a second. */
const grip = kart.number('grip', 5);
const driftGrip = kart.number('drift grip', 1.2);
/** How many times tighter it turns in a drift. */
const driftTurn = kart.number('drift turn', 1.5);
/** Seconds of drifting for a whole boost. */
const chargeTime = kart.number('charge time', 1.5);
/** The speed a whole boost adds. */
const boost = kart.number('boost', 2);
const drifting = kart.boolean('drifting', false, {readonly: true});
/** 0 to 1: how much of a boost the drift has earned. */
const charge = kart.number('charge', 0, {readonly: true});
/** Along its nose; negative backing up. */
const speed = kart.number('speed', 0, {readonly: true});

const startsDrifting = kart.event(['starts drifting']);
const boosts = kart.event(['boosts']);
const stopsDrifting = kart.event(['stops drifting']);
/** Raised on each frame its `charge` is not what it was the frame before. */
const chargeChanges = kart.event(['charge changes']);

const steer = rule.local('steer', 'Number');
const ahead = rule.local('ahead', 'Number');
const want = rule.local('want', 'Number');
const rate = rule.local('rate', 'Number');
const slide = rule.local('slide', 'Vector');
const keep = rule.local('keep', 'Number');
const charged = rule.local('charged', 'Number');

const me = () => thisActor();

kart.step('drive', 'decide', [
  doc(
    '**A kart, in four parts.**\n\n1. *Steer.* Left and right turn it, by how fast it is going: a kart standing still does not turn.\n2. *Pedals.* Up, down or neither says what speed it wants, and how quickly it gets there.\n3. *Drift.* Space while turning starts one; letting go ends it with a boost.\n4. *Put it together.* Its speed along its nose, plus whatever sideways slide its grip has not eaten yet.',
  ),
  note('Right is 1, left is -1, both or neither is 0.'),
  steer.let(
    add(
      pick(keyDown('right arrow'), n(1), n(0)),
      pick(keyDown('left arrow'), n(-1), n(0)),
    ),
  ),
  note(
    'Turn by how fast it is going, up to full. Backing up, the sign turns it the other way, as a car does.',
  ),
  rotation.set(
    me(),
    add(
      rotation.of(me()),
      times(
        times(
          times(steer.get(), turnSpeed.of(me())),
          keptBetween(
            over(speedAhead({who: me()}), steersFullyAt.of(me())),
            n(-1),
            n(1),
          ),
        ),
        times(pick(drifting.of(me()), driftTurn.of(me()), n(1)), frameTime()),
      ),
    ),
  ),
  note('How fast it is going along the way it NOW points.'),
  ahead.let(speedAhead({who: me()})),
  note('The rest of its velocity is the slide.'),
  slide.let(
    vectorMinus(
      velocity.of(me()),
      pushedForward({who: me(), amount: ahead.get()}),
    ),
  ),
  note(
    'Grip takes some of the slide each frame, all of it when grip is very high, and turns it into speed the way the kart points, so a turn neither loses speed nor gains it.',
  ),
  keep.let(
    minus(
      n(1),
      keptBetween(
        times(
          pick(drifting.of(me()), driftGrip.of(me()), grip.of(me())),
          frameTime(),
        ),
        n(0),
        n(1),
      ),
    ),
  ),
  ahead.set(
    times(
      root(
        add(
          times(ahead.get(), ahead.get()),
          times(
            times(vectorLength(slide.get()), vectorLength(slide.get())),
            minus(n(1), times(keep.get(), keep.get())),
          ),
        ),
      ),
      pick(moreThan(n(0), ahead.get()), n(-1), n(1)),
    ),
  ),
  note('The pedals: the speed it wants, and how fast it changes.'),
  want.let(n(0)),
  rate.let(rolling.of(me())),
  when([
    [
      keyDown('up arrow'),
      [want.set(topSpeed.of(me())), rate.set(acceleration.of(me()))],
    ],
    [
      keyDown('down arrow'),
      [
        want.set(times(reverseSpeed.of(me()), n(-1))),
        rate.set(
          pick(
            moreThan(ahead.get(), n(0)),
            braking.of(me()),
            acceleration.of(me()),
          ),
        ),
      ],
    ],
  ]),
  ahead.set(
    add(
      ahead.get(),
      keptBetween(
        minus(want.get(), ahead.get()),
        times(times(rate.get(), frameTime()), n(-1)),
        times(rate.get(), frameTime()),
      ),
    ),
  ),
  charged.let(charge.of(me())),
  note('A drift starts with space, a turn and some speed.'),
  when([
    [
      drifting.of(me()),
      [
        when(
          [
            [
              both(
                keyDown('space'),
                moreThan(ahead.get(), over(steersFullyAt.of(me()), n(2))),
              ),
              [
                charge.set(
                  me(),
                  keptBetween(
                    add(
                      charge.of(me()),
                      over(frameTime(), chargeTime.of(me())),
                    ),
                    n(0),
                    n(1),
                  ),
                ),
              ],
            ],
          ],
          [
            note('Let go: what it charged is added to its speed.'),
            when([
              [
                atLeast(charge.of(me()), n(0.25)),
                [
                  ahead.set(
                    add(ahead.get(), times(boost.of(me()), charge.of(me()))),
                  ),
                  boosts({}, me()),
                ],
              ],
            ]),
            drifting.set(me(), no()),
            charge.set(me(), n(0)),
            stopsDrifting({}, me()),
          ],
        ),
      ],
    ],
    [
      both(
        both(
          keyDown('space'),
          not(moreThan(n(1), times(steer.get(), steer.get()))),
        ),
        moreThan(ahead.get(), steersFullyAt.of(me())),
      ),
      [
        drifting.set(me(), yes()),
        charge.set(me(), n(0)),
        startsDrifting({}, me()),
      ],
    ],
  ]),
  note('Say so when the charge moved, so nothing has to watch it.'),
  when([
    [not(equals(charge.of(me()), charged.get())), [chargeChanges({}, me())]],
  ]),
  speed.set(me(), ahead.get()),
  velocity.set(
    me(),
    vectorPlus(
      pushedForward({who: me(), amount: ahead.get()}),
      vectorTimes(slide.get(), vector(keep.get(), keep.get())),
    ),
  ),
]);

export default () => moduleFor(rule, 'kart');
