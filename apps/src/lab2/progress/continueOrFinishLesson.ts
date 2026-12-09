import {AnyAction, ThunkAction, ThunkDispatch} from '@reduxjs/toolkit';

import {
  navigateToNextLevel,
  sendSuccessReport,
} from '@cdo/apps/code-studio/progressRedux';
import {nextLevelId} from '@cdo/apps/code-studio/progressReduxSelectors';
import {shareLab2Project} from '@cdo/apps/lab2/header/lab2HeaderShare';
import {LevelProperties} from '@cdo/apps/lab2/types';
import {RootState} from '@cdo/apps/types/redux';

const levelsWithPendingReport = new Set<string | null>();

/**
 * Handles all logic for continuing lesson progression, either to the next level or finishing the lesson.
 */
export default (): ThunkAction<void, RootState, undefined, AnyAction> =>
  (dispatch, getState) => {
    const levelProperties = getState().lab.levelProperties;
    if (!levelProperties) {
      // Level has not been set up yet.
      return;
    }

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
      const levelId = getState().progress.currentLevelId;
      // A repeat report would add the level's time to its recorded total again.
      if (!levelsWithPendingReport.has(levelId)) {
        reportThenNavigate(levelId, levelProperties, dispatch, getState);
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
    const levelProperties = getState().lab.levelProperties;
    if (!levelProperties) {
      return;
    }
    handleNavigation(levelProperties, dispatch, getState);
  };

async function reportThenNavigate(
  levelId: string | null,
  levelProperties: LevelProperties,
  dispatch: ThunkDispatch<RootState, undefined, AnyAction>,
  getState: () => RootState
) {
  levelsWithPendingReport.add(levelId);
  try {
    // Wait for the success report to complete before handling navigation,
    // as navigation could cause a page reload (either switching to a non-lab2 level
    // or redirecting to a finish URL).
    await dispatch(sendSuccessReport(levelProperties.appName));
    // Navigation goes to the level after the current one. If the user has left
    // this level since they pressed Continue, that would skip the level they
    // are on.
    if (getState().progress.currentLevelId === levelId) {
      handleNavigation(levelProperties, dispatch, getState);
    }
  } finally {
    levelsWithPendingReport.delete(levelId);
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
