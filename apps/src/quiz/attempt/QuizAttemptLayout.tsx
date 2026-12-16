import {Typography} from '@mui/material';
import React, {useEffect, useRef, useState} from 'react';

import {QuizQuestionSummary} from '../types';

import IntroCard from './IntroCard';
import QuizFooter from './QuizFooter';
import QuizQuestionsPage from './QuizQuestionsPage';
import BackToTop from './results/BackToTop';
import QuizResultsList from './results/QuizResultsList';
import ResultsCard from './results/ResultsCard';
import {
  QuizQuestionResponse,
  QuizQuestionResult,
  SubmittedQuizAttempt,
} from './types';

import styles from './quiz-attempt-layout.module.scss';

export type QuizAttemptScreen =
  | {name: 'intro'; onBegin: () => void}
  | {
      name: 'questions';
      responsesByQuestionId: Record<number, QuizQuestionResponse>;
      onChangeResponse: (
        questionId: number,
        response: QuizQuestionResponse
      ) => void;
      onBlurResponse?: (questionId: number) => void;
      // Called from the last page. Answers are locked until it settles.
      onSubmit: () => Promise<void> | void;
    }
  // Every question at once with the answers so far, none of them editable.
  // Nothing is listed while results is undefined.
  | {name: 'readOnly'; results: QuizQuestionResult[] | undefined}
  | {
      name: 'results';
      attempt: SubmittedQuizAttempt;
      canRetake: boolean;
      hasNextLevel: boolean;
      onTryAgain: () => void;
      onNextLevel: () => void;
    };

interface QuizAttemptLayoutProps {
  title: string;
  quizQuestions: QuizQuestionSummary[];
  introText?: string;
  timeLimitMinutes?: number;
  allowMultipleAttempts: boolean;
  hasIntroScreen: boolean;
  showCorrectness: boolean;
  revealAnswerExplanation: boolean;
  showQuestionsAfterSubmit: boolean;
  isViewingStudent?: boolean;
  // With no screen, children are shown in its place.
  screen?: QuizAttemptScreen;
  children?: React.ReactNode;
  // Shown above the quiz.
  banner?: React.ReactNode;
  error?: string | null;
}

// A quiz as its taker sees it: the intro, the pages of questions, and the
// results. It makes no requests; the caller says which screen is showing
// and is told what the taker does.
const QuizAttemptLayout: React.FunctionComponent<QuizAttemptLayoutProps> = ({
  title,
  quizQuestions,
  introText,
  timeLimitMinutes,
  allowMultipleAttempts,
  hasIntroScreen,
  showCorrectness,
  revealAnswerExplanation,
  showQuestionsAfterSubmit,
  isViewingStudent = false,
  screen,
  children,
  banner,
  error,
}) => {
  // currentPageNumber is a 1-based position into this list, not a raw page value.
  const pageNumbers = Array.from(new Set(quizQuestions.map(q => q.page))).sort(
    (a, b) => a - b
  );
  const totalPages = pageNumbers.length || 1;
  const [currentPageNumber, setCurrentPageNumber] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // State lags a render behind, so a fast second click checks this instead.
  const isSubmittingRef = useRef(false);

  const introScreenHeadingRef = useRef<HTMLHeadingElement>(null);
  // The first card on the current page: the quiz title card or a question.
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const isIntro = screen?.name === 'intro';
  const isQuestions = screen?.name === 'questions';
  const submittedAt =
    screen?.name === 'results' ? screen.attempt.submittedAt : undefined;
  const hasTitleCard = currentPageNumber === 1 && !hasIntroScreen;

  // Each time the questions are entered, they start from the first page.
  useEffect(() => {
    if (isQuestions) {
      setCurrentPageNumber(1);
    }
  }, [isQuestions]);

  // The button that led to the intro is gone, so hand focus to the heading.
  useEffect(() => {
    if (isIntro) {
      introScreenHeadingRef.current?.focus();
    }
  }, [isIntro]);

  // Focus on the new page's heading when navigating to a new page.
  useEffect(() => {
    pageHeadingRef.current?.focus();
  }, [currentPageNumber, isQuestions]);

  // Focus the heading first, like the intro - not a button, so the result
  // gets announced before a screen reader user reaches Try again/Next level.
  useEffect(() => {
    if (submittedAt) {
      resultsHeadingRef.current?.focus();
    }
  }, [submittedAt]);

  const handleNext = async () => {
    if (screen?.name !== 'questions') {
      return;
    }
    if (currentPageNumber < totalPages) {
      setCurrentPageNumber(currentPageNumber + 1);
      return;
    }
    if (isSubmittingRef.current) {
      return;
    }
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      await screen.onSubmit();
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const renderResultsList = (
    results: QuizQuestionResult[],
    isSubmitted: boolean
  ) => (
    <QuizResultsList
      quizQuestions={quizQuestions}
      results={results}
      isSubmitted={isSubmitted}
      showCorrectness={showCorrectness}
      revealAnswerExplanation={revealAnswerExplanation}
      isViewingStudent={isViewingStudent}
    />
  );

  const renderScreen = (screen: QuizAttemptScreen) => {
    switch (screen.name) {
      case 'intro':
        return (
          <IntroCard
            headingRef={introScreenHeadingRef}
            title={title}
            introText={introText}
            questionCount={quizQuestions.length}
            timeLimitMinutes={timeLimitMinutes}
            allowMultipleAttempts={allowMultipleAttempts}
            onBegin={screen.onBegin}
          />
        );
      case 'questions':
        return (
          <QuizQuestionsPage
            quizQuestions={quizQuestions}
            page={pageNumbers[currentPageNumber - 1]}
            title={hasTitleCard ? title : undefined}
            headingRef={pageHeadingRef}
            responsesByQuestionId={screen.responsesByQuestionId}
            onChangeResponse={screen.onChangeResponse}
            onBlurResponse={screen.onBlurResponse}
            disabled={isSubmitting}
          />
        );
      case 'readOnly':
        return screen.results && renderResultsList(screen.results, false);
      case 'results':
        return (
          <>
            <ResultsCard
              headingRef={resultsHeadingRef}
              title={title}
              showCorrectness={showCorrectness}
              score={screen.attempt.score}
              maxScore={screen.attempt.maxScore}
              attemptNumber={screen.attempt.attemptNumber}
              allowMultipleAttempts={allowMultipleAttempts}
              canRetake={screen.canRetake}
              submittedAt={screen.attempt.submittedAt}
              onTryAgain={screen.onTryAgain}
              hasNextLevel={screen.hasNextLevel}
              onNextLevel={screen.onNextLevel}
            />
            {showQuestionsAfterSubmit &&
              renderResultsList(screen.attempt.questionResults ?? [], true)}
          </>
        );
    }
  };

  return (
    <div className={styles.attemptWorkspace}>
      {banner}
      <div
        className={styles.attemptBody}
        ref={bodyRef}
        {...(screen?.name === 'readOnly' && {
          // Nothing inside takes focus, so the region itself must: to stay
          // keyboard-scrollable, and to receive focus from Back to top.
          tabIndex: 0,
          role: 'region',
          'aria-label': isViewingStudent ? 'Student answers' : 'Your answers',
        })}
      >
        {error && (
          <Typography variant="body3" color="error" role="alert">
            {error}
          </Typography>
        )}
        {screen ? (
          <div className={styles.questions}>{renderScreen(screen)}</div>
        ) : (
          children
        )}
      </div>
      {(screen?.name === 'readOnly' || screen?.name === 'results') && (
        <BackToTop
          scrollContainerRef={bodyRef}
          focusTargetRef={resultsHeadingRef}
        />
      )}
      {isQuestions && (
        <QuizFooter
          currentPageNumber={currentPageNumber}
          totalPages={totalPages}
          onNavigateToPage={setCurrentPageNumber}
          onNext={handleNext}
          finishButtonLabel={allowMultipleAttempts ? 'Finish' : 'Submit'}
          isSubmitting={isSubmitting}
        />
      )}
    </div>
  );
};

export default QuizAttemptLayout;
