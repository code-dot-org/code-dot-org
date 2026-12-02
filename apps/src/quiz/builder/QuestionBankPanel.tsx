import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import Tags from '@code-dot-org/component-library/tags';
import TextField from '@code-dot-org/component-library/textField';
import {Alert, IconButton, Tooltip, Typography} from '@mui/material';
import React, {useEffect, useState} from 'react';

import {networkErrorMessage} from '@cdo/apps/quiz/networkError';
import HttpClient from '@cdo/apps/util/HttpClient';

import {pluralize} from '../utils';

import BuilderMenu, {BuilderMenuEntry} from './BuilderMenu';
import {QUESTION_TYPE_LABELS_ICONS} from './constants';
import {QuizBuilderQuestion} from './types';

import styles from './question-bank-panel.module.scss';

const SEARCH_DELAY_MS = 300;
const MAX_RESULTS = 80;
const MAX_STANDARD_TAGS = 2;

type BankQuestion = QuizBuilderQuestion & {
  page: number | null;
  attached: boolean;
};

interface QuestionBankPanelProps {
  levelId: number;
  // Ids of the questions on the quiz, including unsaved additions.
  quizQuestionIds: ReadonlySet<number>;
  pageCount: number;
  onAdd: (question: QuizBuilderQuestion, page: number) => void;
}

const QuestionBankPanel: React.FunctionComponent<QuestionBankPanelProps> = ({
  levelId,
  quizQuestionIds,
  pageCount,
  onAdd,
}) => {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<BankQuestion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Set when a newer search replaces this one, so its response is dropped.
    let isStale = false;
    const timeout = setTimeout(
      async () => {
        setIsLoading(true);
        setError(null);
        const params = new URLSearchParams({
          quizLevelId: String(levelId),
          search: search.trim(),
          sort: 'name',
          limit: String(MAX_RESULTS),
        });
        try {
          const response = await HttpClient.get(`/quiz_questions?${params}`);
          const body: BankQuestion[] = await response.json();
          if (!isStale) {
            setResults(body);
          }
        } catch (e) {
          if (!isStale) {
            setError(await networkErrorMessage(e));
          }
        } finally {
          if (!isStale) {
            setIsLoading(false);
          }
        }
      },
      search ? SEARCH_DELAY_MS : 0
    );
    return () => {
      isStale = true;
      clearTimeout(timeout);
    };
  }, [levelId, search]);

  const addToPage =
    ({page, attached, ...question}: BankQuestion) =>
    (toPage: number) =>
      onAdd(question, toPage);

  let content: React.ReactNode;
  if (error) {
    content = (
      <Alert severity="error" role="alert">
        {error}
      </Alert>
    );
  } else if (isLoading && results.length === 0) {
    content = <Typography variant="body2">Loading questions…</Typography>;
  } else if (results.length === 0) {
    content = (
      <div className={styles.empty}>
        <span className={styles.emptyIcon} aria-hidden>
          <FontAwesomeV6Icon iconName="empty-set" iconStyle="solid" />
        </span>
        <Typography
          variant="body1"
          component="h3"
          className={styles.emptyTitle}
        >
          No results
        </Typography>
        <Typography variant="body3" component="p">
          Your search produced no results. Try a different query.
        </Typography>
      </div>
    );
  } else {
    content = (
      <>
        <Typography
          variant="overline3"
          component="p"
          className={styles.count}
          aria-live="polite"
        >
          {pluralize(results.length, 'result')}
        </Typography>
        <ul className={styles.list} aria-busy={isLoading}>
          {results.map(question => (
            <li key={question.id}>
              <BankQuestionCard
                question={question}
                isInQuiz={quizQuestionIds.has(question.id)}
                pageCount={pageCount}
                onAddToPage={addToPage(question)}
              />
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <FontAwesomeV6Icon
            iconName="magnifying-glass"
            className={styles.searchIcon}
          />
          <TextField
            name="question-bank-search"
            placeholder="Search for a question"
            aria-label="Search for a question"
            inputType="text"
            value={search}
            onChange={event => setSearch(event.target.value)}
            className={styles.searchField}
          />
        </div>
        {/* TODO: open the filter popover. */}
        <Tooltip title="Filters coming soon">
          <span>
            <IconButton
              aria-label="Filter questions"
              color="tertiary"
              size="small"
              disabled
            >
              <FontAwesomeV6Icon iconName="bars-filter" />
            </IconButton>
          </span>
        </Tooltip>
      </div>
      {content}
    </div>
  );
};

interface BankQuestionCardProps {
  question: BankQuestion;
  isInQuiz: boolean;
  pageCount: number;
  onAddToPage: (page: number) => void;
}

const BankQuestionCard: React.FunctionComponent<BankQuestionCardProps> = ({
  question,
  isInQuiz,
  pageCount,
  onAddToPage,
}) => {
  const {label: typeLabel, iconName: typeIcon} =
    QUESTION_TYPE_LABELS_ICONS[question.type];
  const shownStandards = question.standards.slice(0, MAX_STANDARD_TAGS);
  const hiddenStandardCount = question.standards.length - shownStandards.length;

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
      <div className={styles.cardHeader}>
        <div className={styles.cardText}>
          <Typography variant="body2" component="h3" className={styles.name}>
            {question.questionName}
          </Typography>
          <Typography variant="body3" component="p" className={styles.title}>
            {question.questionTitle}
          </Typography>
        </div>
        {isInQuiz ? (
          <Tooltip title="Already in this quiz">
            <span>
              <IconButton
                aria-label={`${question.questionName} is in this quiz`}
                color="primary"
                size="small"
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
          ...(hiddenStandardCount > 0
            ? [
                {
                  label: `+${hiddenStandardCount}`,
                  ariaLabel: pluralize(hiddenStandardCount, 'more standard'),
                  color: 'pink' as const,
                  tooltipContent: question.standards
                    .slice(MAX_STANDARD_TAGS)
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

export default QuestionBankPanel;
