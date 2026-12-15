// What goes with the player from one scene to the next (specs/SCENE_TRANSITIONS_PLAN.md).
//
// An actor that `Goes to the Next Scene` is not removed when the World
// starts another scene: it is the same actor there, with its health, its bag
// and every reference to it. A FOUNDATION rule, because `World.startScene`
// asks about it whether or not a project names it.

import {RuleBuilder} from '../builders/RuleBuilder';

export const CARRY_OVER = {
  rule: 'carryOver',
  trait: 'goesToTheNextScene',
} as const;

const rule = new RuleBuilder({
  id: CARRY_OVER.rule,
  name: 'Carry Over',
  ability: 'Goes to the Next Scene',
});

export const GoesToTheNextSceneTrait = rule.addTrait({
  id: CARRY_OVER.trait,
  name: 'Goes to the Next Scene',
  description:
    'Is kept when another scene starts, and stands where that scene places one of its kind.',
});

export const CarryOverRule = rule.build();
