import {
  intrinsicSize,
  position,
  rotation,
  setPosition,
  setScale,
} from './builtins.mjs';
import {
  add,
  anyOf,
  axisOf,
  both,
  defineRule,
  doc,
  inThisSpace,
  minus,
  moduleFor,
  moreThan,
  n,
  note,
  over,
  remainder,
  rotated,
  thisActor,
  times,
  vector,
  viewSize,
  when,
} from './dsl.mjs';

const rule = defineRule({
  name: 'Sky',
  ability: 'Is a Sky',
  purpose: `**Sky** keeps a wide picture level across the top of a view that turns.

A camera that turns with an actor turns everything it shows. A sky should not
turn: it should stay level and slide sideways. Tell this actor which actor the
view is **seen from**, and each frame it sits over the top of the view, level,
and slides across by how far that actor has turned.

The picture has to be the same scene more than once, side by side, so that
sliding it by one of them shows the same picture again.`,
  header: `// "Is a Sky" — a wide picture held level at the top of a view that turns.
//
// The camera follows an actor and turns with it (\`fixtures/kart\`), so
// whatever is in its space is turned on the screen. This actor undoes that for
// itself: it takes the same position and the same rotation as the actor the
// view is seen from, which leaves it still and level on the screen, and then
// slides across the view by that actor's rotation.
//
// The slide wraps at one loop of the picture. The picture holds \`loops\` of
// them side by side, so a slide of at most half a loop either way always
// leaves the view covered, provided one loop is drawn at least as wide as the
// view.
//
// The engine knows nothing of skies (specs/KART_PLAN.md).
//
// It runs in \`react\`, after everything has moved and before the camera aims,
// so the picture and the view are of the same frame.`,
});

const sky = rule
  .trait('Is a Sky')
  .describe(
    'Stays level over the top of a view that turns with another actor, sliding sideways as that actor turns.',
  );

export const IsASky = rule.traitRef('Is a Sky');

/** The actor the camera follows and turns with. */
const seenFrom = sky.actor('seen from');
/** How far down the view it reaches, 0 the top and 1 the bottom. */
const reaches = sky.number('reaches', 0.3);
/** How many times its picture holds the same scene, side by side. */
const loops = sky.number('loops', 2);
/** How many loops go past in one whole turn. A whole number, or it jumps. */
const loopsPerTurn = sky.number('loops per turn', 2);

const big = rule.local('big', 'Number');
const loop = rule.local('loop', 'Number');
const turned = rule.local('turned', 'Number');
const spot = rule.local('spot', 'Vector');

const me = () => thisActor();
// Only one still in the World: a value goes on holding an actor once removed.
const eye = () => inThisSpace(seenFrom.of(me()));

sky.step('stay level', 'react', [
  doc(
    '**Where does the sky go this frame?**\n\nThe camera turns with the actor the view is seen from, so it would turn the sky too. This puts the sky where that actor is and turns it the same way, which cancels out on the screen, then slides it sideways by how far that actor has turned.',
  ),
  when([
    [
      both(anyOf(eye()), moreThan(intrinsicSize.y(me()), n(0))),
      [
        note('Its picture has a size once it has loaded, and not before.'),
        note('Big enough to reach as far down the view as it should.'),
        big.let(
          over(
            times(reaches.of(me()), axisOf('y', viewSize())),
            intrinsicSize.y(me()),
          ),
        ),
        note('How wide one of its loops is drawn.'),
        loop.let(over(times(intrinsicSize.x(me()), big.get()), loops.of(me()))),
        note(
          'How far through a loop the turn is, from minus a half to a half. Twice through the remainder, since a turn to the left counts down.',
        ),
        turned.let(
          minus(
            remainder(
              add(
                remainder(
                  over(
                    times(rotation.of(eye()), loopsPerTurn.of(me())),
                    n(360),
                  ),
                  n(1),
                ),
                n(1.5),
              ),
              n(1),
            ),
            n(0.5),
          ),
        ),
        note(
          'A turn to the right slides it left. Its middle is half its height below the top of the view. Turned the way the eye faces, since the camera is.',
        ),
        spot.let(
          rotated(
            vector(
              times(times(turned.get(), loop.get()), n(-1)),
              times(
                axisOf('y', viewSize()),
                minus(over(reaches.of(me()), n(2)), n(0.5)),
              ),
            ),
            rotation.of(eye()),
          ),
        ),
        setPosition(
          me(),
          add(position.x(eye()), axisOf('x', spot.get())),
          add(position.y(eye()), axisOf('y', spot.get())),
        ),
        rotation.set(me(), rotation.of(eye())),
        setScale(me(), big.get(), big.get()),
      ],
    ],
  ]),
]);

export default () => moduleFor(rule, 'sky');
