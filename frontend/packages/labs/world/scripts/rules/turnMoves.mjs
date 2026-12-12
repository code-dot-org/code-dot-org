import {position} from './builtins.mjs';
import {
  absolute,
  anyOf,
  atLeast,
  both,
  defineRule,
  doc,
  equals,
  minus,
  moduleFor,
  n,
  over,
  pick,
  signOf,
  thisActor,
  when,
} from './dsl.mjs';
import {FillsATile, StepsOnTheGrid, stepBy, tileSize} from './grid.mjs';

const rule = defineRule({
  name: 'Turn Moves',
  ability: 'Moves on Its Turn',
  purpose: `**Turn Moves** is what something on a grid does with its turn.

Grid moves a thing a square at a time and Turns says when it is somebody's
turn; neither says what to do with one. This does: step toward somebody, step
any way, or step along a beat.

Give an enemy **Steps Toward**, **Wanders on the Grid** or **Walks a Beat on
the Grid**. Each takes a turn, and steps as anything on the grid steps.`,
  header: `// "Moves on Its Turn" — what something on a grid does with its turn.
//
// A rule of its own, between two that do not need each other: a Sokoban has a
// grid and no turns, and a turn can be taken by something that never moves.
// Putting these in either would make every project that held one hold both.
//
// EACH IS A REACTION to \`takes its turn\`, so nothing in an actor's own code
// says it, and each steps with Grid's own \`step\`: where it fits, pushing
// what can be pushed, and bumping what cannot (\`bumps into\`). What a bump
// means is the game's, as what a stomp means is.`,
});
rule.uses('Grid');
rule.uses('Turns');

const TAKES_ITS_TURN = 'world_on_Turns_TakesItsTurnEvent';
const TAKES_A_TURN = 'Turns#TakesATurnTrait';

const stepsToward = rule
  .trait('Steps Toward')
  .describe('Each turn, steps one square closer to an actor.');
stepsToward.uses(StepsOnTheGrid);
// Takes up its square: what it reaches it bumps into, and is bumped into.
stepsToward.uses(FillsATile);
stepsToward.uses(TAKES_A_TURN);

/** Who to close on. Empty until something says. */
const closingOn = stepsToward.actor('steps toward');

const awayX = rule.local('awayX', 'Number');
const awayY = rule.local('awayY', 'Number');

stepsToward.reacts(TAKES_ITS_TURN, [
  when([
    [
      anyOf(closingOn.of(thisActor())),
      [
        awayX.let(
          minus(position.x(closingOn.of(thisActor())), position.x(thisActor())),
        ),
        awayY.let(
          minus(position.y(closingOn.of(thisActor())), position.y(thisActor())),
        ),
        doc(
          'Along whichever way it is further off, so it closes the longer gap first; on the same square, nowhere.',
        ),
        when([
          [
            both(
              atLeast(absolute(awayX.get()), absolute(awayY.get())),
              atLeast(
                absolute(awayX.get()),
                over(tileSize.of(thisActor()), n(2)),
              ),
            ),
            [stepBy({across: signOf(awayX.get()), down: n(0)}, thisActor())],
          ],
          [
            atLeast(
              absolute(awayY.get()),
              over(tileSize.of(thisActor()), n(2)),
            ),
            [stepBy({across: n(0), down: signOf(awayY.get())}, thisActor())],
          ],
        ]),
      ],
    ],
  ]),
]);

const wandersGrid = rule
  .trait('Wanders on the Grid')
  .describe('Each turn, steps one square any way it can.');
wandersGrid.uses(StepsOnTheGrid);
// Takes up its square: what it reaches it bumps into, and is bumped into.
wandersGrid.uses(FillsATile);
wandersGrid.uses(TAKES_A_TURN);

const whichWay = rule.local('whichWay', 'Number');

wandersGrid.reacts(TAKES_ITS_TURN, [
  whichWay.let({
    type: 'math_random_int',
    inputs: {FROM: {block: n(0)}, TO: {block: n(3)}},
  }),
  stepBy(
    {
      across: pick(
        equals(whichWay.get(), n(0)),
        n(1),
        pick(equals(whichWay.get(), n(1)), n(-1), n(0)),
      ),
      down: pick(
        equals(whichWay.get(), n(2)),
        n(1),
        pick(equals(whichWay.get(), n(3)), n(-1), n(0)),
      ),
    },
    thisActor(),
  ),
]);

const beat = rule
  .trait('Walks a Beat on the Grid')
  .describe('Each turn, steps along its beat, turning back when blocked.');
beat.uses(StepsOnTheGrid);
// Takes up its square: what it reaches it bumps into, and is bumped into.
beat.uses(FillsATile);
beat.uses(TAKES_A_TURN);

/** Which way the beat runs, in squares a turn: across 1 is to the right. */
const beatAcross = beat.number('beat across', 1);
const beatDown = beat.number('beat down', 0);

beat.reacts(TAKES_ITS_TURN, [
  stepBy(
    {across: beatAcross.of(thisActor()), down: beatDown.of(thisActor())},
    thisActor(),
  ),
]);
beat.reacts('world_on_Grid_IsBlockedEvent', [
  doc(
    'The other way from the next turn on. The turn that found the way shut is spent finding it.',
  ),
  beatAcross.set(thisActor(), minus(n(0), beatAcross.of(thisActor()))),
  beatDown.set(thisActor(), minus(n(0), beatDown.of(thisActor()))),
]);

export default () => moduleFor(rule, 'turnMoves');
