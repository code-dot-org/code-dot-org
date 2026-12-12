// What a starter level's card says an actor or the game can do, and what it
// could be given: the mode's verbs, each read off the project
// (specs/STARTER_MODE_PLAN.md).
//
// A verb is an enhancement under a shorter sentence. One the enhancement
// itself refuses this actor, or does not offer in this project, is left out.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {purposeOf} from '../actors/actorPurpose';
import {actorAt, editActor} from '../actors/enhance/actorPatch';
import {cameraAt, editCamera} from '../actors/enhance/cameraAbilities';
import {
  enhancementById,
  enhanceWith,
  type EnhanceChoice,
  type EnhanceTarget,
} from '../actors/enhance/enhancements';
import {valueOf, withValue} from '../actors/enhance/patch';
import {editScreen, screenAt} from '../actors/enhance/screenPatch';
import {hasEnhancement, withoutEnhancement} from '../actors/enhance/unenhance';
import type {RuleData} from '../rules/ruleData';
import {ruleDataOf} from '../rules/ruleEdits';
import {fileIdAt, refAt} from '../runtime/projectFiles';
import {
  STARTER_VERBS,
  type StarterVerbSetting,
  type StarterVerbSettingSpec,
  type StarterVerbSpec,
} from '../starterMode';

export interface StarterVerb extends StarterVerbSpec {
  /** Whether the actor has it. */
  has: boolean;
  /** Whom or what it may be told, for one that asks: "Chases ⟨whom⟩". */
  choices?: readonly EnhanceChoice[];
  /** Which of them a held one was told. */
  answer?: string;
  /** Its settings, as the project's rules word them. */
  settings?: readonly StarterVerbSetting[];
  /** What each setting of a held one is set to, by setter. */
  set?: Readonly<Record<string, number>>;
  /** Who still needs a held one, which keeps it: "Hero needs it". */
  required?: string;
}

/** A name as an export spells it: "chase speed" is `ChaseSpeed`. */
const pascal = (name: string) =>
  name
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(word => word[0].toUpperCase() + word.slice(1))
    .join('');

/** The setter block a setting writes, from its rule's and property's names. */
export const settingSetter = (setting: StarterVerbSettingSpec): string =>
  `world_set_${pascal(setting.rule)}_${pascal(setting.property)}Property`;

/** The project's copy of a rule, by its name. */
const ruleNamed = (
  source: MultiFileSource,
  name: string,
): RuleData | undefined =>
  Object.values(source.files)
    .filter(file => file.name.endsWith('.rule'))
    .map(file => ruleDataOf(file.contents ?? ''))
    .find(data => data?.name === name);

/**
 * A setting as the card offers it: its words and its default, from the
 * project's rule. Nothing when the project has not got the rule, or the rule
 * gives the property no words.
 */
export function resolveSetting(
  source: MultiFileSource,
  setting: StarterVerbSettingSpec,
): StarterVerbSetting | undefined {
  const rule = ruleNamed(source, setting.rule);
  const property = [
    ...(rule?.properties ?? []),
    ...(rule?.traits ?? []).flatMap(trait => trait.properties ?? []),
  ].find(one => one.name === setting.property);
  const choices = Object.entries(property?.words ?? {})
    .filter((pair): pair is [string, number] => typeof pair[1] === 'number')
    .map(([name, value]) => ({name, value}));
  const unset = Number(property?.value);
  if (property && setting.count) {
    return {
      label: setting.label,
      setter: settingSetter(setting),
      choices: [],
      unset: Number.isFinite(unset) ? unset : setting.count.min,
      count: setting.count,
    };
  }
  if (!property || !choices.length) {
    return undefined;
  }
  return {
    label: setting.label,
    setter: settingSetter(setting),
    choices,
    unset: Number.isFinite(unset) ? unset : choices[0].value,
  };
}

/** A verb's settings the project's rules can word. */
const settingsFor = (
  source: MultiFileSource,
  spec: StarterVerbSpec,
): StarterVerbSetting[] =>
  (spec.settingsFrom ?? []).flatMap(setting => {
    const resolved = resolveSetting(source, setting);
    return resolved ? [resolved] : [];
  });

/** What each of a verb's settings is: the choice nearest what the actor sets. */
const settingsOf = (
  source: MultiFileSource,
  target: EnhanceTarget,
  settings: readonly StarterVerbSetting[],
): Record<string, number> | undefined => {
  if (!settings.length) {
    return undefined;
  }
  // An actor's in its own values; the game's in its Main Screen's rules;
  // the camera's in its own values on the game Viewport.
  const data = target.kind === 'actor' ? actorAt(source, target) : undefined;
  const screen = target.kind === 'game' ? screenAt(source, target) : undefined;
  const camera =
    target.kind === 'camera' ? cameraAt(source, target) : undefined;
  return Object.fromEntries(
    settings.map(setting => {
      const held =
        target.kind === 'actor'
          ? valueOf(data, setting.setter)
          : (camera?.values ?? screen?.rules)?.find(
              one => one.setter === setting.setter,
            );
      const number = held?.type === 'number' ? Number(held.value) : NaN;
      const value = Number.isFinite(number) ? number : setting.unset;
      if (setting.count) {
        return [setting.setter, Math.max(setting.count.min, Math.round(value))];
      }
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
      const settings = settingsFor(source, spec);
      const required = one.requiredBy?.(source, target);
      const set = settingsOf(source, target, settings);
      return [
        {
          ...spec,
          sentence: whom && spec.told ? spec.told(whom.name) : spec.sentence,
          has: true,
          ...(whom && choices ? {choices, answer: whom.value} : {}),
          ...(set ? {settings, set} : {}),
          ...(required ? {required} : {}),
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
  alsoSetters(setter).reduce(
    (now, also) => setOne(now, target, also, value),
    setOne(source, target, setter, value),
  );

/** The setters set with this one (`StarterVerbSettingSpec.alsoSets`). */
const alsoSetters = (setter: string): string[] =>
  STARTER_VERBS.flatMap(spec => spec.settingsFrom ?? [])
    .filter(setting => settingSetter(setting) === setter)
    .flatMap(setting =>
      (setting.alsoSets ?? []).map(property =>
        settingSetter({...setting, property}),
      ),
    );

/** One value of `target`'s, where its kind of thing keeps them. */
const setOne = (
  source: MultiFileSource,
  target: EnhanceTarget,
  setter: string,
  value: number,
): MultiFileSource =>
  target.kind === 'camera'
    ? editCamera(source, target, camera => ({
        ...camera,
        values: [
          ...camera.values.filter(one => one.setter !== setter),
          {setter, type: 'number', value: String(value)},
        ],
      }))
    : target.kind === 'game'
      ? editScreen(source, target, screen => ({
          ...screen,
          rules: [
            ...(screen.rules ?? []).filter(one => one.setter !== setter),
            {setter, type: 'number', value: String(value)},
          ],
        }))
      : editActor(source, target, data =>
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
    STARTER_VERBS.find(spec => spec.id === id)?.settingsFrom?.flatMap(
      setting => [
        settingSetter(setting),
        ...alsoSetters(settingSetter(setting)),
      ],
    ),
  );
  // A camera's ability takes its values with it (`cameraAbilities`).
  if (!setters.size || taken === source || target.kind === 'camera') {
    return taken;
  }
  return target.kind === 'game'
    ? editScreen(taken, target, screen =>
        screen.rules?.some(one => setters.has(one.setter))
          ? {
              ...screen,
              rules: screen.rules.filter(one => !setters.has(one.setter)),
            }
          : screen,
      )
    : editActor(taken, target, data =>
        data.values?.some(value => setters.has(value.setter))
          ? {
              ...data,
              values: data.values.filter(value => !setters.has(value.setter)),
            }
          : data,
      );
};
