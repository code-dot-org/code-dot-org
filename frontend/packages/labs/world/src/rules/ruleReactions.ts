// A trait's reactions on a page of their own (specs/RULE_EDITOR_PLAN.md,
// "Reactions"): an event the trait answers for every actor wearing it, and
// what it does then.
//
// A reaction is the hat it is, its body hung below (`RuleTrait.reactions`).
// It has no name and no id: the trail names it by its trait and its place
// among the trait's reactions, and the page's workspace is the hat itself.

import type {Block} from '../actors/actorData';
import {isEventHat} from '../blockly/eventChoices';

import type {RuleData, RuleTrait} from './ruleData';

/** A reaction's place: its trait, and where it is among the trait's. */
export interface ReactionAt {
  trait: string;
  at: number;
}

/** The id the trail names a reaction by: `Carries#0`. */
export const reactionId = ({trait, at}: ReactionAt): string => `${trait}#${at}`;

const traitOf = (data: RuleData, name: string): RuleTrait | undefined =>
  (data.traits ?? []).find(trait => trait.name === name);

/** A trait's reactions. */
export const reactionsOf = (data: RuleData, trait: string): readonly Block[] =>
  traitOf(data, trait)?.reactions ?? [];

export const reactionOf = (data: RuleData, {trait, at}: ReactionAt) =>
  reactionsOf(data, trait)[at];

/** …and back, or nothing for an id that names no reaction of the rule. */
export function reactionAtOf(
  data: RuleData,
  id: string,
): ReactionAt | undefined {
  const hash = id.lastIndexOf('#');
  const trait = id.slice(0, hash);
  const at = Number(id.slice(hash + 1));
  return hash > 0 && Number.isInteger(at) && reactionsOf(data, trait)[at]
    ? {trait, at}
    : undefined;
}

function withReactions(
  data: RuleData,
  trait: string,
  reactions: Block[],
): RuleData {
  return {
    ...data,
    traits: (data.traits ?? []).map(one => {
      if (one.name !== trait) {
        return one;
      }
      const next = {...one};
      if (reactions.length) {
        next.reactions = reactions;
      } else {
        delete next.reactions;
      }
      return next;
    }),
  };
}

/** The data with a new reaction for `trait`, to `hat`, and where it is. */
export function addReaction(
  data: RuleData,
  trait: string,
  hat: string,
): {data: RuleData; place: ReactionAt} {
  const reactions = [...reactionsOf(data, trait), {type: hat}];
  return {
    data: withReactions(data, trait, reactions),
    place: {trait, at: reactions.length - 1},
  };
}

export const removeReaction = (
  data: RuleData,
  {trait, at}: ReactionAt,
): RuleData =>
  withReactions(
    data,
    trait,
    reactionsOf(data, trait).filter((_, i) => i !== at),
  );

/** The data with one reaction replaced; the same data when it is unchanged. */
function setReaction(data: RuleData, place: ReactionAt, next: Block): RuleData {
  const reactions = [...reactionsOf(data, place.trait)];
  const was = reactions[place.at];
  if (!was || JSON.stringify(next) === JSON.stringify(was)) {
    return data;
  }
  reactions[place.at] = next;
  return withReactions(data, place.trait, reactions);
}

/**
 * The data with a reaction answering another event. What it does is kept;
 * the old hat's own choices (an edge, a key) are not, since the new hat has
 * none of the same.
 */
export function setReactionHat(
  data: RuleData,
  place: ReactionAt,
  hat: string,
): RuleData {
  const was = reactionOf(data, place);
  if (!was || was.type === hat) {
    return data;
  }
  return setReaction(data, place, {
    type: hat,
    ...(was.next ? {next: was.next} : {}),
  });
}

/** The workspace a reaction is written on: its hat, and the rule's variables. */
export function reactionDocument(data: RuleData, place: ReactionAt): string {
  const hat = reactionOf(data, place);
  return JSON.stringify(
    {
      blocks: {
        languageVersion: 0,
        blocks: hat ? [{...hat, x: 20, y: 20}] : [],
      },
      ...(data.variables ? {variables: data.variables} : {}),
    },
    null,
    2,
  );
}

/**
 * The data with what that workspace saved: the reaction as its first event
 * hat, and the variables. A page with no hat on it keeps the reaction it
 * had; taking it away is Delete's.
 */
export function withReactionDocument(
  data: RuleData,
  place: ReactionAt,
  saved: string,
): RuleData {
  let document: {
    blocks?: {blocks?: Array<Block & {x?: number; y?: number}>};
    variables?: unknown[];
  };
  try {
    document = JSON.parse(saved);
  } catch {
    return data;
  }
  const found = (document.blocks?.blocks ?? []).find(root =>
    isEventHat(root.type ?? ''),
  );
  let next = data;
  if (found) {
    const hat: Block = {...found};
    delete hat.x;
    delete hat.y;
    next = setReaction(data, place, hat);
  }
  if (!document.variables) {
    return next;
  }
  return JSON.stringify(document.variables) === JSON.stringify(next.variables)
    ? next
    : {...next, variables: document.variables};
}
