import {Button as MuiButton, Typography} from '@mui/material';
import React, {useEffect, useRef, useState} from 'react';

import BannerAlert from '@cdo/apps/lab2/views/alerts/bannerAlert';
import TeacherViewingStudentProjectAlert from '@cdo/apps/lab2/views/alerts/teacherViewingStudentProject';

import {QuizQuestionSummary} from '../types';
import {groupByPage, toBool} from '../utils';

import AttemptCard from './AttemptCard';
import MultiChoiceQuestionContainer from './choice/MultiChoiceQuestionContainer';
import MultipleSelectQuestionContainer from './choice/MultipleSelectQuestionContainer';
import FreeResponseQuestionContainer from './freeResponse/FreeResponseQuestionContainer';
import IntroCard from './IntroCard';
import MatchQuestionContainer from './match/MatchQuestionContainer';
import PageDivider from './PageDivider';
import QuizFooter from './QuizFooter';
import BackToTop from './results/BackToTop';
import QuestionResultCard from './results/QuestionResultCard';
import ResultsCard from './results/ResultsCard';
import {
  isFreeResponseResponse,
  isMatchResponse,
  isMultipleChoiceResponse,
  isMultipleSelectResponse,
  QuizAttemptData,
  QuizQuestionResult,
} from './types';
import {UseQuizAttemptState} from './useQuizAttempt';
import {QuizResponseProps} from './useSavedQuizResponses';

import styles from './quiz-attempt-workspace.module.scss';

export interface QuizAttemptDisplayProps {
  // Levelbuilders may leave displayName blank - falls back to this.
  levelName: string;
  // Set when a teacher picks a student in the teacher panel to view their work.
  viewAsUserId?: number;
  quizQuestions: QuizQuestionSummary[];
  allowMultipleAttempts?: boolean;
  displayName?: string;
  customIntroText?: string;
  timeLimitMinutes?: number;
  showIntroScreen?: boolean;
  showCorrectness?: boolean;
  revealAnswerExplanation?: boolean;
  showQuestionsAfterSubmit?: boolean;
  // The teacher has released the lesson read-only ("Show answers").
  readOnly?: boolean;
}

export interface QuizAttemptLayoutProps
  extends QuizAttemptDisplayProps,
    QuizResponseProps,
    Pick<
      UseQuizAttemptState,
      'attempt' | 'isLoading' | 'error' | 'beginAttempt'
    > {
  onSubmit: () => Promise<void>;
  hasNextLevel: boolean;
  onNextLevel: () => void;
  // Not called when the attempt begins automatically.
  onAttemptBegun?: () => void;
}

// The whole quiz as a student sees it, run against whatever attempt state
// it is given.
const QuizAttemptLayout: React.FunctionComponent<QuizAttemptLayoutProps> = ({
  levelName,
  viewAsUserId,
  quizQuestions,
  allowMultipleAttempts,
  displayName,
  customIntroText,
  timeLimitMinutes,
  showIntroScreen,
  showCorrectness,
  revealAnswerExplanation,
  showQuestionsAfterSubmit,
  readOnly,
  attempt,
  isLoading,
  error,
  beginAttempt,
  responsesByQuestionId,
  onSelectChoice,
  onToggleChoice,
  onChangeAnswerText,
  onBlurAnswerText,
  onChangePairs,
  onSubmit,
  hasNextLevel,
  onNextLevel,
  onAttemptBegun,
}) => {
  const isViewingStudent = viewAsUserId !== undefined;
  // A teacher viewing a student, or a student whose teacher has released
  // answers: full results, nothing to answer or retake.
  const isReadOnly = isViewingStudent || toBool(readOnly);

  // currentPageNumber is a 1-based position into this list, not a raw page value.
  const pageNumbers = Array.from(new Set(quizQuestions.map(q => q.page))).sort(
    (a, b) => a - b
  );
  const totalPages = pageNumbers.length || 1;
  let resultQuestionNumber = 0;
  const resultPages = groupByPage(quizQuestions).map(({page, questions}) => {
    const firstQuestionNumber = resultQuestionNumber + 1;
    resultQuestionNumber += questions.length;
    return {
      page,
      questions,
      firstQuestionNumber,
      lastQuestionNumber: resultQuestionNumber,
    };
  });
  const [currentPageNumber, setCurrentPageNumber] = useState(1);
  // Retake goes back through the intro screen rather than starting a new
  // attempt immediately.
  const [isRetakeIntroOpen, setIsRetakeIntroOpen] = useState(false);
  // Answers are locked from the Submit click until it settles, so what was
  // on screen at the click is what gets sent.
  const [isSubmitting, setIsSubmitting] = useState(false);
  // State lags a render behind, so a fast second click checks this instead.
  const isSubmittingRef = useRef(false);

  const introScreenHeadingRef = useRef<HTMLHeadingElement>(null);
  // The first card on the current page: the quiz title card or a question.
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const attemptBodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setCurrentPageNumber(1);
    setIsRetakeIntroOpen(false);
  }, [attempt?.id, attempt?.questionResultsInProgress]);

  const isAttemptInProgress = !isLoading && !!attempt && !attempt.submittedAt;
  const isIntroOpen =
    toBool(showIntroScreen) &&
    (!attempt || (!!attempt.submittedAt && isRetakeIntroOpen));
  // Also true when attempt is null, not just undefined - a quiz with no
  // intro screen tries to start the attempt automatically, and that can
  // fail too.
  const didInitialCheckForAttemptFail = !attempt && !!error;
  const hasNoAttemptYet = attempt === null;
  const hasTitleCard = currentPageNumber === 1 && !showIntroScreen;
  const canShowBackToTop =
    !isLoading && (isReadOnly || (!!attempt?.submittedAt && !isIntroOpen));
  const isReadOnlyUnsubmitted = isReadOnly && !attempt?.submittedAt;

  // Covers both the very first intro screen and Retake reopening it - either
  // way, the button that led here is gone, so hand focus to the heading.
  useEffect(() => {
    if (isIntroOpen) {
      introScreenHeadingRef.current?.focus();
    }
  }, [isIntroOpen]);

  // Focus on the new page's heading when navigating to a new page.
  useEffect(() => {
    pageHeadingRef.current?.focus();
  }, [currentPageNumber, isAttemptInProgress]);

  // Focus the heading first, like the intro - not a button, so the result
  // gets announced before a screen reader user reaches Try again/Next level.
  useEffect(() => {
    if (!attempt?.submittedAt) {
      return;
    }
    resultsHeadingRef.current?.focus();
  }, [attempt?.submittedAt]);

  const handleBeginAttempt = async () => {
    try {
      await beginAttempt();
      onAttemptBegun?.();
    } catch {
      // Already recorded as a user-facing error in useQuizAttempt.
    }
  };

  const handleRetake = () => {
    if (showIntroScreen) {
      setIsRetakeIntroOpen(true);
    } else {
      handleBeginAttempt();
    }
  };

  // A quiz with no intro screen has no click-through step - start the
  // attempt automatically once the initial check finds there isn't one yet.
  // Never for a teacher viewing a student, which would start the teacher's
  // own attempt, nor while read-only, which the server refuses.
  useEffect(() => {
    if (!isLoading && !isReadOnly && hasNoAttemptYet && !showIntroScreen) {
      beginAttempt().catch(() => {
        // Already recorded as a user-facing error in useQuizAttempt.
      });
    }
  }, [isLoading, isReadOnly, hasNoAttemptYet, showIntroScreen, beginAttempt]);

  const handleNext = async () => {
    if (currentPageNumber >= totalPages) {
      if (isSubmittingRef.current) {
        return;
      }
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      try {
        await onSubmit();
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    } else {
      setCurrentPageNumber(currentPageNumber + 1);
    }
  };

  const renderQuestionContainer = (
    question: QuizQuestionSummary,
    indexOnPage: number
  ) => {
    // With no title card, focus moves to first question's heading on a page change.
    const headingRef =
      !hasTitleCard && indexOnPage === 0 ? pageHeadingRef : undefined;
    const questionLabel =
      quizQuestions.length > 1
        ? `Question ${
            quizQuestions.findIndex(q => q.id === question.id) + 1
          } of ${quizQuestions.length}`
        : undefined;
    const response = responsesByQuestionId[question.id];
    switch (question.type) {
      case 'MultipleChoiceQuestion':
        return (
          <MultiChoiceQuestionContainer
            key={question.id}
            headingRef={headingRef}
            question={question}
            questionLabel={questionLabel}
            selectedChoiceId={
              (response &&
                isMultipleChoiceResponse(response) &&
                response.responseData.selectedChoiceId) ||
              null
            }
            onSelectChoice={choiceId => onSelectChoice(question.id, choiceId)}
            disabled={isSubmitting}
          />
        );
      case 'FreeResponseQuestion':
        return (
          <FreeResponseQuestionContainer
            key={question.id}
            headingRef={headingRef}
            question={question}
            questionLabel={questionLabel}
            answerText={
              (response &&
                isFreeResponseResponse(response) &&
                response.responseData.answerText) ||
              ''
            }
            onChangeAnswerText={answerText =>
              onChangeAnswerText(question.id, answerText)
            }
            onBlur={() => onBlurAnswerText(question.id)}
            disabled={isSubmitting}
          />
        );
      case 'MultipleSelectQuestion':
        return (
          <MultipleSelectQuestionContainer
            key={question.id}
            headingRef={headingRef}
            question={question}
            questionLabel={questionLabel}
            selectedChoiceIds={
              (response &&
                isMultipleSelectResponse(response) &&
                response.responseData.selectedChoiceIds) ||
              []
            }
            onToggleChoice={choiceId => onToggleChoice(question.id, choiceId)}
            disabled={isSubmitting}
          />
        );
      case 'MatchQuestion':
        return (
          <MatchQuestionContainer
            key={question.id}
            headingRef={headingRef}
            question={question}
            questionLabel={questionLabel}
            pairs={
              (response &&
                isMatchResponse(response) &&
                response.responseData.pairs) ||
              []
            }
            onChangePairs={pairs => onChangePairs(question.id, pairs)}
            disabled={isSubmitting}
          />
        );
      default: {
        // A new question type fails to compile here until it gets a case.
        const unhandledType: never = question.type;
        return unhandledType;
      }
    }
  };

  const renderQuestionResults = (
    results: QuizQuestionResult[],
    isSubmitted: boolean
  ) =>
    resultPages.map(
      (
        {page, questions, firstQuestionNumber, lastQuestionNumber},
        pageIndex
      ) => (
        <React.Fragment key={page}>
          {resultPages.length > 1 && (
            <PageDivider
              pageNumber={pageIndex + 1}
              totalPages={resultPages.length}
              firstQuestionNumber={firstQuestionNumber}
              lastQuestionNumber={lastQuestionNumber}
            />
          )}
          {questions.map((question, indexInPage) => {
            const result = results.find(r => r.quizQuestionId === question.id);
            return (
              result && (
                <QuestionResultCard
                  key={question.id}
                  question={question}
                  questionLabel={
                    quizQuestions.length > 1
                      ? `Question ${firstQuestionNumber + indexInPage} of ${
                          quizQuestions.length
                        }`
                      : undefined
                  }
                  result={result}
                  revealAnswerExplanation={
                    isReadOnly || toBool(revealAnswerExplanation)
                  }
                  isSubmitted={isSubmitted}
                  showCorrectness={isReadOnly || toBool(showCorrectness)}
                  isViewingStudent={isViewingStudent}
                />
              )
            );
          })}
        </React.Fragment>
      )
    );

  return (
    <div className={styles.attemptWorkspace}>
      {isViewingStudent && (
        <TeacherViewingStudentProjectAlert
          inWorkspaceContainer
          getAlertText={studentName =>
            getTeacherViewAlertText(attempt, isLoading, studentName)
          }
          type={attempt && !attempt.submittedAt ? 'warning' : 'info'}
        />
      )}
      {toBool(readOnly) && !isViewingStudent && (
        <BannerAlert
          inWorkspaceContainer
          type="info"
          isImmediateImportance={false}
          text="This quiz is read-only."
        />
      )}
      <div
        className={styles.attemptBody}
        ref={attemptBodyRef}
        {...(isReadOnlyUnsubmitted && {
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
        {isLoading ? (
          <Typography variant="body2">Loading…</Typography>
        ) : isReadOnly && !attempt?.submittedAt ? (
          <div className={styles.questions}>
            {/* With no attempt (null), every question shows unanswered. */}
            {attempt !== undefined &&
              renderQuestionResults(
                quizQuestions.map(question => ({
                  ...(attempt?.questionResultsInProgress?.find(
                    r => r.quizQuestionId === question.id
                  ) ?? {
                    quizQuestionId: question.id,
                    questionType: question.type,
                    responseData: {},
                  }),
                  correct: null,
                  explanation: null,
                  correctChoiceId: null,
                })),
                false
              )}
          </div>
        ) : isIntroOpen ? (
          <div className={styles.questions}>
            <IntroCard
              headingRef={introScreenHeadingRef}
              title={displayName || levelName}
              introText={customIntroText}
              questionCount={quizQuestions.length}
              timeLimitMinutes={timeLimitMinutes}
              allowMultipleAttempts={toBool(allowMultipleAttempts)}
              onBegin={handleBeginAttempt}
            />
          </div>
        ) : !attempt ? (
          // No intro screen to click through - the effect begins the attempt automatically.
          didInitialCheckForAttemptFail ? (
            <MuiButton
              variant="contained"
              color="primary"
              size="medium"
              type="button"
              onClick={handleBeginAttempt}
            >
              Begin Quiz
            </MuiButton>
          ) : (
            <Typography variant="body2">Loading…</Typography>
          )
        ) : attempt.submittedAt ? (
          <div className={styles.questions}>
            <ResultsCard
              headingRef={resultsHeadingRef}
              title={displayName || levelName}
              showCorrectness={isReadOnly || toBool(showCorrectness)}
              score={attempt.score}
              maxScore={attempt.maxScore}
              attemptNumber={attempt.attemptNumber}
              allowMultipleAttempts={toBool(allowMultipleAttempts)}
              canRetake={!isReadOnly && attempt.canRetake}
              submittedAt={attempt.submittedAt}
              onTryAgain={handleRetake}
              hasNextLevel={hasNextLevel}
              onNextLevel={onNextLevel}
            />
            {(isReadOnly || toBool(showQuestionsAfterSubmit)) &&
              renderQuestionResults(attempt.questionResults ?? [], true)}
          </div>
        ) : (
          <div className={styles.questions}>
            {hasTitleCard && (
              <AttemptCard
                title={displayName || levelName}
                headingRef={pageHeadingRef}
              />
            )}
            {quizQuestions
              .filter(
                question => question.page === pageNumbers[currentPageNumber - 1]
              )
              .map(renderQuestionContainer)}
          </div>
        )}
      </div>
      {canShowBackToTop && (
        <BackToTop
          scrollContainerRef={attemptBodyRef}
          focusTargetRef={resultsHeadingRef}
        />
      )}
      {isAttemptInProgress && !isReadOnly && (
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

// attempt is undefined while loading, after a failed load, and on a
// standalone level; only the first is reported as loading.
function getTeacherViewAlertText(
  attempt: QuizAttemptData | null | undefined,
  isLoading: boolean,
  studentName: string | undefined
): React.ReactElement {
  if (attempt === undefined && isLoading) {
    return (
      <>
        Loading <strong>{studentName ?? 'student'}'s</strong> quiz...
      </>
    );
  }
  if (attempt === null) {
    return (
      <>
        <strong>{studentName ?? 'This student'}</strong> hasn't started this
        level.
      </>
    );
  }
  if (attempt && !attempt.submittedAt) {
    return (
      <>
        <strong>{studentName ?? 'This student'}</strong> is still working on
        this assessment.
      </>
    );
  }
  return (
    <>
      You are viewing <strong>{studentName ?? 'this student'}'s</strong> work in
      read only mode.
    </>
  );
}

export default QuizAttemptLayout;
