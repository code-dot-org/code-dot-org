// What a starter level's card says an actor can do, and what it could be
// given: the mode's verbs, each read off the project
// (specs/STARTER_MODE_PLAN.md).
//
// A verb is an enhancement under a shorter sentence. One the enhancement
// itself refuses this actor, or does not offer in this project, is left out.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {
  enhancementById,
  enhanceWith,
  type EnhanceChoice,
  type EnhanceTarget,
} from '../actors/enhance/enhancements';
import {hasEnhancement, withoutEnhancement} from '../actors/enhance/unenhance';
import {STARTER_VERBS, type StarterVerbSpec} from '../starterMode';

export interface StarterVerb extends StarterVerbSpec {
  /** Whether the actor has it. */
  has: boolean;
  /** Whom or what, where one to be given needs telling: "Chases ⟨whom⟩". */
  choices?: readonly EnhanceChoice[];
}

export const starterVerbsFor = (
  source: MultiFileSource,
  target: EnhanceTarget,
): StarterVerb[] =>
  STARTER_VERBS.flatMap((spec): StarterVerb[] => {
    const one = enhancementById(spec.id);
    if (!one || one.subject !== target.kind) {
      return [];
    }
    if (hasEnhancement(source, target, one)) {
      return [{...spec, has: true}];
    }
    if (
      one.refuse?.(source, target) ||
      !(one.offered?.(source, target) ?? true)
    ) {
      return [];
    }
    const choices = one.asks?.options(source, target);
    // One that must be told whom, in a project with nobody to tell it.
    if (one.asks && !choices?.length) {
      return [];
    }
    return [{...spec, has: false, ...(choices ? {choices} : {})}];
  });

/** The project with `target` given the verb `id`, told `answer` if it asks. */
export const withStarterVerb = (
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
  answer?: string,
): MultiFileSource =>
  enhanceWith(source, target, {
    picked: [id],
    answers: answer === undefined ? {} : {[id]: answer},
  });

/** The project with the verb `id` taken from `target`. */
export const withoutStarterVerb = withoutEnhancement;
