import {AnyAction, ThunkAction, ThunkDispatch} from '@reduxjs/toolkit';

import {
  navigateToNextLevel,
  sendSuccessReport,
} from '@cdo/apps/code-studio/progressRedux';
import {nextLevelId} from '@cdo/apps/code-studio/progressReduxSelectors';
import {shareLab2Project} from '@cdo/apps/lab2/header/lab2HeaderShare';
import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import {LevelProperties} from '@cdo/apps/lab2/types';
import {RootState} from '@cdo/apps/types/redux';

// Continue is accepted again after this long, in case the report never returns.
const repeatReportAfterMs = 5000;

const pendingReportSentAt = new Map<string | null, number>();

/**
 * Handles all logic for continuing lesson progression, either to the next level or finishing the lesson.
 */
export default (): ThunkAction<void, RootState, undefined, AnyAction> =>
  (dispatch, getState) => {
    const levelProperties = loadedLevelProperties(getState());
    if (!levelProperties) {
      return;
    }
    const levelId = getState().progress.currentLevelId;

    // If there are no validation conditions and the level is not submittable, predict, or bubble choice level,
    // go ahead and send a success report when we continue.
    // For validated levels, success reports are managed by the ProgressContainer and ProgressManager.
    // For submittable levels, success reports are handled by the submit button.
    // For predict levels, success reports are handled by clicking run after writing a prediction.
    // For bubble choice levels, we only record progress on sublevels.
    if (
      !getState().lab.validationState.hasConditions &&
      !levelProperties.submittable &&
      !levelProperties.predictSettings?.isPredictLevel &&
      levelProperties.appName !== 'bubble_choice'
    ) {
      const sentAt = pendingReportSentAt.get(levelId);
      // A repeat report would add the level's time to its recorded total again.
      if (sentAt === undefined || Date.now() - sentAt >= repeatReportAfterMs) {
        reportThenNavigate(levelId, levelProperties, dispatch, getState).catch(
          error =>
            Lab2Registry.getInstance()
              .getMetricsReporter()
              .logError('Error continuing from a level', error)
        );
      }
    } else {
      handleNavigation(levelProperties, dispatch, getState);
    }
  };

// The navigation half of continueOrFinishLesson, for a level that has
// already sent its own success report.
export const navigateToNextLevelOrFinish =
  (): ThunkAction<void, RootState, undefined, AnyAction> =>
  (dispatch, getState) => {
    const levelProperties = loadedLevelProperties(getState());
    if (!levelProperties) {
      return;
    }
    handleNavigation(levelProperties, dispatch, getState);
  };

// lab.levelProperties belongs to the previous level until the current level has loaded.
function loadedLevelProperties(state: RootState) {
  const {levelProperties} = state.lab;
  return String(levelProperties?.id) === state.progress.currentLevelId
    ? levelProperties
    : undefined;
}

async function reportThenNavigate(
  levelId: string | null,
  levelProperties: LevelProperties,
  dispatch: ThunkDispatch<RootState, undefined, AnyAction>,
  getState: () => RootState
) {
  const sentAt = Date.now();
  pendingReportSentAt.set(levelId, sentAt);
  try {
    // Wait for the success report to complete before handling navigation,
    // as navigation could cause a page reload (either switching to a non-lab2 level
    // or redirecting to a finish URL).
    await dispatch(sendSuccessReport(levelProperties.appName));
    // Navigating after the level changed would skip the level the student is on.
    if (getState().progress.currentLevelId === levelId) {
      handleNavigation(levelProperties, dispatch, getState);
    }
  } finally {
    // A later report for this level may have replaced this one.
    if (pendingReportSentAt.get(levelId) === sentAt) {
      pendingReportSentAt.delete(levelId);
    }
  }
}

function handleNavigation(
  levelProperties: LevelProperties,
  dispatch: ThunkDispatch<RootState, undefined, AnyAction>,
  getState: () => RootState
) {
  // If we are not at the last level, continue to the next level.
  if (nextLevelId(getState()) !== undefined) {
    dispatch(navigateToNextLevel());
    return;
  }

  const {finishUrl, finishDialog} = levelProperties;
  // If we have a finish URL, show the finish dialog if present, or redirect to the finish URL.
  if (finishUrl) {
    if (finishDialog) {
      shareLab2Project(finishDialog, finishUrl);
    } else {
      window.location.href = finishUrl;
    }
  }
}
