// What a starter level's card says an actor or the game can do, and what it
// could be given: the mode's verbs, each read off the project
// (specs/STARTER_MODE_PLAN.md).
//
// A verb is an enhancement under a shorter sentence. One the enhancement
// itself refuses this actor, or does not offer in this project, is left out.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {purposeOf} from '../actors/actorPurpose';
import {
  enhancementById,
  enhanceWith,
  type EnhanceChoice,
  type EnhanceTarget,
} from '../actors/enhance/enhancements';
import {hasEnhancement, withoutEnhancement} from '../actors/enhance/unenhance';
import {fileIdAt, refAt} from '../runtime/projectFiles';
import {STARTER_VERBS, type StarterVerbSpec} from '../starterMode';

export interface StarterVerb extends StarterVerbSpec {
  /** Whether the actor has it. */
  has: boolean;
  /** Whom or what it may be told, for one that asks: "Chases ⟨whom⟩". */
  choices?: readonly EnhanceChoice[];
  /** Which of them a held one was told. */
  answer?: string;
}

/** The choices that are a game's actors: no Label, no Viewport. */
const ofTheGame = (
  source: MultiFileSource,
  choices: readonly EnhanceChoice[] | undefined,
): EnhanceChoice[] | undefined =>
  choices?.filter(choice => {
    const id = fileIdAt(source, `${choice.value}.actor`);
    return !id || purposeOf(source.files[id].contents) !== 'interface';
  });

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
      // Whom it was told, named by path as given or by id as saved.
      const choices = ofTheGame(source, one.asks?.options(source, target));
      const whom = choices?.find(
        choice =>
          one.applied(source, target, choice.value) ||
          one.applied(source, target, refAt(source, choice.value)),
      );
      return [
        {
          ...spec,
          sentence: whom && spec.told ? spec.told(whom.name) : spec.sentence,
          has: true,
          ...(whom && choices ? {choices, answer: whom.value} : {}),
        },
      ];
    }
    if (
      one.refuse?.(source, target) ||
      !(one.offered?.(source, target) ?? true)
    ) {
      return [];
    }
    const choices = ofTheGame(source, one.asks?.options(source, target));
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

/** The project with the held verb `id` told `answer` in place of whom it was. */
export const withStarterVerbTold = (
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
  answer: string,
): MultiFileSource =>
  withStarterVerb(withoutEnhancement(source, target, id), target, id, answer);

/** The project with the verb `id` taken from `target`. */
export const withoutStarterVerb = withoutEnhancement;
