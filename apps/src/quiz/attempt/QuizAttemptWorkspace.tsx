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
import useQuizAttempt from './useQuizAttempt';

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
      {...attemptState}
      hasNextLevel={hasNextLevel}
      onNextLevel={handleNextLevel}
      onAttemptBegun={handleAttemptBegun}
      onAttemptFinished={handleAttemptFinished}
    />
  );
};

export default QuizAttemptWorkspace;
