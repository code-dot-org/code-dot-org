// Plays a referenced level by mounting its lab's Lab2 view over the level's
// own project. useSources resolves the level's channel, which the server
// shares among levels naming the same project template, so a sandbox level
// and a project level differ only in what levelbuilder says about them.

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {Button as MuiButton, Typography as MuiTypography} from '@mui/material';
import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ChatHandle,
  ChatHostContext,
} from '@cdo/apps/aichat/host/ChatHostContext';
import useSources from '@cdo/apps/lab2/hooks/useSources';
import {resetProjectMetadata} from '@cdo/apps/lab2/redux/lab2ProjectRedux';
import {
  Lab2EntryPoint,
  LevelProperties,
  ProjectSources,
} from '@cdo/apps/lab2/types';
import {ExternalNavigationContext} from '@cdo/apps/lab2/views/components/Instructions/ExternalNavigationContext';
import Loading from '@cdo/apps/lab2/views/Loading';
import {useAppDispatch} from '@cdo/apps/util/reduxHooks';

import {lab2EntryPoints} from '../../../../lab2EntryPoints';
import {isAdaptiveAiAvailable} from '../../ai/access';
import {ADAPTIVE_MODELS} from '../../ai/models';
import {buildTutorContext} from '../../ai/tutorContext';
import {workAdapterFor} from '../../ai/validation/adapters';
import {chatThresholds} from '../../ai/validation/chatThresholds';
import {
  continueUnlockReason,
  latestValidation,
  workAttempts,
} from '../../progress/model';
import {projectInfoFromChannel} from '../../project/projectInfo';
import {LevelStep as LevelStepContent} from '../../types';
import {usePathwayContext} from '../PathwayContext';

import {useGenerateProject} from './useGenerateProject';
import {useStepInstructions} from './useStepInstructions';
import {useStepValidation} from './useStepValidation';

import styles from './stepPlayer.module.scss';
import shared from '../shared.module.scss';

// Only a level with neither project nor start sources falls back to this,
// and then the lab seeds its own default instead.
const EMPTY_SOURCES: ProjectSources = {source: ''};

interface LevelStepProps {
  step: LevelStepContent;
  continueLabel: string;
  onComplete: () => void;
}

/** A level step whose level the server resolved. */
type PlayableLevelStep = LevelStepContent & {levelProperties: LevelProperties};

const isPlayable = (step: LevelStepContent): step is PlayableLevelStep =>
  step.levelProperties !== undefined;

const LevelStep: React.FunctionComponent<LevelStepProps> = ({
  step,
  continueLabel,
  onComplete,
}) => {
  const View =
    step.levelProperties && lab2EntryPoints[step.levelProperties.appName]?.view;

  if (!isPlayable(step) || !View) {
    return (
      <div className={styles.stepFallback}>
        <MuiTypography variant="body3" className={shared.muted}>
          {step.levelProperties
            ? `No lab here can play '${step.levelProperties.appName}' levels.`
            : `Level '${step.level}' was not found, or does not run on Lab2.`}
        </MuiTypography>
        <MuiButton variant="contained" onClick={onComplete}>
          {continueLabel}
        </MuiButton>
      </div>
    );
  }

  return (
    <div className={styles.levelStep}>
      <LevelPlayer
        step={step}
        View={View}
        continueLabel={continueLabel}
        onComplete={onComplete}
      />
    </div>
  );
};

type LevelPlayerProps = LevelStepProps & {
  step: PlayableLevelStep;
  View: Lab2EntryPoint['view'];
};

/** The project template's start sources as the level carries them, if any. */
function templateStartSources(
  levelProperties: LevelProperties
): ProjectSources | undefined {
  const sources = levelProperties.templateSources;
  if (!sources) return undefined;
  return 'source' in sources ? sources : {source: sources};
}

/** Loads the level's project, then mounts the lab view over it. */
const LevelPlayer: React.FunctionComponent<LevelPlayerProps> = ({
  step,
  View,
  continueLabel,
  onComplete,
}) => {
  const {levelProperties} = step;
  // If the lab manages its own project via useSources, we don't need to
  // register the manager here.
  const managesOwnProject =
    !!lab2EntryPoints[levelProperties.appName]?.managesOwnProject;
  // We load the lab's project via useSources here for the work that happens
  // before the lab is mounted (generating instructions and project code);
  // only code generation writes back to the project. After the lab is up,
  // nothing here should write to the project, as the lab manages its own.
  const {
    currentSources,
    channel,
    projectManager,
    loadError,
    isLoading,
    isEditable,
    updateSources,
  } = useSources({
    levelProperties,
    defaultSources: EMPTY_SOURCES,
    registerProjectManager: !managesOwnProject,
  });

  const {
    pathway,
    checkpoint,
    statusMap,
    progress,
    isReadonly,
    saveGeneratedInstructions,
    recordValidation,
    aiContext,
    buildRequested,
    setBuildRequested,
  } = usePathwayContext();
  // Read on mount, before StepPlayer's start of this visit gives it a status.
  const [firstVisit] = useState(() => !progress.steps[step.id]?.status);
  // A review's build request is for the first project step with a prompt
  // after it, so this step takes it on mount and spends it.
  const [buildProject] = useState(
    () => !!step.project && !!step.projectPrompt && buildRequested
  );
  useEffect(() => {
    if (buildProject) setBuildRequested(false);
  }, [buildProject, setBuildRequested]);
  // Keyed on the project's strings, not the channel, which changes on every save.
  const {name: projectName, description: projectDescription} =
    projectInfoFromChannel(step.project ? channel : undefined);
  // A step with a project prompt rebuilds the owner's project from their
  // plan when they asked for that on the review step before it, before
  // anything else reads it. Opening it any other way loads what is there.
  // Unknown until loaded.
  const isProjectLoaded =
    !isLoading && currentSources !== undefined && !!channel && !!projectManager;
  const shouldGenerateProject =
    !step.project || !step.projectPrompt || !buildProject
      ? false
      : !isProjectLoaded
      ? undefined
      : isEditable;
  // Built over the template's start sources, not the project as it stands,
  // so a rebuild does not inherit the site it replaces.
  const templateSources = useMemo(
    () => templateStartSources(levelProperties),
    [levelProperties]
  );
  const {isResolved: projectReady} = useGenerateProject({
    shouldGenerate: shouldGenerateProject,
    pathway,
    checkpoint,
    step,
    progress,
    aichatContext: aiContext,
    sources: templateSources ?? currentSources,
    channel,
    projectManager,
    updateSources,
  });
  // Instructions: the step's own or the level's, or for a project step with
  // a prompt, generated around the student's project. The lab waits until
  // they are resolved, so it never mounts with text that is about to change.
  const generatedInstructions = progress.steps[step.id]?.generatedInstructions;
  const {instructions, isResolved: instructionsReady} = useStepInstructions({
    pathway,
    checkpoint,
    step,
    projectInfo: {name: projectName, description: projectDescription},
    sources: projectReady ? currentSources : undefined,
    authoredInstructions: step.instructions ?? levelProperties.longInstructions,
    generatedInstructions,
    saveGeneratedInstructions,
    aichatContext: aiContext,
  });
  // The lab's Continue button advances the step. A step whose work is
  // checked is locked until work passes, enough checks fail that the judge
  // may be at fault, or the chat reaches its reply limit, unless no judge
  // can run: the shell makes no AI calls, or the lab takes no part in
  // checking. Read-only views are never locked. Otherwise the lab's own
  // rules decide, so a checklist or edit requirement still holds.
  const entry = progress.steps[step.id];
  const unlockReason = continueUnlockReason(entry);
  const aiAvailable = isAdaptiveAiAvailable();
  const continueLocked =
    !isReadonly &&
    !!step.validation &&
    aiAvailable &&
    !!workAdapterFor(levelProperties.appName) &&
    unlockReason === undefined;
  const continueEnabled = !continueLocked;
  // Each build the student accepts is checked against the step's condition,
  // the verdict recorded on the step and told in the chat, through the
  // handle the lab's chat hands back. The chat's replies open Continue on
  // the reply limit alone.
  const [chat, setChat] = useState<ChatHandle>();
  const chatHost = useMemo(
    () => ({
      onChatReady: setChat,
      analyticsProperties: {
        pathwayId: pathway.id,
        checkpointId: checkpoint.id,
        stepId: step.id,
      },
    }),
    [pathway.id, checkpoint.id, step.id]
  );
  const latestValidationAttempt = latestValidation(entry);
  const checkedBuilds = workAttempts(entry).length;
  const recordStepValidation = useCallback(
    (attempt: Parameters<typeof recordValidation>[1]) =>
      recordValidation(step, attempt),
    [recordValidation, step]
  );
  useStepValidation({
    pathway,
    checkpoint,
    step,
    projectInfo: {name: projectName, description: projectDescription},
    instructions,
    // A failed regeneration shows authored text but leaves older generated text saved.
    instructionsTraceId:
      generatedInstructions?.instructions === instructions
        ? generatedInstructions?.traceId
        : undefined,
    aichatContext: aiContext,
    chat,
    recordValidation: recordStepValidation,
    progress: entry,
    continueAllowed: continueEnabled,
  });
  // Assemble the level properties to provide to the lab: the level's own, plus
  // adaptive-specific overrides: step-specific instructions, always hide share
  // and remix, spotlight the instructions on a first visit in place of the
  // lab's product tours and tutor welcome, and pathway-specific tutor context
  // that gets appended to the level system prompt.
  const viewProperties = useMemo<LevelProperties>(() => {
    const context = buildTutorContext({
      pathway,
      checkpoint,
      step,
      statusMap,
      project: step.project
        ? {name: projectName, description: projectDescription}
        : undefined,
      instructions,
      latestValidationAttempt,
      checkedBuilds,
      continueUnlocked: unlockReason,
      chatThresholds: chatThresholds(),
    });
    const own = levelProperties.levelSystemPrompt;
    return {
      // Default to pinning, but let the level override if needed.
      showInstructionsInAiTutor: true,
      ...levelProperties,
      hideShareAndRemix: true,
      hideNonInstructionTabs: true,
      spotlightInstructions: firstVisit,
      disableProductTours: true,
      disableAiTutorWelcome: true,
      longInstructions: instructions,
      levelSystemPrompt: own ? `${own}\n\n${context}` : context,
      // The tutor on the shell's own model, through the gateway; stock otherwise.
      ...(aiAvailable && {
        aiTutorModelParameters: {
          selectedModelId: ADAPTIVE_MODELS.STANDARD,
        },
      }),
    };
  }, [
    pathway,
    checkpoint,
    statusMap,
    step,
    levelProperties,
    projectName,
    projectDescription,
    instructions,
    latestValidationAttempt,
    checkedBuilds,
    unlockReason,
    firstVisit,
    aiAvailable,
  ]);

  const completedBefore = entry?.status === 'complete';
  const navigation = useMemo(
    () => ({
      label: continueLabel,
      // Override enabled if we've locked it or are read-only; otherwise defer to the lab.
      enabled: continueLocked ? false : isReadonly ? true : undefined,
      tooltip: continueLocked
        ? 'Continue unlocks once your work on this step meets its goal.'
        : undefined,
      completedBefore,
      // A step always leads on, to the next step or back to the map.
      hasNextLevel: true,
      endIcon: <FontAwesomeV6Icon iconName="arrow-right" iconStyle="solid" />,
      onContinue: onComplete,
      callout: undefined,
    }),
    [continueLabel, continueLocked, isReadonly, completedBefore, onComplete]
  );

  // Stands in for ProjectContainer's level-change reset, which steps bypass.
  const dispatch = useAppDispatch();
  useEffect(() => {
    dispatch(resetProjectMetadata());
  }, [dispatch]);

  if (loadError) {
    return (
      <div className={styles.stepFallback}>
        <MuiTypography variant="body3" className={shared.muted}>
          This level's project could not be loaded.
        </MuiTypography>
      </div>
    );
  }

  // A level with no sources at all falls back to our sentinel; the lab seeds
  // its own default in that case.
  const initialSources =
    currentSources === EMPTY_SOURCES ? undefined : currentSources;

  // A level that uses no project loads none; the lab seeds its own sources.
  const sourcesReady =
    levelProperties.usesProjects === false || currentSources !== undefined;
  const ready = sourcesReady && projectReady && instructionsReady;
  // The project and the instructions can each take a model call; say so
  // instead of "slow".
  const loadingText =
    sourcesReady && !(projectReady && instructionsReady)
      ? 'Preparing your workspace...'
      : undefined;
  return (
    <div className={styles.levelHost}>
      {ready ? (
        <ExternalNavigationContext.Provider value={navigation}>
          <ChatHostContext.Provider value={chatHost}>
            <Suspense fallback={<Loading isLoading />}>
              <View
                levelProperties={viewProperties}
                initialSources={initialSources}
                channel={channel}
              />
            </Suspense>
          </ChatHostContext.Provider>
        </ExternalNavigationContext.Provider>
      ) : (
        <Loading isLoading loadingText={loadingText} />
      )}
    </div>
  );
};

export default LevelStep;
