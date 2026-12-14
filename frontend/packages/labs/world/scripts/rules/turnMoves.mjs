import {position} from './builtins.mjs';
import {
  absolute,
  anyOf,
  atLeast,
  both,
  defineRule,
  doc,
  equals,
  hasTrait,
  minus,
  moduleFor,
  n,
  not,
  over,
  param,
  pick,
  signOf,
  thisActor,
  when,
} from './dsl.mjs';
import {FillsATile, StepsOnTheGrid, stepBy, tileSize} from './grid.mjs';
import {HasHealth, takeDamage} from './health.mjs';
import {endTheTurn} from './turns.mjs';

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
rule.uses('Health');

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

const stepsAway = rule
  .trait('Steps Away')
  .describe('Each turn, steps one square further from an actor.');
stepsAway.uses(StepsOnTheGrid);
stepsAway.uses(FillsATile);
stepsAway.uses(TAKES_A_TURN);

/** Who to get away from. Empty until something says. */
const fleeing = stepsAway.actor('steps away from');

stepsAway.reacts(TAKES_ITS_TURN, [
  when([
    [
      anyOf(fleeing.of(thisActor())),
      [
        awayX.let(
          minus(position.x(thisActor()), position.x(fleeing.of(thisActor()))),
        ),
        awayY.let(
          minus(position.y(thisActor()), position.y(fleeing.of(thisActor()))),
        ),
        doc(
          'Along whichever way it is already further off, so it runs straight on; across, when they are level. On the same square, nowhere.',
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

const striker = rule
  .trait('Strikes What It Bumps')
  .describe('Stepping into something with health hurts it.');
striker.uses(StepsOnTheGrid);
striker.expects(HasHealth, 'can be struck', 'What');

/** How much a strike takes off. */
const strikeDamage = striker.number('strike damage', 1);

/** `when ⟨Player⟩ strikes ⟨what⟩` — raised after the damage is taken. */
const strikes = striker.event(['strikes', param('what', 'actor')], {
  simple: true,
});

/** What was in the way, which `bumps into` carries. */
const bumped = () => ({type: 'world_object_actor'});

striker.reacts('world_on_Grid_BumpsIntoEvent', [
  when([
    [
      hasTrait(bumped(), HasHealth),
      [
        takeDamage({amount: strikeDamage.of(thisActor())}, bumped()),
        strikes({what: bumped()}, thisActor()),
        doc(
          'A strike is the move. What acts when a turn passes is already spending one; what acts on its own, the player, spends it here.',
        ),
        when([[not(hasTrait(thisActor(), TAKES_A_TURN)), [endTheTurn({})]]]),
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
