// The shelf as a CHECKLIST: the Actor Creator's third step, and the enhance
// dialog that opens from an actor's own row or the wand on its block.
//
// It was rows pressed one at a time, with an `Add this` button under them —
// and that was two mistakes wearing one coat. The first is the one the drawing panel had: a press that is not the
// press you were going to make anyway is a press that gets forgotten, and this
// one had to be made once PER ability. The second is that a button reading
// "Add this" beside a list of twelve says nothing about the fact that you may
// have as many as you like.
//
// So the rows are checkboxes and nothing is applied until `Create` — or
// `Enhance`, which is the same press on the other frame. Checking one is the
// whole act, the list can be read as a list, and what an actor will be able to
// do is visible all at once rather than remembered.
//
// THE DIALOG USED TO BE ITS OWN LIST, choosing one row and closing, on the
// argument that "give this one more thing" is a different act from building
// one up. At four rows that was a distinction; at thirty it was the same
// question drawn twice, and the frame that drew it as buttons with the prose
// inline was the one reported as a wall. A learner who wants one thing ticks
// one box.
//
// WHAT IT ALREADY HAS IS CHECKED AND LOCKED. Two of step one's three doors
// hand this step an actor that can already do things — a copied Crawler
// patrols — and the honest way to show that is the same tick in the same
// column, not a row greyed out for reasons of its own. The reason is said
// beside it; the tick is not a claim that this step did it.
//
// A ROW THE ACTOR CANNOT TAKE IS NOT THERE. A Health Bar cannot be given a
// health bar, and an actor with no words cannot type them out; the first cut
// showed such a row locked, with the reason beside it, and that was a list
// carrying entries about some other actor. What this list answers is "what can
// THIS one do", and a thing it cannot do is not an answer. The reason a row
// gives (`Enhancement.refuse`) is still worth writing, for whoever reads the
// row's source and for the test that pins which rows step aside on which
// targets — it is not shown to a learner.
//
// THE GATES READ THE DRAFT, NOT THE PROJECT. The other end of a pair is not
// offered until its partner is in the project (`Enhancement.offered`), and
// the partner may be a tick higher up this same list. Asked of the project
// as it stands, "rides" stayed hidden until the dialog was closed and opened
// again, in both frames. So what is offered, what is refused and what a
// question's answers are is asked of the source with the ticks folded in
// (`enhanceWith`) — while "already has this" is asked of the project alone,
// or a tick would lock itself the moment it was made.
//
// AND A TICK THAT LOSES ITS GROUND IS TAKEN BACK. Untick "carries" and the
// "rides" ticked under it is about nothing; a tick kept off screen would be
// applied unseen at the press, which is the one thing this list must never
// do. So every change settles the picks: in the order they were made, each
// is kept only if its row is still on offer once the ones before it have
// been applied (`settle`).
//
// AND THE DESCRIPTION IS BEHIND A PRESS. Twelve rows of name, sentence and
// "also adds" is a wall, which was the complaint; twelve names is a list you
// can scan. The sentence is still there for the row you are wondering about.

import {Button as MuiButton, Tooltip, Typography} from '@mui/material';
import {useMemo, useState} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import {SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import type {MultiFileSource} from '@code-dot-org/core/api';

import {offersEnhancement, useAppBuilder} from '../../appBuilder';
import {unlockLesson} from '../../progression/LessonLink';
import {
  useMaybeProgression,
  type Progression,
} from '../../progression/progressionContext';
import type {PaletteTab} from '../actorPurpose';
import {usePurposeFilter} from '../PurposeFilter';

import styles from './enhancementChecklist.module.css';
import {
  enhancementsFor,
  enhanceWith,
  groupsFor,
  type Enhancement,
  type EnhanceTarget,
  type Picks,
} from './enhancements';
import {rulesAddedBy} from './needsRules';

export interface EnhancementChecklistProps {
  /** The actor as it stands, which is what "already has this" is asked of. */
  source: MultiFileSource;
  target: EnhanceTarget;
  /** The ids ticked so far, in the order they were ticked. */
  picked: readonly string[];
  onPick: (id: string, picked: boolean) => void;
  /** Answers to the questions some of them ask, by enhancement id. */
  answers: Readonly<Record<string, string>>;
  onAnswer: (id: string, value: string) => void;
  /**
   * What the actor is for: what fits that is listed, and the rest behind
   * "Show everything" (specs/PURPOSE_PLAN.md). Nothing lists everything.
   */
  purpose?: PaletteTab;
}

/**
 * How many rows a list can hold before it is read by its headings.
 *
 * A JUDGEMENT WITH A REASON RATHER THAN A ROUND NUMBER: twelve is about what
 * fits in the dialog without scrolling, and a list you can see all of is one
 * you scan rather than navigate.
 */
const TIDY = 12;

/** Nothing ticked yet, which is how both frames start. */
export const NO_PICKS: Picks = {picked: [], answers: {}};

/**
 * Why a gated lab will not let this row be ticked, or nothing.
 *
 * A row takes rules (`needsRules`), and the shelf says which a learner has
 * earned. An ungated lab, or no progression at all, holds everything and
 * this answers nothing for every row (specs/ENHANCE_GATE_PLAN.md).
 */
export const withheldBecause = (
  progression: Progression | undefined,
  draft: MultiFileSource,
  target: EnhanceTarget,
  enhancement: Enhancement,
): string | undefined => {
  if (!progression) {
    return undefined;
  }
  for (const id of rulesAddedBy(draft, target, enhancement)) {
    const unlock = {kind: 'rule', id} as const;
    if (!progression.holds(unlock)) {
      const lesson = unlockLesson(progression, unlock);
      return lesson ? `Unlocked by: ${lesson.title}` : 'Not unlocked yet';
    }
  }
  return undefined;
};

/** Whether a row is on the shelf for this target, as the project stands. */
const onOffer = (
  one: Enhancement,
  source: MultiFileSource,
  target: EnhanceTarget,
): boolean =>
  (one.offered?.(source, target) ?? true) && !one.refuse?.(source, target);

/**
 * The picks with any that have lost their ground taken back.
 *
 * Walked in the order they were ticked, which is the order they are applied
 * in: each is kept only if its row is still offered and not refused once the
 * ones before it have been applied. A pick whose row the shelf does not know
 * is kept, the way `enhanceWith` lets it through unapplied — it is not this
 * function's to judge.
 */
const settle = (
  picks: Picks,
  source: MultiFileSource,
  target: EnhanceTarget,
): Picks => {
  const offered = enhancementsFor(target);
  let draft = source;
  const picked: string[] = [];
  for (const id of picks.picked) {
    const one = offered.find(each => each.id === id);
    if (one && !onOffer(one, draft, target)) {
      continue;
    }
    picked.push(id);
    if (one) {
      draft = one.apply(draft, target, picks.answers[id]);
    }
  }
  return picked.length === picks.picked.length ? picks : {...picks, picked};
};

/**
 * The picks with one row ticked or unticked.
 *
 * TICKING ANSWERS THE QUESTION TOO, where there is one. The row's dropdown is
 * then a thing to CHANGE rather than a gate between the learner and the
 * ability, and the first option is the likeliest by the order the row offers
 * them. An answer already given is kept: unticking and re-ticking is not a
 * change of mind about who.
 */
export const withPick = (
  picks: Picks,
  id: string,
  on: boolean,
  source: MultiFileSource,
  target: EnhanceTarget,
): Picks => {
  if (!on) {
    return settle(
      {...picks, picked: picks.picked.filter(each => each !== id)},
      source,
      target,
    );
  }
  const picked = picks.picked.includes(id)
    ? picks.picked
    : [...picks.picked, id];
  const asks = enhancementsFor(target).find(one => one.id === id)?.asks;
  // Asked of the draft, since the choices may include something a tick above
  // this one made — the scoreboard row writes an actor of its own.
  const first = asks?.options(enhanceWith(source, target, picks), target)[0];
  const answers =
    first && picks.answers[id] === undefined
      ? {...picks.answers, [id]: first.value}
      : picks.answers;
  return {picked, answers};
};

/** The picks with one row's question answered. */
export const withAnswer = (picks: Picks, id: string, value: string): Picks => ({
  ...picks,
  answers: {...picks.answers, [id]: value},
});

/** Whether this actor already has it — ticked, and not by this step. */
export const alreadyHas = (
  enhancement: Enhancement,
  source: MultiFileSource,
  target: EnhanceTarget,
): boolean => enhancement.applied(source, target);

/**
 * Whether everything ticked has what it needs to be applied.
 *
 * One of these asks a question, and a ticked row with no answer would be an
 * ability quietly dropped at `Create` — which is the thing this whole step was
 * rebuilt to stop.
 */
export const allAnswered = (
  {picked, answers}: Picks,
  offered: readonly Enhancement[],
): boolean =>
  picked.every(id => {
    const one = offered.find(each => each.id === id);
    return !one?.asks || answers[id] !== undefined;
  });

export const EnhancementChecklist = ({
  source,
  target,
  picked,
  onPick,
  answers,
  onAnswer,
  purpose,
}: EnhancementChecklistProps) => {
  const {shows, toggle} = usePurposeFilter(purpose);
  /** Which rows have been opened to read about. Shut is the resting state. */
  const [open, setOpen] = useState<readonly string[]>([]);
  /**
   * The project with the ticks folded in, which is what the gates read.
   *
   * Recomputed only when a tick or an answer changes: every row's `offered`
   * and `refuse` is asked of it on each render, and the fold parses every
   * file it touches.
   */
  const draft = useMemo(
    () => enhanceWith(source, target, {picked, answers}),
    [source, target, picked, answers],
  );
  // What a gated lab has not got to. Memoized over the draft, since working
  // it out means applying each row (`needsRules`).
  const progression = useMaybeProgression();
  // In App Builder, only the rows an app is offered (`appBuilder`).
  const app = useAppBuilder();
  const withheld = useMemo(() => {
    const reasons = new Map<string, string | undefined>();
    return (enhancement: Enhancement): string | undefined => {
      if (!reasons.has(enhancement.id)) {
        reasons.set(
          enhancement.id,
          withheldBecause(progression, draft, target, enhancement),
        );
      }
      return reasons.get(enhancement.id);
    };
  }, [progression, draft, target]);

  /**
   * The shelf with the rows this actor cannot take left out — not offered
   * once the ticks are in, or refused — and any heading that is empty once
   * they are gone. A ticked row stays whatever the draft says, or it could
   * not be unticked. Everything below reads this, so the count on a heading
   * and the fold's arithmetic see the same rows a learner does.
   */
  const groups = groupsFor(target)
    .map(group => ({
      ...group,
      members: group.members.filter(
        one =>
          picked.includes(one.id) ||
          (offersEnhancement(one.id, app) &&
            onOffer(one, draft, target) &&
            shows(one.for ?? 'game')),
      ),
    }))
    .filter(group => group.members.length > 0);
  /**
   * Which GROUPS are folded away.
   *
   * SHUT ONLY WHEN THERE IS ENOUGH TO NEED IT, which is the whole reason the
   * fold exists. What a fold buys is room, and room is not short at ten rows —
   * four headings over ten rows reads as a list. At thirty it is five walls,
   * and then the headings are what the list is read BY: a learner looking for
   * something opens the group it would be in.
   *
   * So the resting state is measured rather than chosen. A group that holds
   * something this actor ALREADY has stays open whatever the count: that is
   * the one thing on this step which is a fact rather than an offer, and
   * hiding it behind a press would be hiding the answer to the question the
   * step asks.
   */
  const rows = groups.reduce((count, group) => count + group.members.length, 0);
  const restsShut = (from: typeof groups) =>
    rows <= TIDY
      ? []
      : from
          .filter(
            group =>
              !group.members.some(one => alreadyHas(one, source, target)),
          )
          .map(group => group.name);
  const [shut, setShut] = useState<readonly string[]>(() => restsShut(groups));
  // A group that arrives later, as "Show everything" brings them, is folded
  // by the same rule when it does; one already shown keeps what it has.
  const [seen, setSeen] = useState<readonly string[]>(() =>
    groups.map(group => group.name),
  );
  const arrived = groups.filter(group => !seen.includes(group.name));
  if (arrived.length > 0) {
    setSeen([...seen, ...arrived.map(group => group.name)]);
    setShut([...shut, ...restsShut(arrived)]);
  }

  if (groups.length === 0) {
    // The wording every empty list in this lab uses.
    return (
      <>
        {toggle}
        <Typography variant="body4">(nothing to add to this yet)</Typography>
      </>
    );
  }

  return (
    <div className={styles.groups}>
      {toggle}
      {groups.map(group => {
        const folded = shut.includes(group.name);
        return (
          <section key={group.name}>
            {/* A HEADING RATHER THAN A FOLD, at ten rows. What a fold buys is
              room, and room is not what is short here — what was short was a
              way to tell one run of rows from the next. Thirty will want the
              fold as well (specs/ACTOR_CREATION_WIZARD.md). */}
            <Typography
              component="h3"
              variant="body4"
              className={styles.heading}
            >
              {/* The disclosure pattern: the button is INSIDE the heading, which
                keeps the heading a heading for anything navigating by them and
                still gives the press a name and a state. */}
              <MuiButton
                variant="text"
                color="secondary"
                className={styles.fold}
                aria-expanded={!folded}
                aria-controls={`${group.name}-rows`}
                onClick={() =>
                  setShut(was =>
                    folded
                      ? was.filter(name => name !== group.name)
                      : [...was, group.name],
                  )
                }
              >
                <FontAwesomeV6Icon
                  iconName={folded ? 'chevron-right' : 'chevron-down'}
                  iconStyle="solid"
                  className={styles.foldMark}
                />
                <Typography component="span" variant="body4" color="inherit">
                  {group.name}
                </Typography>
                {/* How many are under it, which is what makes a shut group worth
                  looking at rather than a word with nothing behind it. */}
                <Typography
                  component="span"
                  variant="body4"
                  color="inherit"
                  className={styles.count}
                >
                  {group.members.length}
                </Typography>
              </MuiButton>
            </Typography>
            <ul
              id={`${group.name}-rows`}
              className={styles.list}
              hidden={folded}
            >
              {group.members.map(enhancement => {
                const already = alreadyHas(enhancement, source, target);
                const ticked = already || picked.includes(enhancement.id);
                const locked = withheld(enhancement);
                const showing = open.includes(enhancement.id);
                const panel = `${enhancement.id}-about`;
                return (
                  <li key={enhancement.id} className={styles.row}>
                    <div className={styles.line}>
                      <Checkbox
                        name={enhancement.id}
                        label={enhancement.name}
                        checked={ticked}
                        disabled={already || locked !== undefined}
                        size="s"
                        className={styles.tick}
                        onChange={event =>
                          onPick(enhancement.id, event.target.checked)
                        }
                      />
                      {already && (
                        <Typography variant="body4" className={styles.note}>
                          already
                        </Typography>
                      )}
                      {/* A row a gated lab has not got to. Named rather than
                          linked: this list is inside a modal it cannot close,
                          and two modals at once is what the accessibility
                          checklist says to avoid (specs/ENHANCE_GATE_PLAN.md).
                          A lock with the lesson as its tooltip; the row's own
                          panel says it too, for a keyboard. */}
                      {locked && (
                        <Tooltip title={locked}>
                          <span
                            role="img"
                            aria-label={locked}
                            className={styles.lock}
                          >
                            <FontAwesomeV6Icon
                              iconName="lock"
                              iconStyle="solid"
                            />
                          </span>
                        </Tooltip>
                      )}
                      <MuiButton
                        size="small"
                        color="secondary"
                        className={styles.chevron}
                        aria-expanded={showing}
                        aria-controls={panel}
                        aria-label={`What ${enhancement.name} does`}
                        onClick={() =>
                          setOpen(was =>
                            showing
                              ? was.filter(id => id !== enhancement.id)
                              : [...was, enhancement.id],
                          )
                        }
                      >
                        <FontAwesomeV6Icon
                          iconName={showing ? 'chevron-up' : 'chevron-down'}
                          iconStyle="solid"
                        />
                      </MuiButton>
                    </div>

                    {showing && (
                      <div id={panel} className={styles.about}>
                        <Typography variant="body4">
                          {enhancement.description}
                        </Typography>
                        {locked && (
                          <Typography variant="body4" className={styles.note}>
                            {locked}
                          </Typography>
                        )}
                        {/* What lands in the project. The same promise the import
                    dialogs make, and it matters more here: this one writes
                    into files the learner already has. */}
                        <Typography variant="body4" className={styles.note}>
                          Also adds: {enhancement.brings.join(', ')}
                        </Typography>
                      </div>
                    )}

                    {ticked && !already && enhancement.asks && (
                      <div className={styles.answers}>
                        {enhancement.asks.options(draft, target).length ===
                        0 ? (
                          <Typography variant="body4">
                            (no actors yet)
                          </Typography>
                        ) : (
                          // A DROPDOWN RATHER THAN A ROW OF BUTTONS, because
                          // what it lists is the project's actors and a
                          // project may hold thirty. The answer is defaulted
                          // the moment the row is ticked, so this is a thing
                          // to CHANGE rather than a question standing between
                          // the learner and the ability.
                          <SimpleDropdown
                            name={`${enhancement.id}-answer`}
                            size="s"
                            labelText={enhancement.asks.label}
                            selectedValue={answers[enhancement.id] ?? ''}
                            onChange={event =>
                              onAnswer(enhancement.id, event.target.value)
                            }
                            items={enhancement.asks
                              .options(draft, target)
                              .map(choice => ({
                                value: choice.value,
                                text: choice.name,
                              }))}
                          />
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

export default EnhancementChecklist;
