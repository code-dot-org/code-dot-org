import {Button as MuiButton, Typography as MuiTypography} from '@mui/material';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import Lab2ProgressTimer from '@cdo/apps/lab2/utils/Lab2ProgressTimer';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';

import {
  firstProjectStepId,
  sendAdaptiveEvent,
  sendFinalProjectClicked,
  stepProperties,
} from '../../metricsHelpers';
import {
  Answer,
  Progress,
  questionIndexToResume,
  StepAnswers,
  totalTimeSpent,
  studentWorkSteps,
  visibleSteps,
} from '../../progress';
import {Checkpoint, Step} from '../../types';
import AdaptiveHeader from '../AdaptiveHeader';
import AdaptiveTabBar from '../AdaptiveTabBar';
import {checkpointStepFromUrl, updateUrl} from '../checkpointUrl';
import {getSkillProgress} from '../map/groupProgress';
import {usePathwayContext} from '../PathwayContext';

import CongratsStep from './CongratsStep';
import LevelStep from './LevelStep';
import MarkdownStep from './MarkdownStep';
import PanelsStep from './PanelsStep';
import QuestionsStep from './QuestionsStep';
import ReviewStep from './ReviewStep';
import StatsStep from './StatsStep';
import VideoStep from './VideoStep';

import styles from './stepPlayer.module.scss';
import shared from '../shared.module.scss';

const NO_ANSWERS: StepAnswers = {};

interface StepPlayerProps {
  checkpoint: Checkpoint;
  /** Label for the last step's button. */
  finishLabel?: string;
  /** The header's title in place of the checkpoint's and step's. */
  headerTitle?: string;
  /** Step ID to jump to on mount (from URL param). Falls back to step 0. */
  initialStepId?: string;
  onStartStep: (step: Step) => void;
  onCompleteStep: (step: Step, timeMs: number) => void;
  onLeaveStep: (step: Step, timeMs: number) => void;
  onSaveAnswers: (
    step: Step,
    questionId: number,
    answers: Answer[],
    timeMs: number
  ) => void;
  onExit: () => void;
  onFinish: () => void;
  /** Leaves for the final project; the header offers it when given. */
  onFinishPathway?: () => void;
  /** Keeps the header's I'm finished disabled, with this as the reason. */
  finishDisabledReason?: string;
  /** Active top-level tab; shows the My project / Practice skills switcher. */
  activeTab?: 'map' | 'project';
  onTabChange?: (tab: 'map' | 'project') => void;
  /** Student's project name; shown in the tab label in place of "My project". */
  projectName?: string;
}

/** The progress with one question's answers replaced, before the store reports them. */
function withAnswers(
  progress: Progress,
  stepId: string,
  questionId: number,
  answers: Answer[]
): Progress {
  const entry = progress.steps[stepId];
  return {
    steps: {
      ...progress.steps,
      [stepId]: {
        ...(entry ?? {timeSpent: 0}),
        answers: {...entry?.answers, [questionId]: answers},
      },
    },
  };
}

/**
 * Index of step to play; -1 if none.
 */
function indexAtOrAfter(checkpoint: Checkpoint, steps: Step[], stepId: string) {
  const exact = steps.findIndex(s => s.id === stepId);
  if (exact >= 0) return exact;
  const order = checkpoint.steps.map(s => s.id);
  const from = order.indexOf(stepId);
  return steps.findIndex(s => order.indexOf(s.id) >= from);
}

/**
 * Plays a checkpoint's visible steps in order, then reports the checkpoint
 * finished. A step behind a showIf appears once its answer is in, so the
 * current step is tracked by id rather than position. A teacher viewing a
 * student is only shown interactive steps (e.g. no panel or video steps).
 */
const StepPlayer: React.FunctionComponent<StepPlayerProps> = ({
  checkpoint,
  finishLabel = 'Complete checkpoint',
  headerTitle,
  initialStepId,
  onStartStep,
  onCompleteStep,
  onLeaveStep,
  onSaveAnswers,
  onExit,
  onFinish,
  onFinishPathway,
  finishDisabledReason,
  activeTab,
  onTabChange,
  projectName,
}) => {
  const {pathway, progress, statusMap, isViewingStudent} = usePathwayContext();
  const playableSteps = isViewingStudent ? studentWorkSteps : visibleSteps;
  const steps = useMemo(
    () => playableSteps(checkpoint, progress),
    [playableSteps, checkpoint, progress]
  );
  const [currentStepId, setCurrentStepId] = useState(
    () => initialStepId ?? checkpoint.steps[0].id
  );
  // A teacher resuming at a skipped step lands on the next one shown.
  const currentStepIndex = Math.max(
    0,
    isViewingStudent
      ? indexAtOrAfter(checkpoint, steps, currentStepId)
      : steps.findIndex(s => s.id === currentStepId)
  );
  const step = steps[currentStepIndex];
  const last = currentStepIndex === steps.length - 1;
  const continueLabel = last ? finishLabel : 'Continue';
  // Answers saved this render, so advancing right after a save sees the
  // steps that answer reveals before the next render does.
  const latestProgress = useRef(progress);
  latestProgress.current = progress;

  // Lab2IdleTimer, mounted above every Lab2 lab, keeps this clock's idle time.
  const takeElapsed = useCallback(() => {
    const clock = Lab2ProgressTimer.getInstance();
    const elapsed = clock.getTimeSinceLastMilestone();
    clock.resetMilestoneTimer();
    return elapsed;
  }, []);

  useEffect(() => {
    updateUrl(checkpoint.id, step.id);
  }, [checkpoint.id, step.id]);

  useEffect(() => {
    const handler = () => {
      const {checkpointId, stepId} = checkpointStepFromUrl();
      if (checkpointId !== checkpoint.id || !stepId) return;
      if (steps.some(s => s.id === stepId)) setCurrentStepId(stepId);
    };
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  }, [checkpoint.id, steps]);

  useEffect(() => {
    takeElapsed(); // Restarts the clock for this step.
    onStartStep(step);
    sendAdaptiveEvent(
      EVENTS.ADAPTIVE_STEP_STARTED,
      stepProperties(checkpoint, step),
      step.kind
    );
  }, [checkpoint, step, onStartStep, takeElapsed]);

  const leave = (then: () => void) => {
    onLeaveStep(step, takeElapsed());
    then();
  };

  const advance = () => {
    const wasComplete = progress.steps[step.id]?.status === 'complete';
    onCompleteStep(step, takeElapsed());
    sendAdaptiveEvent(
      EVENTS.ADAPTIVE_STEP_COMPLETED,
      stepProperties(checkpoint, step),
      step.kind
    );
    if (!wasComplete && step.id === firstProjectStepId(pathway))
      sendAdaptiveEvent(
        EVENTS.ADAPTIVE_FIRST_PROMPT_SUBMITTED,
        stepProperties(checkpoint, step)
      );
    // Read visible steps from the ref, not the `steps` memo: an answer saved
    // in this same click can decide which step plays next, and the memo
    // lags until progress updates on the next render.
    const visibleStepsFromLatestProgress = playableSteps(
      checkpoint,
      latestProgress.current
    );
    const activeStepIndex = visibleStepsFromLatestProgress.findIndex(
      s => s.id === step.id
    );
    if (
      activeStepIndex < 0 ||
      activeStepIndex === visibleStepsFromLatestProgress.length - 1
    )
      onFinish();
    else
      setCurrentStepId(visibleStepsFromLatestProgress[activeStepIndex + 1].id);
  };

  const saveAnswers = (questionId: number, list: Answer[]) => {
    // Keep a copy of progress with these answers applied: they can decide
    // which step plays next, and the context's progress will not have them
    // until the next render.
    latestProgress.current = withAnswers(
      latestProgress.current,
      step.id,
      questionId,
      list
    );
    onSaveAnswers(step, questionId, list, takeElapsed());
    sendAnswerEvents(questionId, list);
  };

  const sendAnswerEvents = (questionId: number, list: Answer[]) => {
    if (step.kind !== 'questions') return;
    const question = step.questions.find(q => q.id === questionId);
    const answer = list.at(-1);
    if (!question || !answer) return;
    const base = {...stepProperties(checkpoint, step), questionId};
    if (question.type === 'MultipleChoiceQuestion') {
      sendAdaptiveEvent(EVENTS.ADAPTIVE_MULTIPLE_CHOICE_QUESTION_ANSWERED, {
        ...base,
        questionName: question.questionName,
        choiceId: answer.answerId,
        isCorrect: answer.isCorrect,
        attemptNumber: list.length,
      });
    } else if (question.type === 'scale') {
      sendAdaptiveEvent(EVENTS.ADAPTIVE_SCALE_QUESTION_ANSWERED, {
        ...base,
        value: answer.value,
        min: question.min,
        max: question.max,
        start: question.start ?? 'none',
      });
    } else {
      sendAdaptiveEvent(EVENTS.ADAPTIVE_FREE_RESPONSE_ANSWERED, {
        ...base,
        length: answer.text?.length ?? 0,
      });
    }
  };

  const renderStep = (step: Step) => {
    switch (step.kind) {
      case 'panels':
        return <PanelsStep key={step.id} step={step} onComplete={advance} />;
      case 'level':
        return (
          <LevelStep
            key={step.id}
            step={step}
            continueLabel={continueLabel}
            onComplete={advance}
          />
        );
      case 'questions':
        return (
          <QuestionsStep
            key={step.id}
            step={step}
            answers={progress.steps[step.id]?.answers ?? NO_ANSWERS}
            initialIndex={
              isViewingStudent
                ? 0
                : questionIndexToResume(step, progress.steps[step.id])
            }
            onSaveAnswers={saveAnswers}
            onComplete={advance}
          />
        );
      case 'review':
        return (
          <ReviewStep
            key={step.id}
            step={step}
            onSaveAnswers={list => saveAnswers(step.questionId, list)}
            onComplete={advance}
          />
        );
      case 'markdown':
        return (
          <MarkdownStep
            key={step.id}
            step={step}
            continueLabel={continueLabel}
            onComplete={advance}
          />
        );
      case 'congrats':
        return <CongratsStep key={step.id} step={step} onComplete={advance} />;
      case 'stats':
        return (
          <StatsStep
            key={step.id}
            step={step}
            continueLabel={continueLabel}
            onComplete={advance}
          />
        );
      case 'video':
        return (
          <VideoStep
            key={step.id}
            step={step}
            continueLabel={continueLabel}
            onComplete={advance}
          />
        );
      default:
        // Other step kinds arrive in later changes.
        return (
          <div className={styles.stepFallback}>
            <MuiTypography variant="body3" className={shared.muted}>
              This step type ({(step as Step).kind}) is not available yet.
            </MuiTypography>
            <MuiButton variant="contained" onClick={advance}>
              {continueLabel}
            </MuiButton>
          </div>
        );
    }
  };

  return (
    <div className={styles.player}>
      <AdaptiveHeader
        title={headerTitle ?? `${checkpoint.title}: ${step.title}`}
        onViewSkillMap={() => {
          sendAdaptiveEvent(
            EVENTS.ADAPTIVE_SKILL_MAP_HEADER_BUTTON_CLICKED,
            {
              fromCheckpointId: checkpoint.id,
              fromStepId: step.id,
            },
            step.kind
          );
          leave(onExit);
        }}
        onFinish={
          onFinishPathway &&
          (() => {
            sendFinalProjectClicked('stepHeader', statusMap, {
              checkpoint,
              step,
            });
            leave(onFinishPathway);
          })
        }
        finishDisabledReason={finishDisabledReason}
      />
      {activeTab !== undefined && onTabChange && (
        <AdaptiveTabBar
          activeTab={activeTab}
          onTabChange={tab => leave(() => onTabChange(tab))}
          projectName={projectName}
          skills={getSkillProgress(pathway, statusMap)}
          timeSpentSeconds={totalTimeSpent(progress)}
        />
      )}
      <div className={styles.playerBody}>{renderStep(step)}</div>
    </div>
  );
};

export default StepPlayer;
