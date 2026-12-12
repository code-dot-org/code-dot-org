// Pythonlab view
import {Codebridge} from '@codebridge/Codebridge';
import {useSource} from '@codebridge/hooks/useSource';
import {CodebridgeLevelProperties, ConfigType} from '@codebridge/types';
import {json} from '@codemirror/lang-json';
import {python} from '@codemirror/lang-python';
import {LanguageSupport} from '@codemirror/language';
import React, {useContext, useEffect, useMemo, useState} from 'react';

import {shouldShowAiTutor} from '@cdo/apps/aichat/helpers/aiChatAccess';
import {usePhoenixPrompt} from '@cdo/apps/aiTutor/phoenix/phoenixPromptClient';
import {renderTemplate} from '@cdo/apps/aiTutor/phoenix/promptTemplates';
import {sendStartedReportIfNotStarted} from '@cdo/apps/code-studio/progressRedux';
import {START_SOURCES} from '@cdo/apps/lab2/constants';
import useLifecycleNotifier from '@cdo/apps/lab2/hooks/useLifecycleNotifier';
import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import {ProgressManagerContext} from '@cdo/apps/lab2/progress/ProgressContainer';
import TestResultValidator from '@cdo/apps/lab2/progress/TestResultValidator';
import {getAppOptionsEditBlocks} from '@cdo/apps/lab2/projects/utils';
import {changeProjectType} from '@cdo/apps/lab2/redux/lab2ProjectReduxThunks';
import {submitPredictResponse} from '@cdo/apps/lab2/redux/predictLevelRedux';
import {setIsRunning, setIsValidating} from '@cdo/apps/lab2/redux/systemRedux';
import {LabProps, MultiFileSource, ProjectSources} from '@cdo/apps/lab2/types';
import {LifecycleEvent} from '@cdo/apps/lab2/utils/LifecycleNotifier';
import pythonlabI18n from '@cdo/apps/pythonlab/locale';
import {
  restartPyodideIfProgramIsRunning,
  sendInput,
} from '@cdo/apps/pythonlab/pyodideManager';
import {getStore} from '@cdo/apps/redux';
import {
  AppDispatch,
  useAppDispatch,
  useAppSelector,
} from '@cdo/apps/util/reduxHooks';

import CodebridgeRegistry from '../codebridge/CodebridgeRegistry';

import ProjectTypePicker from './components/ProjectTypePicker';
import {
  DEFAULT_PROJECT,
  STANDALONE_CONSOLE_PROJECT,
  STANDALONE_NEIGHBORHOOD_PROJECT,
  PYTHONLAB_EDITABLE_FILE_TYPES,
  PYTHONLAB_SUPPORTED_FILE_TYPES,
} from './constants';
import {AiTutorPythonLabContextHelper} from './helpers/aiTutorContextHelper';
import {
  ALL_PYTHONLAB_ANSWER_TYPES,
  generateAiTutorPrompt,
} from './helpers/aiTutorPromptGenerator';
import {
  PYTHONLAB_PHOENIX_PROMPT,
  pythonLabSystemPromptVariables,
} from './helpers/phoenixPromptVariables';
import {useAiTutorResponseSchemaSettings} from './hooks/useAiTutorResponseSchemaSettings';
import HorizontalLayout from './layout/HorizontalLayout';
import ShareView from './layout/ShareView';
import VerticalLayout from './layout/VerticalLayout';
import PythonValidationTracker from './progress/PythonValidationTracker';
import {handleRunClick, stopPythonCode} from './pyodideRunner';
import {pythonLabVideoFiles} from './pythonLabVideos';
import {AiTutorAnswerType} from './types';

import moduleStyles from './pythonlab-view.module.scss';

const aiTutorHelper = new AiTutorPythonLabContextHelper();

const pythonlabLangMapping: {[key: string]: LanguageSupport} = {
  py: python(),
  json: json(),
};

const standaloneStartSources: {[key: string]: ProjectSources} = {
  console: STANDALONE_CONSOLE_PROJECT,
  neighborhood: STANDALONE_NEIGHBORHOOD_PROJECT,
};

const defaultConfig: ConfigType = {
  languageMapping: pythonlabLangMapping,
  editableFileTypes: PYTHONLAB_EDITABLE_FILE_TYPES,
  supportedFileTypes: PYTHONLAB_SUPPORTED_FILE_TYPES,
  activeLayout: 'horizontal',
  layoutComponents: {
    horizontal: HorizontalLayout,
    vertical: VerticalLayout,
    share: ShareView,
    widget: HorizontalLayout,
  },
};

const PythonlabView: React.FunctionComponent<
  LabProps<CodebridgeLevelProperties, ProjectSources>
> = ({levelProperties, initialSources}) => {
  const [config, setConfig] = useState<ConfigType>(defaultConfig);
  const {startSources} = useSource(
    DEFAULT_PROJECT,
    levelProperties,
    initialSources
  );
  const sourceLevelId = useAppSelector(
    state => state.lab2Project.projectSourceLevelId
  );
  const validationFile = levelProperties.validationFile;
  const isPredictLevel = levelProperties.predictSettings?.isPredictLevel;
  const progressManager = useContext(ProgressManagerContext);
  const isStartMode = getAppOptionsEditBlocks() === START_SOURCES;
  const [showProjectPicker, setShowProjectPicker] = useState(false);

  const lastSavedLabConfig = useAppSelector(
    state => state.lab2Project.lastSavedLabConfig
  );
  const source = useAppSelector(
    state =>
      state.lab2Project.projectSources?.source as MultiFileSource | undefined
  );
  const labConfig = useAppSelector(
    state => state.lab2Project.projectSources?.labConfig
  );
  const miniAppName = useAppSelector(
    state => state.lab2Project.projectSources?.labConfig?.miniApp?.name
  );
  const hasRun = useAppSelector(state => state.lab2System.hasRun);
  const hasEdited = useAppSelector(state => state.lab2Project.hasEdited);
  const isAiTutorVersion = useAppSelector(
    state => state.lab2Project.viewingAiTutorVersion
  );
  const aiChatAccessLevel = useAppSelector(
    state => state.currentUser.aiChatAccessLevel
  );

  const hasSource = !!source;

  const hasAiTutorPromptSettings =
    (levelProperties.aiTutorPromptSettings?.answerTypes?.length ?? 0) > 0;
  const isAiTutorVisible = shouldShowAiTutor({
    appName: levelProperties.appName,
    isTutorLevel: levelProperties.aiTutorAvailable || hasAiTutorPromptSettings,
    aiChatAccessLevel: aiChatAccessLevel,
  });

  const dispatch = useAppDispatch();

  const currentProjectType = useMemo(() => {
    // The current project type is determined by the last saved lab config
    // if it exists, otherwise it is determined by the lab config provided by useSource.
    // The reason for this is the useSource lab config could be the lab config when viewing
    // a previous version of the project, and we want to use the lab config from their most recent
    // save. I.e., if the user is currently on a neighborhood project, but a previous version was console,
    // we want to show them the start sources for neighborhood.
    if (levelProperties.isProjectLevel) {
      const labConfigToUse = lastSavedLabConfig || labConfig;
      return (
        labConfigToUse?.standaloneSettings?.projectType ||
        labConfigToUse?.miniApp?.name ||
        'console'
      );
    }
    return undefined;
  }, [labConfig, lastSavedLabConfig, levelProperties.isProjectLevel]);

  const levelStartSources = useMemo(() => {
    // For new standalone project levels, we use the standalone start sources map to determine
    // the start sources, so we can show the user the start code for their chosen project type,
    // and not accidentally show them the project picker again.
    if (currentProjectType) {
      return standaloneStartSources[currentProjectType];
    } else {
      return startSources;
    }
  }, [currentProjectType, startSources]);

  const showProjectPickerModal =
    showProjectPicker ||
    (levelProperties.isProjectLevel &&
      !initialSources &&
      !labConfig?.standaloneSettings?.projectType) ||
    false;

  const projectPickerSettings = useMemo(() => {
    if (!levelProperties.isProjectLevel) {
      return undefined;
    }
    return {
      currentType:
        currentProjectType === 'neighborhood'
          ? pythonlabI18n.neighborhood()
          : pythonlabI18n.consoleOnly(),
      showProjectTypePicker: () => setShowProjectPicker(true),
    };
  }, [currentProjectType, levelProperties.isProjectLevel]);

  useEffect(() => {
    if (progressManager && levelProperties.appName === 'pythonlab') {
      progressManager.setValidator(
        new TestResultValidator(PythonValidationTracker.getInstance())
      );
    }
  }, [progressManager, levelProperties.appName]);

  const handleProjectTypeChange = (type: 'console' | 'neighborhood') => {
    const project = standaloneStartSources[type];
    dispatch(changeProjectType({newSources: project}));
    // Clear the console when switching project types.
    const consoleManager = CodebridgeRegistry.getInstance().getConsoleManager();
    consoleManager?.clearTerminalLines();
    setShowProjectPicker(false);
  };

  // Ensure any in-progress program is stopped when the level is switched.
  useLifecycleNotifier(
    LifecycleEvent.LevelLoadStarted,
    restartPyodideIfProgramIsRunning
  );

  // A run that spans the start or end of an AI Tutor review would save the
  // wrong code when it finishes, so stop it as the Stop button does.
  useEffect(() => {
    const {isRunning, isValidating} = getStore().getState().lab2System;
    if (isRunning || isValidating) {
      stopPythonCode();
      dispatch(setIsRunning(false));
      dispatch(setIsValidating(false));
    }
  }, [dispatch, isAiTutorVersion]);

  useEffect(() => {
    if (isAiTutorVisible) {
      aiTutorHelper.setAiTutorContext({
        source,
        miniAppName,
        miniAppVariant: levelProperties.miniAppVariant,
        validationFile,
        longInstructions: levelProperties.longInstructions,
        hasRun,
        hasEdited,
      });
    }
  }, [
    levelProperties.longInstructions,
    levelProperties.miniAppVariant,
    source,
    validationFile,
    miniAppName,
    isAiTutorVisible,
    hasRun,
    hasEdited,
  ]);

  const systemPrompt = useMemo(() => {
    const rawAnswerTypes = levelProperties.aiTutorPromptSettings?.answerTypes;
    const answerTypes: AiTutorAnswerType[] = Array.isArray(rawAnswerTypes)
      ? (rawAnswerTypes as AiTutorAnswerType[]).filter(type =>
          ALL_PYTHONLAB_ANSWER_TYPES.includes(type)
        )
      : ALL_PYTHONLAB_ANSWER_TYPES;
    return generateAiTutorPrompt(
      answerTypes,
      levelProperties.aiTutorPromptSettings?.answerTypeCustomizations as
        | Partial<Record<AiTutorAnswerType, string>>
        | undefined
    );
  }, [levelProperties.aiTutorPromptSettings]);

  const aiTutorResponseSchemaSettings = useAiTutorResponseSchemaSettings(
    source,
    levelProperties.widgetView
  );

  // With the use-phoenix-prompt experiment on, the system prompt and its video
  // section are rendered from the template stored in Phoenix.
  const phoenixPrompt = usePhoenixPrompt(PYTHONLAB_PHOENIX_PROMPT);
  const useJsonSchema = !!aiTutorResponseSchemaSettings?.jsonSchema;
  const phoenixSystemPrompt = useMemo(
    () =>
      phoenixPrompt &&
      renderTemplate(
        phoenixPrompt.systemPrompt,
        pythonLabSystemPromptVariables(
          levelProperties.aiTutorPromptSettings,
          pythonLabVideoFiles,
          useJsonSchema
        )
      ),
    [phoenixPrompt, levelProperties.aiTutorPromptSettings, useJsonSchema]
  );

  const onRun = async (
    runTests: boolean,
    dispatch: AppDispatch,
    source: MultiFileSource | undefined
  ) => {
    // Flush any pending saves if we have a project manager on run. The user will likely
    // run their code before navigating away from the page, so switching pages
    // will be faster if we flush save now.
    Lab2Registry.getInstance().getProjectManager()?.flushSave();
    // We don't send the validation file to the runner if we are in start mode,
    // as we want to use the validation from the sources instead.
    await handleRunClick(
      runTests,
      dispatch,
      source,
      progressManager,
      isStartMode ? undefined : validationFile
    );
    if (!isPredictLevel) {
      dispatch(sendStartedReportIfNotStarted(levelProperties.appName || ''));
    }
    dispatch(submitPredictResponse({appType: 'pythonlab'}));
  };

  return (
    <div className={moduleStyles.pythonlab}>
      {hasSource && sourceLevelId === levelProperties.id && (
        <Codebridge
          config={config}
          setConfig={setConfig}
          startSources={levelStartSources}
          onRun={onRun}
          onStop={stopPythonCode}
          sendConsoleInput={sendInput}
          levelProperties={levelProperties}
          projectPickerSettings={projectPickerSettings}
          hiddenContextCallback={aiTutorHelper.getHiddenContextCallback()}
          aiTutorChatButtonData={[]}
          aiTutorSystemPrompt={phoenixSystemPrompt ?? systemPrompt}
          aiTutorResponseSchemaSettings={aiTutorResponseSchemaSettings}
          tutorVideos={phoenixSystemPrompt ? undefined : pythonLabVideoFiles}
          enableUserAddedSelectionContext={isAiTutorVisible}
        />
      )}
      {showProjectPickerModal && (
        <ProjectTypePicker
          setProjectCallback={handleProjectTypeChange}
          currentProjectType={
            initialSources || labConfig?.standaloneSettings?.projectType
              ? currentProjectType
              : undefined
          }
          closeDialog={() => setShowProjectPicker(false)}
        />
      )}
    </div>
  );
};

export default PythonlabView;
