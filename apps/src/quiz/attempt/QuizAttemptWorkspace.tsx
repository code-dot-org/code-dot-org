import {Button as MuiButton, Typography} from '@mui/material';
import React, {useEffect, useRef, useState} from 'react';

import {
  sendStartedReportIfNotStarted,
  sendSuccessReportForLevel,
} from '@cdo/apps/code-studio/progressRedux';
import {nextLevelId} from '@cdo/apps/code-studio/progressReduxSelectors';
import {navigateToNextLevelOrFinish} from '@cdo/apps/lab2/progress/continueOrFinishLesson';
import {AppName} from '@cdo/apps/lab2/types';
import BannerAlert from '@cdo/apps/lab2/views/alerts/bannerAlert';
import TeacherViewingStudentProjectAlert from '@cdo/apps/lab2/views/alerts/teacherViewingStudentProject';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';

import {QuizQuestionSummary} from '../types';
import {toBool} from '../utils';

import IntroCard from './IntroCard';
import QuizFooter from './QuizFooter';
import QuizQuestionsPage from './QuizQuestionsPage';
import BackToTop from './results/BackToTop';
import QuizResultsList from './results/QuizResultsList';
import ResultsCard from './results/ResultsCard';
import {
  QuizAttemptData,
  QuizQuestionResponseData,
  QuizQuestionResult,
} from './types';
import useQuizAttempt from './useQuizAttempt';
import useSavedQuizResponses from './useSavedQuizResponses';

import styles from './quiz-attempt-workspace.module.scss';

export interface QuizAttemptWorkspaceProps {
  levelId: number;
  appName: AppName;
  // Levelbuilders may leave displayName blank - falls back to this.
  levelName: string;
  // Attempt tracking only applies inside a unit.
  unitId: number | undefined;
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

const QuizAttemptWorkspace: React.FunctionComponent<
  QuizAttemptWorkspaceProps
> = ({
  appName,
  levelId,
  levelName,
  unitId,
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
}) => {
  const dispatch = useAppDispatch();
  const {
    attempt,
    isLoading,
    error,
    beginAttempt,
    finishAttempt,
    submitQuestionResponse,
  } = useQuizAttempt({
    levelId,
    unitId,
    userId: viewAsUserId,
  });
  const isViewingStudent = viewAsUserId !== undefined;
  // A teacher viewing a student, or a student whose teacher has released
  // answers: full results, nothing to answer or retake.
  const isReadOnly = isViewingStudent || toBool(readOnly);
  const hasNextLevel = useAppSelector(
    state => nextLevelId(state) !== undefined
  );

  // currentPageNumber is a 1-based position into this list, not a raw page value.
  const pageNumbers = Array.from(new Set(quizQuestions.map(q => q.page))).sort(
    (a, b) => a - b
  );
  const totalPages = pageNumbers.length || 1;
  const [currentPageNumber, setCurrentPageNumber] = useState(1);
  const {responsesByQuestionId, changeResponse, blurResponse, settleSaves} =
    useSavedQuizResponses({attempt, submitQuestionResponse});
  // Retake goes back through the intro screen rather than starting a new
  // attempt immediately.
  const [isRetakeIntroOpen, setIsRetakeIntroOpen] = useState(false);
  // Answers are locked from the Submit click until it settles, so what was
  // on screen at the click is what gets sent.
  const [isSubmitting, setIsSubmitting] = useState(false);
  // State lags a render behind, so a fast second click checks this instead.
  const isSubmittingRef = useRef(false);
  // The finish-time success report, so Next level can wait for it.
  const pendingReportRef = useRef<Promise<unknown>>(Promise.resolve());

  const introScreenHeadingRef = useRef<HTMLHeadingElement>(null);
  // The first card on the current page: the quiz title card or a question.
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const attemptBodyRef = useRef<HTMLDivElement>(null);
  // Quiz views stay mounted across same-lab navigation, so a begin/finish
  // request can resolve after a different level is already current.
  // Gate progress reporting on this level instead.
  const currentLevelKeyRef = useRef(levelId);
  useEffect(() => {
    currentLevelKeyRef.current = levelId;
  }, [levelId]);

  useEffect(() => {
    setCurrentPageNumber(1);
    setIsRetakeIntroOpen(false);
  }, [attempt?.id, attempt?.questionResultsInProgress]);

  const isAttemptInProgress =
    !isLoading && !!unitId && !!attempt && !attempt.submittedAt;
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
    !isLoading &&
    !!unitId &&
    (isReadOnly || (!!attempt?.submittedAt && !isIntroOpen));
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
    const requestLevelId = levelId;
    try {
      await beginAttempt();
      if (currentLevelKeyRef.current === requestLevelId) {
        dispatch(sendStartedReportIfNotStarted(appName));
      }
    } catch {
      // Already recorded as a user-facing error in useQuizAttempt.
    }
  };

  const handleFinishAttempt = async () => {
    // Send the student's current answers with submit, so grading is based
    // on what they see on screen rather than whatever autosave last landed.
    const responseDataByQuestionId: Record<number, QuizQuestionResponseData> =
      {};
    for (const [id, response] of Object.entries(responsesByQuestionId)) {
      responseDataByQuestionId[Number(id)] = response.responseData;
    }
    // Targets the level the attempt was for, not whichever quiz is current
    // by the time this resolves.
    const requestLevelId = levelId;
    try {
      await finishAttempt(responseDataByQuestionId);
      pendingReportRef.current = Promise.resolve(
        dispatch(sendSuccessReportForLevel(requestLevelId.toString(), appName))
      );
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

  const handleNextLevel = async () => {
    await pendingReportRef.current;
    dispatch(navigateToNextLevelOrFinish());
  };

  // A quiz with no intro screen has no click-through step - start the
  // attempt automatically once the initial check finds there isn't one yet.
  // Never for a teacher viewing a student, which would start the teacher's
  // own attempt, nor while read-only, which the server refuses.
  useEffect(() => {
    if (
      !isLoading &&
      !!unitId &&
      !isReadOnly &&
      hasNoAttemptYet &&
      !showIntroScreen
    ) {
      beginAttempt().catch(() => {
        // Already recorded as a user-facing error in useQuizAttempt.
      });
    }
  }, [
    isLoading,
    unitId,
    isReadOnly,
    hasNoAttemptYet,
    showIntroScreen,
    beginAttempt,
  ]);

  const handleNext = async () => {
    if (currentPageNumber >= totalPages) {
      if (isSubmittingRef.current) {
        return;
      }
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      try {
        // Submit sends every answer itself, and every save in flight must
        // reach the server before it locks the attempt - otherwise a late
        // one loses the race and is recorded as skipped.
        await settleSaves();
        await handleFinishAttempt();
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    } else {
      setCurrentPageNumber(currentPageNumber + 1);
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
      showCorrectness={isReadOnly || toBool(showCorrectness)}
      revealAnswerExplanation={isReadOnly || toBool(revealAnswerExplanation)}
      isViewingStudent={isViewingStudent}
    />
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
        ) : !unitId ? (
          // Reachable via /levels/:id, which levelbuilder uses to preview
          // a level outside any unit.
          <Typography variant="body2">
            Quiz attempts are not allowed on a standalone level.
          </Typography>
        ) : isReadOnly && !attempt?.submittedAt ? (
          <div className={styles.questions}>
            {/* With no attempt (null), every question shows unanswered. */}
            {attempt !== undefined &&
              renderResultsList(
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
              onNextLevel={handleNextLevel}
            />
            {(isReadOnly || toBool(showQuestionsAfterSubmit)) &&
              renderResultsList(attempt.questionResults ?? [], true)}
          </div>
        ) : (
          <div className={styles.questions}>
            <QuizQuestionsPage
              quizQuestions={quizQuestions}
              page={pageNumbers[currentPageNumber - 1]}
              title={hasTitleCard ? displayName || levelName : undefined}
              headingRef={pageHeadingRef}
              responsesByQuestionId={responsesByQuestionId}
              onChangeResponse={changeResponse}
              onBlurResponse={blurResponse}
              disabled={isSubmitting}
            />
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

export default QuizAttemptWorkspace;
