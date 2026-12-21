import Alert from '@code-dot-org/component-library/alert';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {MuiTextField as TextField} from '@code-dot-org/component-library/textField';
import {Typography} from '@mui/material';
import {visuallyHidden} from '@mui/utils';
import React, {useEffect, useState} from 'react';

import {networkErrorMessage} from '@cdo/apps/quiz/networkError';
import HttpClient from '@cdo/apps/util/HttpClient';
import {
  AutocompleteMinWordLength,
  QuizQuestionBankMaxLimit,
} from '@cdo/generated-scripts/sharedConstants';

import {pluralize} from '../../utils';
import {BANK_LOADING_REASON, SEARCH_DELAY_MS} from '../constants';
import {BankQuestion, QuizBuilderQuestion} from '../types';

import QuestionBankCard from './QuestionBankCard';

import styles from './question-bank-panel.module.scss';

const MAX_RESULTS = QuizQuestionBankMaxLimit;
// The server returns nothing for a shorter search.
const MIN_SEARCH_LENGTH = AutocompleteMinWordLength;
const SEARCH_TOO_SHORT = `Type at least ${MIN_SEARCH_LENGTH} characters to search.`;

interface QuestionBankPanelProps {
  levelId: number;
  // Ids of the questions on the quiz in the builder, including ones added
  // since the last Save quiz.
  quizQuestionIds: ReadonlySet<number>;
  pageCount: number;
  // Stops the add menus from opening and gives the reason in a tooltip.
  addDisabledReason?: string;
  // Refetches the results when changed, e.g. after a save.
  refreshKey?: number;
  onAdd: (question: QuizBuilderQuestion, page: number) => void;
}

const QuestionBankPanel: React.FunctionComponent<QuestionBankPanelProps> = ({
  levelId,
  quizQuestionIds,
  pageCount,
  addDisabledReason,
  refreshKey,
  onAdd,
}) => {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<BankQuestion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const query = search.trim();
  const isSearchTooShort = query.length > 0 && query.length < MIN_SEARCH_LENGTH;

  useEffect(() => {
    if (isSearchTooShort) {
      setResults([]);
      setError(null);
      setIsLoading(false);
      return;
    }
    // Set when a newer search replaces this one, so its response is dropped.
    let isStale = false;
    // Set here, not when the timer fires, so questions from the previous
    // search can't be added to the quiz during the delay.
    setIsLoading(true);
    const timeout = setTimeout(
      async () => {
        setError(null);
        const params = new URLSearchParams({
          quizLevelId: String(levelId),
          search: query,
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
          // Read first: a newer search can finish while this awaits.
          const message = await networkErrorMessage(e);
          if (!isStale) {
            setError(message);
          }
        } finally {
          if (!isStale) {
            setIsLoading(false);
          }
        }
      },
      query ? SEARCH_DELAY_MS : 0
    );
    return () => {
      isStale = true;
      clearTimeout(timeout);
    };
  }, [levelId, query, isSearchTooShort, refreshKey]);

  const addToPage =
    ({page, attached, ...question}: BankQuestion) =>
    (toPage: number) =>
      onAdd(question, toPage);

  // The server returns at most MAX_RESULTS, so a full page may be cut short.
  const resultCount =
    results.length >= MAX_RESULTS
      ? `First ${MAX_RESULTS} results. Search to narrow the list.`
      : pluralize(results.length, 'result');
  // Cleared while loading, so the same text is announced again after a search.
  const status = isSearchTooShort
    ? SEARCH_TOO_SHORT
    : isLoading || error
    ? ''
    : results.length === 0
    ? 'No results'
    : resultCount;

  let content: React.ReactNode;
  if (isSearchTooShort) {
    content = (
      <Alert type="info" size="xs" role="note" text={SEARCH_TOO_SHORT} />
    );
  } else if (error) {
    content = <Alert type="danger" size="xs" text={error} />;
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
        <Typography variant="overline3" component="p" className={styles.count}>
          {resultCount}
        </Typography>
        <ul className={styles.list} aria-busy={isLoading}>
          {results.map(question => (
            <li key={question.id}>
              <QuestionBankCard
                question={question}
                isInQuiz={quizQuestionIds.has(question.id)}
                pageCount={pageCount}
                addDisabledReason={
                  addDisabledReason ??
                  (isLoading ? BANK_LOADING_REASON : undefined)
                }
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
            size="s"
            color="gray"
          />
        </div>
      </div>
      <span role="status" style={visuallyHidden}>
        {status}
      </span>
      {content}
    </div>
  );
};

export default QuestionBankPanel;
