import {Theme, useTheme} from '@code-dot-org/component-library/common/contexts';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {ToastAnnouncer} from '@code-dot-org/component-library/toast';
import {ButtonProps as MuiButtonProps} from '@mui/material';
import classNames from 'classnames';
import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';

import {
  getCurrentLevel,
  getLessonCount,
  getNextLevel,
  getParentLevel,
  levelById,
} from '@cdo/apps/code-studio/progressReduxSelectors';
import {queryParams} from '@cdo/apps/code-studio/utils';
import lab2I18n from '@cdo/apps/lab2/locale';
import continueOrFinishLesson from '@cdo/apps/lab2/progress/continueOrFinishLesson';
import {isPredictResponseSubmitted} from '@cdo/apps/lab2/redux/predictLevelRedux';
import {LevelProperties} from '@cdo/apps/lab2/types';
import {ButtonColor} from '@cdo/apps/lab2/views/components/buttonColor';
import EnhancedSafeMarkdown from '@cdo/apps/templates/EnhancedSafeMarkdown';
import {commonI18n} from '@cdo/apps/types/locale';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';
import {LevelStatus} from '@cdo/generated-scripts/sharedConstants';

import TextToSpeech from '../TextToSpeech';

import ContinueButton from './ContinueButton';
import {ExternalNavigationContext} from './ExternalNavigationContext';
import {resourcePanelNavigationButtonElementId} from './ResourcePanel/constants';
import SubmitButton from './SubmitButton';

import moduleStyles from './instructions.module.scss';

interface NavigationAreaProps {
  levelProperties: LevelProperties;
  handleInstructionsTextClick?: (id: string) => void;
  /** While true, clickable text is plain text: it cannot be clicked or
      reached with the keyboard. */
  clickableTextDisabled?: boolean;
  isRunning: boolean;
  hasRun: boolean;
  hasEdited: boolean;
  requireRun?: boolean;
  validationTooltip?: string;
  hideContinueIfDisabled?: boolean;
  /** Continue's color; the last level's outlined Finish keeps its own
      look. */
  continueButtonColor?: ButtonColor;
  /** Continue's size. */
  continueButtonSize?: MuiButtonProps['size'];
  /** The level's checklist is all done, or not yet; unset without one. */
  objectivesDone?: boolean;
  className?: string;
  markdownClassName?: string;
  overrideTheme?: Theme;
  styleAsBubble?: boolean;
  /**
   * How to render the text of this navigation area. By default we render it
   * with the 'full' text. So, 'Continue to Level 3', etc.
   *
   * 'simple': Renders with 'simpler' text (Continue, Finish, etc)
   */
  textVariant?: 'simple';
}

/**
 * Displays the feedback message and the Continue/Finish or Submit button.
 */
const NavigationArea: React.FC<NavigationAreaProps> = ({
  levelProperties,
  isRunning,
  hasRun,
  hasEdited,
  requireRun,
  validationTooltip,
  handleInstructionsTextClick,
  clickableTextDisabled,
  hideContinueIfDisabled,
  continueButtonColor,
  continueButtonSize = 'small',
  objectivesDone,
  className,
  markdownClassName,
  overrideTheme,
  styleAsBubble = false,
  textVariant,
}) => {
  const {
    id,
    appName,
    predictSettings,
    useSecondaryFinishButton,
    submittable,
    disableEditRunForSubmission,
    offerBrowserTts,
  } = levelProperties;
  // A host's overrides for Continue, each applied over the lab's own value
  // only when set.
  const externalNavigation = useContext(ExternalNavigationContext);
  const dispatch = useAppDispatch();
  const handleContinue = useCallback(() => {
    if (externalNavigation?.onContinue) {
      externalNavigation.onContinue();
    } else {
      dispatch(continueOrFinishLesson());
    }
  }, [externalNavigation, dispatch]);
  const hasValidationConditions = useAppSelector(
    state => state.lab.validationState?.hasConditions
  );
  const validationMessage = useAppSelector(
    state => state.lab.validationState?.message
  );
  const validationIndex = useAppSelector(
    state => state.lab.validationState?.index
  );
  const validationSatisfied = useAppSelector(
    state => state.lab.validationState?.satisfied
  );
  // Determine what level is next in the progression
  const lessonHasNextLevel = useAppSelector(
    state => getNextLevel(state)?.id !== undefined
  );
  const hasNextLevel = externalNavigation?.hasNextLevel ?? lessonHasNextLevel;

  // Determine lesson count. We don't want to say 'Finish Lesson' if the unit
  // only has one lesson. It's just 'Finish'!
  const lessonCount = useAppSelector(state => getLessonCount(state));

  // Construct the button text.
  // For when we would go to another level, say 'Continue to Level {x}'
  // For when we would actually just go back to the same level (parent for a sublevel) just say 'Continue'
  // For when we are already at the end of a lesson, say 'Finish Lesson'
  const text = useAppSelector(state => {
    // If there's no level after this one, print 'Finish Lesson' or 'Finish'
    // depending on if there is another lesson in the unit. Reads the
    // lesson's own record: a host supplies its own label instead.
    if (!lessonHasNextLevel) {
      return lessonCount > 1 ? commonI18n.finishLesson() : commonI18n.finish();
    }
    const nextLevel = getNextLevel(state);
    const parentLevel = getParentLevel(state);
    // Just say 'Continue' if we're going back to the parent.
    if (parentLevel && nextLevel.id === parentLevel.id) {
      return commonI18n.continue();
    }
    let nextLevelNumber = nextLevel.levelNumber;
    if (nextLevel.parentLevelId) {
      const nextLevelParent = levelById(
        state.progress,
        state.progress.currentLessonId,
        nextLevel.parentLevelId
      );
      // If the next level parent can't be found for some reason, just 'Continue'.
      if (!nextLevelParent) {
        return commonI18n.continue();
      }
      nextLevelNumber = nextLevelParent.levelNumber;
    }
    return commonI18n.continueToLevel({level: nextLevelNumber});
  });

  // This supplies "simpler" text for the 'simple' text variant of the buttons
  const simpleText = hasNextLevel ? commonI18n.continue() : commonI18n.finish();
  const buttonText = externalNavigation
    ? externalNavigation.label ?? simpleText
    : textVariant === 'simple'
    ? simpleText
    : text;

  const predictResponseSubmitted = useAppSelector(isPredictResponseSubmitted);
  const isPredictLevel = predictSettings?.isPredictLevel;
  const isAiTutorVersion = useAppSelector(
    state => state.lab2Project.viewingAiTutorVersion
  );
  const showSecondaryFinishButton =
    useSecondaryFinishButton ||
    (queryParams('use-secondary-finish-button') === 'true' && !hasNextLevel);
  const feedbackMessage =
    showSecondaryFinishButton &&
    queryParams('show-secondary-finish-button-question') === 'true'
      ? commonI18n.finishMessage()
      : validationMessage;

  const showTts = offerBrowserTts || queryParams('show-tts') === 'true';
  const hasSubmitted = useAppSelector(
    state => getCurrentLevel(state)?.status === LevelStatus.submitted
  );
  const lessonCompletedBefore = useAppSelector(
    state => getCurrentLevel(state)?.status === LevelStatus.perfect
  );
  const hasContinued = externalNavigation
    ? externalNavigation.completedBefore ?? false
    : lessonCompletedBefore;

  // The secondary finish button avoids a reappearance animation by not using
  // the unique index.
  const useMessageIndex = showSecondaryFinishButton
    ? undefined
    : validationIndex;

  const [variant, color] =
    showSecondaryFinishButton && !hasNextLevel
      ? (['outlined', 'secondary'] as const)
      : (['contained', 'primary'] as const);
  const buttonColor = variant === 'contained' ? continueButtonColor : undefined;

  const endIcon = useMemo(
    () =>
      hasNextLevel ? (
        <FontAwesomeV6Icon iconName="arrow-right" iconStyle="solid" />
      ) : undefined,
    [hasNextLevel]
  );

  const feedbackRef = useRef<HTMLDivElement>(null);
  const {theme: defaultTheme} = useTheme();

  useEffect(() => {
    // Focus on the feedback message when it first becomes present and the program is not running.
    // This ensures it will be read by screen readers.
    // It's ok to focus after each run switch, as the message will also reappear when the user re-runs
    // the program.
    if (validationMessage && !isRunning) {
      feedbackRef.current?.focus();
    }
  }, [validationMessage, isRunning]);

  // Determines if the submit button should be enabled and what tooltip to show if any.
  const [submitEnabled, submitTooltip] = useMemo(() => {
    if (!submittable) {
      return [false, undefined];
    }
    if (hasSubmitted) {
      return [true, undefined];
    }
    if (hasValidationConditions && !validationSatisfied) {
      return [false, lab2I18n.toSubmitValidate()];
    }
    if (disableEditRunForSubmission || (hasRun && hasEdited)) {
      return [true, undefined];
    }
    const key = hasEdited ? 'Run' : hasRun ? 'Edit' : 'EditRun';
    return [false, lab2I18n[`toSubmit${key}`]()];
  }, [
    submittable,
    hasSubmitted,
    hasValidationConditions,
    validationSatisfied,
    disableEditRunForSubmission,
    hasRun,
    hasEdited,
  ]);

  // The lab's own rules on Continue: whether it is allowed, and what to
  // tell the student if not.
  const [labCanContinue, labTooltip] = useMemo(() => {
    let action:
      | 'Validate'
      | 'SubmitPrediction'
      | 'Run'
      | 'Edit'
      | 'AiTutorVersion'
      | 'Objectives'
      | undefined;
    let canContinue: boolean = true;
    if (isPredictLevel) {
      action = 'SubmitPrediction';
      canContinue = predictResponseSubmitted;
    } else if (objectivesDone === false) {
      action = 'Objectives';
      canContinue = false;
    } else if (hasValidationConditions) {
      action = 'Validate';
      canContinue = validationSatisfied;
    } else if (isAiTutorVersion) {
      action = 'AiTutorVersion';
      canContinue = false;
    } else if (!hasContinued) {
      // If the user has not already continued, gate continue on run or edit if
      // those flag(s) are set.
      if (requireRun) {
        action = 'Run';
        canContinue = hasRun;
      } else if (levelProperties.requireEditToContinue) {
        action = 'Edit';
        canContinue = hasEdited;
      }
    }
    if (action === 'Validate' && validationTooltip) {
      return [canContinue, validationTooltip] as const;
    }
    const key = action
      ? (`to${hasNextLevel ? 'Continue' : 'Finish'}${action}` as const)
      : undefined;
    return [canContinue, key ? lab2I18n[key]() : undefined] as const;
  }, [
    isPredictLevel,
    hasValidationConditions,
    validationTooltip,
    isAiTutorVersion,
    objectivesDone,
    hasContinued,
    hasNextLevel,
    predictResponseSubmitted,
    validationSatisfied,
    requireRun,
    levelProperties.requireEditToContinue,
    hasRun,
    hasEdited,
  ]);
  // Determines if the continue/finish button should be enabled and what
  // tooltip to show if any: the host's word when it gives one, else the lab's.
  const [continueEnabled, continueTooltip] = useMemo(() => {
    if (submittable) {
      return [false, undefined] as const;
    }
    if (externalNavigation?.enabled !== undefined) {
      return [externalNavigation.enabled, externalNavigation.tooltip] as const;
    }
    return [labCanContinue, labTooltip] as const;
  }, [submittable, externalNavigation, labCanContinue, labTooltip]);

  // Only a finished checklist is announced, both when it is completed and
  // when its level is opened.
  const readyMessage =
    objectivesDone && continueEnabled
      ? `Level complete! The ${buttonText} button is ready.`
      : null;
  // Outside the keyed content and rendered when the rest is not, so the
  // region stays mounted.
  const readyAnnouncer = (
    <ToastAnnouncer message={readyMessage} announcementId={id} />
  );

  // If we can't show the continue button or the feedback message and the level is not submittable, don't render anything to avoid displaying a blank space.
  if (
    !submittable &&
    hideContinueIfDisabled &&
    !continueEnabled &&
    !feedbackMessage
  ) {
    return readyAnnouncer;
  }

  return (
    <>
      {readyAnnouncer}
      <div
        key={useMessageIndex + ' - ' + feedbackMessage}
        id="instructions-feedback"
        className={classNames(
          className,
          showSecondaryFinishButton && moduleStyles.feedbackBottom
        )}
      >
        <div
          id="instructions-feedback-message"
          className={classNames(styleAsBubble && moduleStyles.bubble)}
          data-theme={overrideTheme || defaultTheme}
        >
          {feedbackMessage && (
            <div ref={feedbackRef} tabIndex={-1}>
              <EnhancedSafeMarkdown
                markdown={feedbackMessage}
                className={classNames(
                  moduleStyles.markdownText,
                  markdownClassName
                )}
                handleInstructionsTextClick={handleInstructionsTextClick}
                clickableTextDisabled={clickableTextDisabled}
              />
            </div>
          )}
          <div id={resourcePanelNavigationButtonElementId}>
            {submittable ? (
              <SubmitButton
                levelId={id}
                appName={appName}
                className={moduleStyles.buttonInstruction}
                enabled={submitEnabled}
                tooltipMessage={submitTooltip}
              />
            ) : externalNavigation?.callout ? (
              <div className={moduleStyles.externalPromptBox}>
                <strong>{externalNavigation.callout.heading}</strong>
                <span>{externalNavigation.callout.body}</span>
                <ContinueButton
                  disabled={!continueEnabled}
                  variant={variant}
                  color={color}
                  buttonColor={buttonColor}
                  size={continueButtonSize}
                  endIcon={externalNavigation.endIcon ?? endIcon}
                  tooltipMessage={continueTooltip}
                  hideIfDisabled={hideContinueIfDisabled}
                  onContinue={handleContinue}
                >
                  {buttonText}
                </ContinueButton>
              </div>
            ) : (
              <ContinueButton
                disabled={!continueEnabled}
                variant={variant}
                color={color}
                buttonColor={buttonColor}
                size={continueButtonSize}
                endIcon={externalNavigation?.endIcon ?? endIcon}
                tooltipMessage={continueTooltip}
                hideIfDisabled={hideContinueIfDisabled}
                onContinue={handleContinue}
              >
                {buttonText}
              </ContinueButton>
            )}
          </div>
          {showTts && feedbackMessage && !hideContinueIfDisabled && (
            <div className={moduleStyles.ttsContainer}>
              <TextToSpeech text={feedbackMessage} />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default NavigationArea;
