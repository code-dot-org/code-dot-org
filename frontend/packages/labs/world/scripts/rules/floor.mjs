import {
  intrinsicSize,
  position,
  rotation,
  setOpacity,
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
  keptBetween,
  minus,
  moduleFor,
  moreThan,
  n,
  negated,
  not,
  note,
  over,
  removeActor,
  rotated,
  thisActor,
  times,
  vector,
  viewSize,
  when,
  yes,
} from './dsl.mjs';

const rule = defineRule({
  name: 'Floor',
  ability: 'Stands on a Floor',
  purpose: `**Floor** stands a picture up on a floor that an effect has tipped back.

The **Perspective** effect draws a layer as a floor running off to a horizon.
Everything on that layer is tipped back with it, so a post lies flat. This rule
is for a second actor, on a layer in front: tell it which actor it **stands
for** and which actor the view is **seen from**, and each frame it goes where
that spot on the floor is drawn, upright, smaller the further away it is.

Its numbers are the effect's own. Change a knob of the effect and the same
number here, or the pictures drift off the floor.`,
  header: `// "Stands on a Floor" — a picture placed where a spot on a tipped floor is drawn.
//
// The floor is the Perspective effect's (\`fixtures/kart\`), which reads each
// screen row from further up the layer the nearer the row is to the horizon.
// With \`far\` how many times further away than the bottom row a spot is, the
// effect draws the layer's point (x, y), both 0 to 1 across the view, at
//
//     across = 0.5 + (x - 0.5) / (far * spread)
//     down   = horizon + (1 - horizon) / far
//
// where far = 1 + (base - y) / reach. This rule runs that forward for one
// spot: the place of the actor it stands for, seen from another actor through
// a camera that follows that one and turns with it.
//
// The arithmetic is here a second time because a rule cannot read an effect's
// graph (specs/KART_PLAN.md). The engine knows nothing of floors.
//
// It runs in \`react\`, after everything has moved and before the camera aims,
// so the picture and the view are of the same frame.`,
});

const stands = rule
  .trait('Stands on a Floor')
  .describe(
    'Is drawn upright where another actor is on a floor tipped back by the Perspective effect.',
  );

export const StandsOnAFloor = rule.traitRef('Stands on a Floor');

/** The actor on the floor whose picture this is. */
const standsFor = stands.actor('stands for');
/** The actor the camera follows and turns with. */
const seenFrom = stands.actor('seen from');
const horizon = stands.number('horizon', 0.3);
const spread = stands.number('spread', 0.1);
const reach = stands.number('reach', 0.125);
const base = stands.number('base', 0.56);
/** The floor layer's depth: how many views of it the picture holds. */
const floorDepth = stands.number('floor depth', 8);
/** Where the floor's far edge begins and where nothing is left. */
const fadesFrom = stands.number('fades from', 4.95);
const goneBy = stands.number('gone by', 5);
/** How big it is drawn for its place: 1 is the floor's own scale. */
const size = stands.number('size', 1);
/** How far above its spot it is drawn, in its own pixels: a hop, a hover. */
const lift = stands.number('lift', 0);
/** How many times further away than the bottom row; below 1 is nearer. */
const howFar = stands.number('how far', 1, {readonly: true});
/** Whether it has ever had something to stand for. */
const stood = stands.boolean('has stood', false, {readonly: true});

const off = rule.local('off', 'Vector');
const far = rule.local('far', 'Number');
const big = rule.local('big', 'Number');
const across = rule.local('across', 'Number');
const down = rule.local('down', 'Number');
const spot = rule.local('spot', 'Vector');

const me = () => thisActor();
// Only one still in the World: a value goes on holding an actor once removed.
const subject = () => inThisSpace(standsFor.of(me()));
const eye = () => inThisSpace(seenFrom.of(me()));

stands.step('stand on the floor', 'react', [
  doc(
    '**Where is my spot on the floor drawn?**\n\nThe actor this stands for is somewhere on the floor’s layer. The view is seen from another actor, facing the way that one faces. This works out where the Perspective effect draws that spot, and puts this actor there, standing up.\n\nThe four numbers `horizon`, `spread`, `reach` and `base` are the effect’s knobs. They have to match.',
  ),
  when([
    [
      both(anyOf(subject()), anyOf(eye())),
      [
        stood.set(me(), yes()),
        note('From the eye to the spot, turned so that ahead is up.'),
        off.let(
          rotated(
            vector(
              minus(position.x(subject()), position.x(eye())),
              minus(position.y(subject()), position.y(eye())),
            ),
            negated(rotation.of(eye())),
          ),
        ),
        note(
          'How many times further away than the bottom row. The layer is drawn `floor depth` times smaller, so a view of it is that many views of floor.',
        ),
        far.let(
          add(
            n(1),
            over(
              minus(
                minus(base.of(me()), n(0.5)),
                over(
                  axisOf('y', off.get()),
                  times(floorDepth.of(me()), axisOf('y', viewSize())),
                ),
              ),
              reach.of(me()),
            ),
          ),
        ),
        howFar.set(me(), far.get()),
        when(
          [
            [
              both(
                moreThan(far.get(), n(0.2)),
                moreThan(goneBy.of(me()), far.get()),
              ),
              [
                note('Twice as far is half as big, and half as far across.'),
                big.let(
                  over(
                    size.of(me()),
                    times(
                      times(floorDepth.of(me()), spread.of(me())),
                      far.get(),
                    ),
                  ),
                ),
                across.let(
                  over(
                    axisOf('x', off.get()),
                    times(
                      times(floorDepth.of(me()), spread.of(me())),
                      far.get(),
                    ),
                  ),
                ),
                note(
                  'Down the view from its middle: the horizon, and the rest of the way shared out by distance.',
                ),
                down.let(
                  times(
                    axisOf('y', viewSize()),
                    add(
                      minus(horizon.of(me()), n(0.5)),
                      over(minus(n(1), horizon.of(me())), far.get()),
                    ),
                  ),
                ),
                note(
                  'Its foot is on the spot, so its middle is half its height above. Turned back the way the eye faces, since the camera is.',
                ),
                spot.let(
                  rotated(
                    vector(
                      across.get(),
                      minus(
                        minus(
                          down.get(),
                          over(times(intrinsicSize.y(me()), big.get()), n(2)),
                        ),
                        times(lift.of(me()), big.get()),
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
                note('At the far edge: all there before it, gone by its end.'),
                setOpacity(
                  me(),
                  keptBetween(
                    over(
                      minus(goneBy.of(me()), far.get()),
                      minus(goneBy.of(me()), fadesFrom.of(me())),
                    ),
                    n(0),
                    n(1),
                  ),
                ),
              ],
            ],
          ],
          [
            note('Behind the view, or past the far edge.'),
            setOpacity(me(), n(0)),
          ],
        ),
      ],
    ],
    [
      both(stood.of(me()), not(anyOf(subject()))),
      [note('What it stood for is gone, so it goes too.'), removeActor(me())],
    ],
  ]),
]);

export default () => moduleFor(rule, 'floor');
