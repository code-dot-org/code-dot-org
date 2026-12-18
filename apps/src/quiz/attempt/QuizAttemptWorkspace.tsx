import {Typography} from '@mui/material';
import React, {useEffect, useRef} from 'react';

import {
  sendStartedReportIfNotStarted,
  sendSuccessReportForLevel,
} from '@cdo/apps/code-studio/progressRedux';
import {nextLevelId} from '@cdo/apps/code-studio/progressReduxSelectors';
import {navigateToNextLevelOrFinish} from '@cdo/apps/lab2/progress/continueOrFinishLesson';
import {AppName} from '@cdo/apps/lab2/types';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';

import QuizAttemptLayout, {QuizAttemptDisplayProps} from './QuizAttemptLayout';
import {QuizQuestionResponseData} from './types';
import useQuizAttempt from './useQuizAttempt';
import useSavedQuizResponses from './useSavedQuizResponses';

import styles from './quiz-attempt-workspace.module.scss';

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
    userId: displayProps.viewAsUserId,
  });
  const {settleSaves, ...responseProps} = useSavedQuizResponses({
    attempt,
    submitQuestionResponse,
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

  const handleSubmit = async () => {
    await settleSaves();
    // Send the student's current answers with submit, so grading is based
    // on what they see on screen rather than whatever autosave last landed.
    const responseDataByQuestionId: Record<number, QuizQuestionResponseData> =
      {};
    for (const [id, response] of Object.entries(
      responseProps.responsesByQuestionId
    )) {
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

  const handleNextLevel = async () => {
    await pendingReportRef.current;
    dispatch(navigateToNextLevelOrFinish());
  };

  if (!unitId) {
    // Reachable via /levels/:id, which levelbuilder uses to preview
    // a level outside any unit.
    return (
      <div className={styles.attemptWorkspace}>
        <div className={styles.attemptBody}>
          <Typography variant="body2">
            Quiz attempts are not allowed on a standalone level.
          </Typography>
        </div>
      </div>
    );
  }

  return (
    <QuizAttemptLayout
      {...displayProps}
      {...responseProps}
      attempt={attempt}
      isLoading={isLoading}
      error={error}
      beginAttempt={beginAttempt}
      onSubmit={handleSubmit}
      hasNextLevel={hasNextLevel}
      onNextLevel={handleNextLevel}
      onAttemptBegun={handleAttemptBegun}
    />
  );
};

export default QuizAttemptWorkspace;
