// The abilities step's rows, for either lab, and the edits made to them.
//
// The simple lab offers its own sentences (`STARTER_VERBS`) and the full lab
// the enhancement shelf; both are read into one row shape, so the two-sided
// step draws them alike. An edit is held as ids and answers, never applied,
// until the actor is made: `foldAbilities` is the one place both meet a
// project, which is what lets Cancel leave every other actor untouched.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {
  ABILITY_GROUP_NAMES,
  ABILITY_TAGS,
  suitsKind,
  type GameKind,
} from '../../gameKind';
import {
  starterVerbsFor,
  withoutStarterVerb,
} from '../../sceneEditor/starterVerbs';
import type {OfferedTo} from '../actorPurpose';
import {
  enhanceWith,
  groupsFor,
  type Enhancement,
  type EnhanceChoice,
  type EnhanceTarget,
  type Picks,
} from '../enhance/enhancements';
import {hasEnhancement, withoutEnhancement} from '../enhance/unenhance';

/** One ability, as either side of the step shows it. */
export interface AbilityRow {
  id: string;
  /** "Chases the Hero", or the shelf's name. */
  name: string;
  about: string;
  /** The heading it is listed under. */
  group: string;
  /** Whether the actor has it, edits included. */
  has: boolean;
  /** What it asks, for one told whom: "Chases whom?". */
  question?: string;
  choices?: readonly EnhanceChoice[];
  /** Whom a held one was told. */
  answer?: string;
  /** Why a held one cannot be taken off: "Hero needs it". */
  required?: string;
  /** Why one cannot be added yet, in a gated lab. */
  withheld?: string;
  /** Whether it suits the kind of game; one that does not waits under More. */
  fits: boolean;
}

/** What the learner has changed: what came with the actor and was taken off, and what was added. */
export interface AbilityEdits {
  removed: readonly string[];
  picks: Picks;
}

export const NO_EDITS: AbilityEdits = {
  removed: [],
  picks: {picked: [], answers: {}},
};

/** The project with the edits made to `target`. */
export const foldAbilities = (
  source: MultiFileSource,
  target: EnhanceTarget,
  {removed, picks}: AbilityEdits,
  simple: boolean,
): MultiFileSource =>
  enhanceWith(
    removed.reduce(
      (now, id) =>
        simple
          ? withoutStarterVerb(now, target, id)
          : withoutEnhancement(now, target, id),
      source,
    ),
    target,
    picks,
  );

/** The edits with `row` added, told `answer` where it asks. */
export const withAdded = (
  edits: AbilityEdits,
  row: AbilityRow,
  answer = row.choices?.[0]?.value,
): AbilityEdits => {
  const {picked, answers} = edits.picks;
  return {
    removed: edits.removed,
    picks: {
      picked: picked.includes(row.id) ? picked : [...picked, row.id],
      answers: answer === undefined ? answers : {...answers, [row.id]: answer},
    },
  };
};

/** The edits with `row` taken off, whether it was added or came with the actor. */
export const withTaken = (
  edits: AbilityEdits,
  row: AbilityRow,
): AbilityEdits => {
  if (edits.picks.picked.includes(row.id)) {
    const answers = {...edits.picks.answers};
    delete answers[row.id];
    return {
      removed: edits.removed,
      picks: {
        picked: edits.picks.picked.filter(id => id !== row.id),
        answers,
      },
    };
  }
  return edits.removed.includes(row.id)
    ? edits
    : {...edits, removed: [...edits.removed, row.id]};
};

/** The edits with a held `row` told `answer` in place of whom it was told. */
export const withTold = (
  edits: AbilityEdits,
  row: AbilityRow,
  answer: string,
): AbilityEdits =>
  withAdded(
    edits.picks.picked.includes(row.id) ? edits : withTaken(edits, row),
    row,
    answer,
  );

/** The simple lab's rows: its sentences, by the groups its Add list uses. */
export const starterRows = (
  source: MultiFileSource,
  target: EnhanceTarget,
  kind: GameKind | undefined,
): AbilityRow[] =>
  starterVerbsFor(source, target).map(verb => ({
    id: verb.id,
    name: verb.sentence,
    about: verb.about,
    group: ABILITY_GROUP_NAMES[ABILITY_TAGS[verb.id]?.group ?? 'things'],
    has: verb.has,
    ...(verb.choices
      ? {question: verb.question ?? 'Whom?', choices: verb.choices}
      : {}),
    ...(verb.answer !== undefined ? {answer: verb.answer} : {}),
    ...(verb.required ? {required: verb.required} : {}),
    fits: kind ? suitsKind(verb.id, kind) : true,
  }));

/** The full lab's rows: the enhancement shelf, by its own groups. */
export const enhancementRows = (
  source: MultiFileSource,
  target: EnhanceTarget,
  {
    shows = () => true,
    withheld = () => undefined,
  }: {
    shows?: (of: OfferedTo) => boolean;
    withheld?: (one: Enhancement) => string | undefined;
  } = {},
): AbilityRow[] =>
  groupsFor(target).flatMap(group =>
    group.members.flatMap((one): AbilityRow[] => {
      const has = hasEnhancement(source, target, one);
      if (
        !has &&
        (!shows(one.for ?? 'game') ||
          one.refuse?.(source, target) ||
          !(one.offered?.(source, target) ?? true))
      ) {
        return [];
      }
      const choices = one.asks?.options(source, target);
      if (!has && one.asks && !choices?.length) {
        return [];
      }
      const answer = has
        ? choices?.find(choice => one.applied(source, target, choice.value))
            ?.value
        : undefined;
      const required = has ? one.requiredBy?.(source, target) : undefined;
      const held = has ? undefined : withheld(one);
      return [
        {
          id: one.id,
          name: one.name,
          about: one.description,
          group: group.name,
          has,
          ...(one.asks && choices ? {question: one.asks.label, choices} : {}),
          ...(answer !== undefined ? {answer} : {}),
          ...(required ? {required} : {}),
          ...(held ? {withheld: held} : {}),
          fits: true,
        },
      ];
    }),
  );
