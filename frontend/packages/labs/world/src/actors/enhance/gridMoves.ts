// A turn-based game's rows (specs/ENEMIES_PLAN.md, step 4): something that
// moves a square at a time on the arrow keys and ends a turn with each step,
// and what an enemy does with the turns that passes.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules, me} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {huntRow} from './hunts';
import {
  addRoot,
  down,
  electTraits,
  hasRoot,
  rootsOf,
  wears,
  withRoots,
  type BlockJson,
} from './patch';

const STEPS = 'Grid#StepsOnTheGridTrait';
/** Takes up its square, so it is bumped into rather than stepped through. */
const FILLS = 'Grid#FillsATileTrait';
const KEYBOARD = 'Input#TakesKeyboardInputTrait';
const PRESSES = 'world_on_Input_PressesEvent';
const FINISHES = 'world_on_Grid_FinishesAStepEvent';
const END_TURN = 'world_do_Turns_EndTheTurnAction';

const ARROWS = [
  ['up arrow', 'StepUpAction'],
  ['down arrow', 'StepDownAction'],
  ['left arrow', 'StepLeftAction'],
  ['right arrow', 'StepRightAction'],
] as const;

/** `when ⟨me⟩ presses ⟨arrow⟩ → step ⟨me⟩ that way`. */
const stepOn = (key: string, action: string): BlockJson => ({
  type: PRESSES,
  fields: {FILTER0: key},
  next: {block: {type: `world_do_Grid_${action}`, inputs: {ACTOR: me()}}},
});

const stepsOn = (key: string, action: string) => (block: BlockJson) =>
  block.type === PRESSES &&
  block.fields?.FILTER0 === key &&
  !block.fields?.SUBJECT &&
  [...down(block)].some(row => row.type === `world_do_Grid_${action}`);

/** `when ⟨me⟩ finishes a step → end the turn`: a move made is a turn taken. */
const endsTurn = (): BlockJson => ({
  type: FINISHES,
  next: {block: {type: END_TURN}},
});

const endsItsTurn = (block: BlockJson) =>
  block.type === FINISHES &&
  !block.fields?.SUBJECT &&
  [...down(block)].some(row => row.type === END_TURN);

export const gridControlsEnhancement: Enhancement = {
  id: 'grid-controls',
  subject: 'actor',
  name: 'Moves a square at a time',
  description:
    'Gives this actor a turn-based control scheme: each arrow key steps it one whole square, where the way is clear, and each step it finishes ends the turn, so everything that takes turns then takes one. The keys and the turn are blocks in its file.',
  brings: [
    'Steps on the Grid',
    'Fills a Tile',
    'Reads the Keyboard',
    'Takes Turns',
    'four keys, and a line ending the turn',
  ],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return (
      wears(actor, STEPS) &&
      ARROWS.every(([key, action]) => hasRoot(actor, stepsOn(key, action))) &&
      hasRoot(actor, endsItsTurn)
    );
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Grid', 'Input', 'Turns']);
    return editActor(current, target, data => {
      let next = electTraits(data, [STEPS, FILLS, KEYBOARD]);
      for (const [key, action] of ARROWS) {
        if (!hasRoot(next, stepsOn(key, action))) {
          next = addRoot(next, stepOn(key, action));
        }
      }
      return hasRoot(next, endsItsTurn) ? next : addRoot(next, endsTurn());
    });
  },
  // Its own way, since Fills a Tile is also a row of its own, and taking
  // this one away by what the others do not write would leave the square.
  remove(source: MultiFileSource, target: EnhanceTarget) {
    const ours = new Set([STEPS, FILLS, KEYBOARD]);
    return editActor(source, target, data =>
      withRoots(
        {...data, traits: (data.traits ?? []).filter(one => !ours.has(one))},
        rootsOf(data).filter(
          root =>
            !endsItsTurn(root) &&
            !ARROWS.some(([key, action]) => stepsOn(key, action)(root)),
        ),
      ),
    );
  },
};

export const stepsTowardEnhancement = huntRow({
  id: 'steps-toward',
  name: 'Steps toward somebody',
  description:
    'Sets this actor closing on another one a square at a time: each turn it steps one square nearer, the longer way first. It takes up its square, so what it reaches it bumps into rather than walks through, and what a bump means is a handler on “bumps into”.',
  brings: ['Steps Toward', 'Fills a Tile', 'a line saying who'],
  label: 'Stepping toward',
  rules: ['Turn Moves'],
  traits: ['Turn Moves#StepsTowardTrait'],
  property: 'world_set_TurnMoves_StepsTowardProperty',
});

export const stepsAwayEnhancement = huntRow({
  id: 'steps-away',
  name: 'Steps away from somebody',
  description:
    'Sets this actor getting away from another one a square at a time: each turn it steps one square further off, straight on the way it is already furthest. It takes up its square, so a wall or a corner stops it.',
  brings: ['Steps Away', 'Fills a Tile', 'a line saying who'],
  label: 'Stepping away from',
  rules: ['Turn Moves'],
  traits: ['Turn Moves#StepsAwayTrait'],
  property: 'world_set_TurnMoves_StepsAwayFromProperty',
});

export const letsThroughEnhancement = huntRow({
  id: 'lets-through',
  name: 'Lets somebody through',
  description:
    'Makes this actor fill its square for everything except one kind of actor: water a crate can be pushed into and the player cannot walk on. Who may enter is a line in its file, and “is entered by” says when something does.',
  brings: ['Lets Through', 'Fills a Tile', 'a line saying who'],
  label: 'Letting through',
  rules: ['Grid'],
  traits: ['Grid#LetsThroughTrait'],
  property: 'world_set_Grid_LetsThroughProperty',
});

export const goalSquareEnhancement = huntRow({
  id: 'goal-square',
  name: 'Is a goal for somebody',
  description:
    'Makes this actor a goal square: a mark that wants one kind of actor resting on it, a crate on its spot. It says “is covered” and “is uncovered” as that changes, and the game hears “all goals are covered” when the last one is. It fills nothing; things step onto it.',
  brings: ['Is a Goal', 'a line saying who'],
  label: 'A goal for',
  rules: ['Grid'],
  traits: ['Grid#IsAGoalTrait'],
  property: 'world_set_Grid_GoalForProperty',
});

const STRIKES = 'Turn Moves#StrikesWhatItBumpsTrait';

export const gridStrikesEnhancement: Enhancement = {
  id: 'grid-strikes',
  subject: 'actor',
  name: 'Attacks by bumping',
  description:
    'Makes stepping into something with health an attack: the step is not taken, and what was in the way takes damage. For the player, the attack is the turn. How much it takes off is a block in its file, and “strikes” says when it lands.',
  brings: ['Strikes What It Bumps'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), STRIKES);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Turn Moves']);
    return editActor(current, target, data => electTraits(data, [STRIKES]));
  },
};

/** A row that is a turn-taking trait and its square. */
const turnRow = (spec: {
  id: string;
  name: string;
  description: string;
  brings: string;
  trait: string;
}): Enhancement => ({
  id: spec.id,
  subject: 'actor',
  name: spec.name,
  description: spec.description,
  brings: [spec.brings, 'Fills a Tile'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), spec.trait);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Turn Moves']);
    return editActor(current, target, data => electTraits(data, [spec.trait]));
  },
});

export const gridWandersEnhancement = turnRow({
  id: 'grid-wanders',
  name: 'Wanders a square at a time',
  description:
    'Sends this actor one square any way it can each turn, with nothing on its mind.',
  brings: 'Wanders on the Grid',
  trait: 'Turn Moves#WandersOnTheGridTrait',
});

export const gridBeatEnhancement = turnRow({
  id: 'grid-beat',
  name: 'Paces a square at a time',
  description:
    'Sends this actor one square along its beat each turn, and back the other way once the way is shut. Which way the beat runs is two blocks in its file.',
  brings: 'Walks a Beat on the Grid',
  trait: 'Turn Moves#WalksABeatOnTheGridTrait',
});

/** A row that is one of Grid's own traits. */
const gridRow = (spec: {
  id: string;
  name: string;
  description: string;
  traits: readonly string[];
  brings: readonly string[];
}): Enhancement => ({
  id: spec.id,
  subject: 'actor',
  name: spec.name,
  description: spec.description,
  brings: spec.brings,
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return spec.traits.every(trait => wears(actor, trait));
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Grid']);
    return editActor(current, target, data => electTraits(data, spec.traits));
  },
});

export const fillsATileEnhancement = gridRow({
  id: 'fills-a-tile',
  name: 'Fills its square',
  description:
    'Makes this actor take up a whole square of the grid, so nothing can step into it: a wall, in a game that moves a square at a time. Something stepping at it bumps into it.',
  traits: [FILLS],
  brings: ['Fills a Tile'],
});

export const gridSlidesEnhancement = gridRow({
  id: 'grid-slides',
  name: 'Slides until something stops it',
  description:
    'Makes each step this actor takes carry on in a straight line, square after square, until something is in the way: a floor of ice, or a block that slides when pushed. It pushes nothing as it goes.',
  traits: ['Grid#SlidesOnTheGridTrait'],
  brings: ['Slides on the Grid'],
});

export const canBePushedEnhancement = gridRow({
  id: 'can-be-pushed',
  name: 'Can be pushed a square',
  description:
    'Makes this actor a crate: stepped into, it slides one square along, if the square past it is free. Two in a row do not move.',
  traits: ['Grid#CanBePushedTrait'],
  brings: ['Fills a Tile', 'Can Be Pushed'],
});
