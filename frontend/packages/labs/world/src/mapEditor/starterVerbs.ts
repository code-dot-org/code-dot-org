// What a starter level's card says an actor or the game can do, and what it
// could be given: the mode's verbs, each read off the project
// (specs/STARTER_MODE_PLAN.md).
//
// A verb is an enhancement under a shorter sentence. One the enhancement
// itself refuses this actor, or does not offer in this project, is left out.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {purposeOf} from '../actors/actorPurpose';
import {actorAt, editActor} from '../actors/enhance/actorPatch';
import {
  enhancementById,
  enhanceWith,
  type EnhanceChoice,
  type EnhanceTarget,
} from '../actors/enhance/enhancements';
import {valueOf, withValue} from '../actors/enhance/patch';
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
  /** What each setting of a held one is set to, by setter. */
  set?: Readonly<Record<string, number>>;
}

/** What each of a verb's settings is: the choice nearest what the actor sets. */
const settingsOf = (
  source: MultiFileSource,
  target: EnhanceTarget,
  spec: StarterVerbSpec,
): Record<string, number> | undefined => {
  if (!spec.settings?.length || target.kind !== 'actor') {
    return undefined;
  }
  const data = actorAt(source, target);
  return Object.fromEntries(
    spec.settings.map(setting => {
      const held = valueOf(data, setting.setter);
      const value =
        held?.type === 'number' ? Number(held.value) : setting.unset;
      const nearest = setting.choices.reduce((best, choice) =>
        Math.abs(choice.value - value) < Math.abs(best.value - value)
          ? choice
          : best,
      );
      return [setting.setter, nearest.value];
    }),
  );
};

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
      const set = settingsOf(source, target, spec);
      return [
        {
          ...spec,
          sentence: whom && spec.told ? spec.told(whom.name) : spec.sentence,
          has: true,
          ...(whom && choices ? {choices, answer: whom.value} : {}),
          ...(set ? {set} : {}),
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

/** The project with a held verb's setting set: a value of the actor. */
export const withStarterVerbSet = (
  source: MultiFileSource,
  target: EnhanceTarget,
  setter: string,
  value: number,
): MultiFileSource =>
  editActor(source, target, data =>
    withValue(data, {setter, type: 'number', value}),
  );

/** The project with the verb `id` taken from `target`, and what it was set to. */
export const withoutStarterVerb = (
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
): MultiFileSource => {
  const taken = withoutEnhancement(source, target, id);
  const setters = new Set(
    STARTER_VERBS.find(spec => spec.id === id)?.settings?.map(
      setting => setting.setter,
    ),
  );
  return setters.size && target.kind === 'actor'
    ? editActor(taken, target, data =>
        data.values?.some(value => setters.has(value.setter))
          ? {
              ...data,
              values: data.values.filter(value => !setters.has(value.setter)),
            }
          : data,
      )
    : taken;
};
