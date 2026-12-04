import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import Tags from '@code-dot-org/component-library/tags';
import {IconButton, Typography} from '@mui/material';
import React, {useEffect, useRef} from 'react';

import {pluralize} from '../../utils';
import BuilderMenu, {BuilderMenuEntry} from '../BuilderMenu';
import {QUESTION_TYPE_LABELS_ICONS} from '../constants';
import DisabledReason, {ariaDisabledProps} from '../DisabledReason';
import {BankQuestion} from '../types';

import styles from './question-bank-card.module.scss';

const MAX_STANDARD_TAGS = 2;
const IN_QUIZ_REASON = 'Already in this quiz';

interface QuestionBankCardProps {
  question: BankQuestion;
  isInQuiz: boolean;
  pageCount: number;
  // Stops the add menu from opening and gives the reason in a tooltip.
  addDisabledReason?: string;
  onAddToPage: (page: number) => void;
}

const QuestionBankCard: React.FunctionComponent<QuestionBankCardProps> = ({
  question,
  isInQuiz,
  pageCount,
  addDisabledReason,
  onAddToPage,
}) => {
  const {label: typeLabel, iconName: typeIcon} =
    QUESTION_TYPE_LABELS_ICONS[question.type];
  const shownStandards = question.standards.slice(0, MAX_STANDARD_TAGS);
  const hiddenStandards = question.standards.slice(MAX_STANDARD_TAGS);

  // Adding unmounts the focused menu; move focus to the checkmark that replaces it.
  const wasAdded = useRef(false);
  const inQuizButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isInQuiz && wasAdded.current) {
      wasAdded.current = false;
      inQuizButton.current?.focus();
    }
  }, [isInQuiz]);
  const addToPage = (page: number) => {
    // A menu opened before adding was turned off stays open; ignore its pick.
    if (addDisabledReason) {
      return;
    }
    wasAdded.current = true;
    onAddToPage(page);
  };

  const pageEntries: BuilderMenuEntry[] = Array.from(
    {length: pageCount},
    (_, index) => ({
      label: `Page ${index + 1}`,
      ariaLabel: `Add to page ${index + 1}`,
      onClick: () => addToPage(index + 1),
    })
  );
  const menuEntries: BuilderMenuEntry[] = [
    ...pageEntries,
    ...(pageEntries.length > 0 ? ['separator' as const] : []),
    {
      label: 'New page',
      ariaLabel: 'Add to a new page',
      iconName: 'plus',
      onClick: () => addToPage(pageCount + 1),
    },
  ];

  return (
    <article className={styles.card} aria-label={question.questionName}>
      <div className={styles.header}>
        <div className={styles.text}>
          <Typography variant="body3" component="h3" className={styles.name}>
            {question.questionName}
          </Typography>
          <Typography variant="body4" component="p" className={styles.title}>
            {question.questionTitle}
          </Typography>
        </div>
        {isInQuiz ? (
          <DisabledReason reason={IN_QUIZ_REASON}>
            <IconButton
              ref={inQuizButton}
              aria-label={`${question.questionName} is in this quiz`}
              variant="contained"
              color="primary"
              size="extraSmall"
              {...ariaDisabledProps(IN_QUIZ_REASON)}
            >
              <FontAwesomeV6Icon iconName="check" />
            </IconButton>
          </DisabledReason>
        ) : (
          <BuilderMenu
            name={`bank-add-${question.id}`}
            label={`Add ${question.questionName} to quiz`}
            entries={menuEntries}
            disabledReason={addDisabledReason}
            isAddMenu
          />
        )}
      </div>
      <Tags
        size="s"
        className={styles.tags}
        tagsList={[
          {
            label: typeLabel,
            icon: {iconName: typeIcon, placement: 'left'},
            tooltipContent: null,
          },
          ...shownStandards.map(standard => ({
            label: standard.shortcode,
            color: 'pink' as const,
            tooltipContent: standard.description,
            tooltipId: `bank-${question.id}-${standard.frameworkShortcode}-${standard.shortcode}`,
          })),
          ...(hiddenStandards.length > 0
            ? [
                {
                  label: `+${hiddenStandards.length}`,
                  ariaLabel: pluralize(hiddenStandards.length, 'more standard'),
                  color: 'pink' as const,
                  tooltipContent: hiddenStandards
                    .map(standard => standard.shortcode)
                    .join(', '),
                  tooltipId: `bank-${question.id}-more-standards`,
                },
              ]
            : []),
        ]}
      />
    </article>
  );
};

export default QuestionBankCard;
