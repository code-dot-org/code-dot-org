import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import Tags from '@code-dot-org/component-library/tags';
import {IconButton, Tooltip, Typography} from '@mui/material';
import React from 'react';

import {pluralize} from '../../utils';
import BuilderMenu, {BuilderMenuEntry} from '../BuilderMenu';
import {QUESTION_TYPE_LABELS_ICONS} from '../constants';
import {BankQuestion} from '../types';

import styles from './question-bank-card.module.scss';

const MAX_STANDARD_TAGS = 2;

interface QuestionBankCardProps {
  question: BankQuestion;
  isInQuiz: boolean;
  pageCount: number;
  onAddToPage: (page: number) => void;
}

const QuestionBankCard: React.FunctionComponent<QuestionBankCardProps> = ({
  question,
  isInQuiz,
  pageCount,
  onAddToPage,
}) => {
  const {label: typeLabel, iconName: typeIcon} =
    QUESTION_TYPE_LABELS_ICONS[question.type];
  const shownStandards = question.standards.slice(0, MAX_STANDARD_TAGS);
  const hiddenStandards = question.standards.slice(MAX_STANDARD_TAGS);

  const pageEntries: BuilderMenuEntry[] = Array.from(
    {length: pageCount},
    (_, index) => ({
      label: `Page ${index + 1}`,
      ariaLabel: `Add to page ${index + 1}`,
      onClick: () => onAddToPage(index + 1),
    })
  );
  const menuEntries: BuilderMenuEntry[] = [
    ...pageEntries,
    ...(pageEntries.length > 0 ? ['separator' as const] : []),
    {
      label: 'New page',
      ariaLabel: 'Add to a new page',
      iconName: 'plus',
      onClick: () => onAddToPage(pageCount + 1),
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
          <Tooltip title="Already in this quiz">
            <span>
              <IconButton
                aria-label={`${question.questionName} is in this quiz`}
                variant="contained"
                color="primary"
                size="extraSmall"
                disabled
              >
                <FontAwesomeV6Icon iconName="check" />
              </IconButton>
            </span>
          </Tooltip>
        ) : (
          <BuilderMenu
            name={`bank-add-${question.id}`}
            label={`Add ${question.questionName} to quiz`}
            entries={menuEntries}
            isAddMenu
          />
        )}
      </div>
      <Tags
        size="s"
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
