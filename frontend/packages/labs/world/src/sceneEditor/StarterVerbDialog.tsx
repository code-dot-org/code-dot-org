// What a starter level's actor could be given, to choose one from: each
// with a moving picture of it and a line about it
// (specs/STARTER_MODE_PLAN.md).
//
// The picture is a rule's demo strip (specs/RULE_DEMOS.md): its first frame
// until the tile is looked at or chosen, then all of them.

import {Typography} from '@mui/material';
import {useState, type CSSProperties} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {
  ABILITY_GROUP_NAMES,
  ABILITY_GROUPS,
  ABILITY_TAGS,
  suitsKind,
  type AbilityGroup,
  type GameKind,
} from '../gameKind';
import {DEMO_SIZE, demoFrames, demoUrl} from '../rules/demos';

import styles from './sceneEditor.module.css';
import type {StarterVerb} from './starterVerbs';

export interface StarterVerbDialogProps {
  /** What the pop-up asks: "What can Hero do?". */
  title: string;
  /** What it has not got and may be given. */
  verbs: readonly StarterVerb[];
  /** The kind of game, which sorts them. Absent lists them all alike. */
  kind?: GameKind;
  onGive: (id: string, answer?: string) => void;
  onCancel: () => void;
}

interface Section {
  group: AbilityGroup;
  verbs: readonly StarterVerb[];
}

const sectionsOf = (verbs: readonly StarterVerb[]): Section[] =>
  ABILITY_GROUPS.map(group => ({
    group,
    verbs: verbs.filter(
      verb => (ABILITY_TAGS[verb.id]?.group ?? 'things') === group,
    ),
  })).filter(section => section.verbs.length > 0);

export const StarterVerbDialog = ({
  title,
  verbs,
  kind,
  onGive,
  onCancel,
}: StarterVerbDialogProps) => {
  const fits = kind ? verbs.filter(verb => suitsKind(verb.id, kind)) : verbs;
  const rest = kind ? verbs.filter(verb => !suitsKind(verb.id, kind)) : [];
  // With nothing that suits, the rest is all there is to show.
  const [more, setMore] = useState(fits.length === 0);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const chosen = verbs.find(verb => verb.id === chosenId);
  const answerOf = (verb: StarterVerb) =>
    answers[verb.id] ?? verb.choices?.[0]?.value;
  const tile = (verb: StarterVerb) => {
    const picked = verb.id === chosenId;
    const demo = demoUrl(verb.demo);
    return (
      <li key={verb.id}>
        <button
          type="button"
          className={
            picked
              ? `${styles.verbTile} ${styles.verbTilePicked}`
              : styles.verbTile
          }
          aria-pressed={picked}
          onClick={() => setChosenId(verb.id)}
          // Twice is yes, for one that asks nothing more.
          onDoubleClick={() => {
            if (!verb.choices) {
              onGive(verb.id);
            }
          }}
        >
          {demo && (
            <span
              className={
                picked
                  ? `${styles.verbDemo} ${styles.verbDemoPlaying}`
                  : styles.verbDemo
              }
              style={
                {
                  '--demo': `url(${demo})`,
                  '--frames': demoFrames(verb.demo),
                  '--demo-ratio': `${DEMO_SIZE.width} / ${DEMO_SIZE.height}`,
                } as CSSProperties
              }
              // Beside a tile that says what it is in words.
              aria-hidden="true"
            />
          )}
          <Typography variant="subtitle2" component="span">
            {verb.sentence}
          </Typography>
          <Typography variant="body4" component="span">
            {verb.about}
          </Typography>
        </button>
      </li>
    );
  };
  const shelf = (list: readonly StarterVerb[]) => {
    const sections = sectionsOf(list);
    return sections.map(section => (
      <section key={section.group} className={styles.verbSection}>
        {sections.length > 1 && (
          <Typography variant="overline1" component="h3">
            {ABILITY_GROUP_NAMES[section.group]}
          </Typography>
        )}
        <ul
          className={styles.verbTiles}
          aria-label={
            sections.length > 1
              ? ABILITY_GROUP_NAMES[section.group]
              : 'Things it can do'
          }
        >
          {section.verbs.map(tile)}
        </ul>
      </section>
    ));
  };
  return (
    <Dialog
      // A picker, not an alert (`rules/ImportRuleDialog`).
      role="dialog"
      title={title}
      description="Pick one to add."
      onClose={onCancel}
      closeLabel="Close"
      primaryButtonProps={{
        children: 'Add',
        disabled: !chosen,
        onClick: () => chosen && onGive(chosen.id, answerOf(chosen)),
      }}
      secondaryButtonProps={{children: 'Cancel', onClick: onCancel}}
      customContent={
        <div className={styles.verbShelf}>
          {shelf(fits)}
          {rest.length > 0 && (
            <>
              <button
                type="button"
                className={styles.verbMore}
                aria-expanded={more}
                onClick={() => setMore(open => !open)}
              >
                <FontAwesomeV6Icon
                  iconName={more ? 'chevron-down' : 'chevron-right'}
                  iconStyle="solid"
                />
                More abilities
              </button>
              {more && shelf(rest)}
            </>
          )}
          {chosen?.choices && (
            <div className={styles.verbAsks}>
              <SimpleDropdown
                name={`starter-verb-${chosen.id}-whom`}
                labelText={chosen.question ?? 'Whom?'}
                size="s"
                selectedValue={answerOf(chosen)}
                items={chosen.choices.map(choice => ({
                  value: choice.value,
                  text: choice.name,
                }))}
                onChange={event =>
                  setAnswers(held => ({
                    ...held,
                    [chosen.id]: event.target.value,
                  }))
                }
              />
            </div>
          )}
        </div>
      }
    />
  );
};
