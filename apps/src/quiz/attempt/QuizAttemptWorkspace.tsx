import {Button as MuiButton, Typography} from '@mui/material';
import React, {useCallback, useEffect, useRef, useState} from 'react';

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
import {groupByPage, toBool} from '../utils';

import AttemptCard from './AttemptCard';
import MultiChoiceQuestionContainer from './choice/MultiChoiceQuestionContainer';
import MultipleSelectQuestionContainer from './choice/MultipleSelectQuestionContainer';
import FreeResponseQuestionContainer from './freeResponse/FreeResponseQuestionContainer';
import IntroCard from './IntroCard';
import MatchQuestionContainer from './match/MatchQuestionContainer';
import {MatchPairs} from './match/types';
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
  QuizQuestionResponse,
  QuizQuestionResponseData,
  QuizQuestionResult,
} from './types';
import useQuizAttempt, {UseQuizAttemptState} from './useQuizAttempt';

import styles from './quiz-attempt-workspace.module.scss';

// How long typing must pause before a free response answer autosaves.
export const ANSWER_AUTOSAVE_DELAY_MS = 1000;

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
    UseQuizAttemptState {
  // Attempt tracking only applies inside a unit.
  isStandalone: boolean;
  hasNextLevel: boolean;
  onNextLevel: () => void;
  // Not called when the attempt begins automatically.
  onAttemptBegun?: () => void;
  onAttemptFinished?: () => void;
}

// The whole quiz as a student sees it, run against whatever attempt state
// it is given.
export const QuizAttemptLayout: React.FunctionComponent<
  QuizAttemptLayoutProps
> = ({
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
  finishAttempt,
  submitQuestionResponse,
  isStandalone,
  hasNextLevel,
  onNextLevel,
  onAttemptBegun,
  onAttemptFinished,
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
  // The student's answer to each question, as on screen.
  const [responsesByQuestionId, setResponsesByQuestionId] = useState<
    Record<number, QuizQuestionResponse>
  >({});
  // Retake goes back through the intro screen rather than starting a new
  // attempt immediately.
  const [isRetakeIntroOpen, setIsRetakeIntroOpen] = useState(false);
  // Answers are locked from the Submit click until it settles, so what was
  // on screen at the click is what gets sent.
  const [isSubmitting, setIsSubmitting] = useState(false);
  // State lags a render behind, so a fast second click checks this instead.
  const isSubmittingRef = useRef(false);
  // One chained promise per question, so a rapid second pick waits for the
  // first write to settle instead of racing it, and finishAttempt can wait
  // for all of them before the server locks the attempt.
  const pendingWritesByQuestionIdRef = useRef<Record<number, Promise<unknown>>>(
    {}
  );
  const answerAutosaveTimersRef = useRef<
    Record<number, ReturnType<typeof setTimeout>>
  >({});
  // Answer text not yet confirmed saved, kept apart from the timers so a
  // failed save is retried on blur.
  const unsavedAnswerTextsRef = useRef<Record<number, string>>({});
  const cancelAnswerAutosaves = useCallback(() => {
    Object.values(answerAutosaveTimersRef.current).forEach(clearTimeout);
    answerAutosaveTimersRef.current = {};
  }, []);

  const introScreenHeadingRef = useRef<HTMLHeadingElement>(null);
  // The first card on the current page: the quiz title card or a question.
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const attemptBodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const responses: Record<number, QuizQuestionResponse> = {};
    for (const result of attempt?.questionResultsInProgress ?? []) {
      responses[result.quizQuestionId] = result;
    }
    setResponsesByQuestionId(responses);
    setCurrentPageNumber(1);
    setIsRetakeIntroOpen(false);
    pendingWritesByQuestionIdRef.current = {};
    unsavedAnswerTextsRef.current = {};
    cancelAnswerAutosaves();
  }, [attempt?.id, attempt?.questionResultsInProgress, cancelAnswerAutosaves]);

  useEffect(() => cancelAnswerAutosaves, [cancelAnswerAutosaves]);

  const isAttemptInProgress =
    !isLoading && !isStandalone && !!attempt && !attempt.submittedAt;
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
    !isStandalone &&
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
    try {
      await beginAttempt();
      onAttemptBegun?.();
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
    try {
      await finishAttempt(responseDataByQuestionId);
      onAttemptFinished?.();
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
    if (
      !isLoading &&
      !isStandalone &&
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
    isStandalone,
    isReadOnly,
    hasNoAttemptYet,
    showIntroScreen,
    beginAttempt,
  ]);

  // Chains onto this question's own pending write, if any, so writes for
  // the same question reach the server in the order they were made.
  const queueResponseWrite = (
    questionId: number,
    responseData: QuizQuestionResponseData
  ) => {
    const previousWrite =
      pendingWritesByQuestionIdRef.current[questionId] ?? Promise.resolve();
    const thisWrite = previousWrite
      .catch(() => {
        // An earlier write's failure shouldn't stop this one from sending.
      })
      .then(() => submitQuestionResponse(questionId, responseData));
    pendingWritesByQuestionIdRef.current[questionId] = thisWrite;
    return thisWrite;
  };

  // Shows a choice-based answer at once and saves it; a failed save rolls
  // back to the previous answer.
  const saveChoiceResponse = (
    questionId: number,
    response: QuizQuestionResponse
  ) => {
    const previousResponse = responsesByQuestionId[questionId];
    setResponsesByQuestionId(prev => ({...prev, [questionId]: response}));

    queueResponseWrite(questionId, response.responseData).catch(() => {
      // Already recorded as a user-facing error in useQuizAttempt. Only
      // roll back if nothing newer has been picked since this write
      // started - a later choice landing after this failure must stand.
      setResponsesByQuestionId(prev => {
        if (prev[questionId] !== response) {
          return prev;
        }
        const next = {...prev};
        if (previousResponse === undefined) {
          delete next[questionId];
        } else {
          next[questionId] = previousResponse;
        }
        return next;
      });
    });
  };

  const handleSelectChoice = (questionId: number, choiceId: string) =>
    saveChoiceResponse(questionId, {
      questionType: 'MultipleChoiceQuestion',
      responseData: {selectedChoiceId: choiceId},
    });

  const handleToggleChoice = (questionId: number, choiceId: string) => {
    const previous = responsesByQuestionId[questionId];
    const selectedChoiceIds =
      (previous &&
        isMultipleSelectResponse(previous) &&
        previous.responseData.selectedChoiceIds) ||
      [];
    saveChoiceResponse(questionId, {
      questionType: 'MultipleSelectQuestion',
      responseData: {
        selectedChoiceIds: selectedChoiceIds.includes(choiceId)
          ? selectedChoiceIds.filter(id => id !== choiceId)
          : [...selectedChoiceIds, choiceId],
      },
    });
  };

  // Unlike a choice, a failed save keeps the text: rolling back would
  // erase what the student typed.
  const saveAnswerText = (questionId: number, answerText: string) => {
    clearTimeout(answerAutosaveTimersRef.current[questionId]);
    delete answerAutosaveTimersRef.current[questionId];
    queueResponseWrite(questionId, {answerText})
      .then(() => {
        // A newer edit made while this was in flight is still unsaved.
        if (unsavedAnswerTextsRef.current[questionId] === answerText) {
          delete unsavedAnswerTextsRef.current[questionId];
        }
      })
      .catch(() => {
        // Already recorded as a user-facing error in useQuizAttempt.
      });
  };

  // Debounced - saves after typing pauses, not every keystroke.
  const handleChangeAnswerText = (questionId: number, answerText: string) => {
    setResponsesByQuestionId(prev => ({
      ...prev,
      [questionId]: {
        questionType: 'FreeResponseQuestion',
        responseData: {answerText},
      },
    }));
    unsavedAnswerTextsRef.current[questionId] = answerText;
    clearTimeout(answerAutosaveTimersRef.current[questionId]);
    answerAutosaveTimersRef.current[questionId] = setTimeout(
      () => saveAnswerText(questionId, answerText),
      ANSWER_AUTOSAVE_DELAY_MS
    );
  };

  // Do not rollback state update on failed save -- submit resends pairs.
  const handleChangePairs = (questionId: number, pairs: MatchPairs) => {
    const responseData = {pairs};
    setResponsesByQuestionId(prev => ({
      ...prev,
      [questionId]: {questionType: 'MatchQuestion', responseData},
    }));
    queueResponseWrite(questionId, responseData).catch(() => {
      // Already recorded as a user-facing error in useQuizAttempt.
    });
  };

  const handleBlurAnswerText = (questionId: number) => {
    const unsavedText = unsavedAnswerTextsRef.current[questionId];
    if (unsavedText !== undefined) {
      saveAnswerText(questionId, unsavedText);
    }
  };

  const handleNext = async () => {
    if (currentPageNumber >= totalPages) {
      if (isSubmittingRef.current) {
        return;
      }
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      try {
        // Submit sends every answer itself, so unsent autosaves are dropped.
        cancelAnswerAutosaves();
        // Every answer must reach the server before it locks the attempt -
        // otherwise a still-in-flight write loses the race and is recorded
        // as skipped.
        await Promise.allSettled(
          Object.values(pendingWritesByQuestionIdRef.current)
        );
        await handleFinishAttempt();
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
            onSelectChoice={choiceId =>
              handleSelectChoice(question.id, choiceId)
            }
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
              handleChangeAnswerText(question.id, answerText)
            }
            onBlur={() => handleBlurAnswerText(question.id)}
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
            onToggleChoice={choiceId =>
              handleToggleChoice(question.id, choiceId)
            }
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
            onChangePairs={pairs => handleChangePairs(question.id, pairs)}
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
        ) : isStandalone ? (
          // Reachable via /levels/:id, which levelbuilder uses to preview
          // a level outside any unit.
          <Typography variant="body2">
            Quiz attempts are not allowed on a standalone level.
          </Typography>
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

export interface QuizAttemptWorkspaceProps extends QuizAttemptDisplayProps {
  levelId: number;
  appName: AppName;
  // Attempt tracking only applies inside a unit.
  unitId: number | undefined;
}

// Runs QuizAttemptLayout against the server: the student's stored attempt,
// progress reporting and level navigation.
const QuizAttemptWorkspace: React.FunctionComponent<
  QuizAttemptWorkspaceProps
> = ({appName, levelId, unitId, ...displayProps}) => {
  const dispatch = useAppDispatch();
  const attemptState = useQuizAttempt({
    levelId,
    unitId,
    userId: displayProps.viewAsUserId,
  });
  const hasNextLevel = useAppSelector(
    state => nextLevelId(state) !== undefined
  );
  // The finish-time success report, so Next level can wait for it.
  const pendingReportRef = useRef<Promise<unknown>>(Promise.resolve());
  // Quiz views stay mounted across same-lab navigation, so a begin/finish
  // request can resolve after a different level is already current.
  // Gate progress reporting on this level instead.
  const currentLevelKeyRef = useRef(levelId);
  useEffect(() => {
    currentLevelKeyRef.current = levelId;
  }, [levelId]);

  const handleAttemptBegun = () => {
    if (currentLevelKeyRef.current === levelId) {
      dispatch(sendStartedReportIfNotStarted(appName));
    }
  };

  // Targets the level the attempt was for, not whichever quiz is current
  // by the time the finish request resolves.
  const handleAttemptFinished = () => {
    pendingReportRef.current = Promise.resolve(
      dispatch(sendSuccessReportForLevel(levelId.toString(), appName))
    );
  };

  const handleNextLevel = async () => {
    await pendingReportRef.current;
    dispatch(navigateToNextLevelOrFinish());
  };

  return (
    <QuizAttemptLayout
      {...displayProps}
      {...attemptState}
      isStandalone={!unitId}
      hasNextLevel={hasNextLevel}
      onNextLevel={handleNextLevel}
      onAttemptBegun={handleAttemptBegun}
      onAttemptFinished={handleAttemptFinished}
    />
  );
};

export default QuizAttemptWorkspace;
