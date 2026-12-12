// A trait's reaction on a page of its own (specs/RULE_EDITOR_PLAN.md,
// "Reactions"): the event it answers, chosen above, and its hat on the
// workspace with what it does hung below.

import {Typography} from '@mui/material';
import {useEffect, useRef, type ChangeEvent} from 'react';

import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';

import {PageDelete} from '../../actors/editor/PageDelete';
import {BlocklyFileEditor} from '../../blockly/BlocklyFileEditor';
import type {EventChoice} from '../../blockly/eventChoices';
import {TrailActions} from '../../layout/TrailContext';
import type {RuleData} from '../ruleData';
import {
  reactionDocument,
  reactionId,
  reactionOf,
  setReactionHat,
  withReactionDocument,
  type ReactionAt,
} from '../ruleReactions';

import styles from './ruleEditor.module.css';

export interface ReactionPageProps {
  data: RuleData;
  place: ReactionAt;
  /** The events a reaction may answer, worded as their hats read. */
  choices: readonly EventChoice[];
  fileId: string;
  isReadOnly: boolean;
  /** Change the rule's data as the file now holds it. */
  onUpdate: (change: (data: RuleData) => RuleData) => void;
  onDelete?: () => void;
}

/** What a reaction's hat reads as, or its type when no choice names it. */
export const reactionLabel = (
  choices: readonly EventChoice[],
  type: string | undefined,
): string =>
  choices.find(choice => choice.type === type)?.label ?? type ?? 'an event';

export const ReactionPage = ({
  data,
  place,
  choices,
  fileId,
  isReadOnly,
  onUpdate,
  onDelete,
}: ReactionPageProps) => {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const hat = reactionOf(data, place);
  if (!hat) {
    return null;
  }
  const type = hat.type ?? '';
  const offered = choices.some(choice => choice.type === type)
    ? choices
    : [{type, label: type, drawer: ''}, ...choices];
  const id = `${fileId}-reaction`;

  return (
    <div className={styles.stepPage}>
      <div
        className={styles.stepBar}
        role="group"
        aria-labelledby={`${id}-heading`}
      >
        <Typography
          ref={heading}
          id={`${id}-heading`}
          tabIndex={-1}
          variant="h5"
          component="h2"
          className={styles.heading}
        >
          {place.trait}: {reactionLabel(choices, type)}
        </Typography>
        <SimpleDropdown
          name={`${id}-event`}
          labelText="Answers"
          size="s"
          disabled={isReadOnly}
          selectedValue={type}
          items={offered.map(choice => ({
            value: choice.type,
            text: choice.label,
          }))}
          onChange={(event: ChangeEvent<HTMLSelectElement>) =>
            onUpdate(now => setReactionHat(now, place, event.target.value))
          }
        />
        <Typography variant="body3" component="p" className={styles.note}>
          {`Runs for each actor with ${place.trait}, as that actor’s own handler would.`}
        </Typography>
        {onDelete && !isReadOnly && (
          <TrailActions fallback={button => button}>
            <PageDelete what="reaction" onDelete={onDelete} />
          </TrailActions>
        )}
      </div>
      <div className={styles.codeBlocks}>
        <BlocklyFileEditor
          key={`${reactionId(place)}:${type}`}
          fileId={fileId}
          language="rule"
          isReadOnly={isReadOnly}
          initialContents={reactionDocument(data, place)}
          memberHead={{hats: offered.map(choice => choice.type)}}
          onChange={saved =>
            onUpdate(now => withReactionDocument(now, place, saved))
          }
        />
      </div>
    </div>
  );
};
