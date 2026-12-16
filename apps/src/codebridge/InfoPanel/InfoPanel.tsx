import React, {useMemo} from 'react';

import codebridgeI18n from '@cdo/apps/codebridge/locale';
import {getAppOptionsWidget2Id} from '@cdo/apps/lab2/projects/utils';
import {
  createNewFileThunk,
  saveFileThunk,
} from '@cdo/apps/lab2/redux/lab2ProjectReduxThunks';
import {
  setIsValidating,
  setHasValidated,
} from '@cdo/apps/lab2/redux/systemRedux';
import {MultiFileSource} from '@cdo/apps/lab2/types';
import ResourcePanel from '@cdo/apps/lab2/views/components/Instructions/ResourcePanel';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import {logUserLevelInteraction} from '@cdo/apps/userLevelInteractionsLogger/userLevelInteractionsApi';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';
import {UserLevelInteractions} from '@cdo/generated-scripts/sharedConstants';

import {sendLab2AnalyticsEvent} from '../../lab2/utils/analyticsReporterHelper';
import {useCodebridgeContext} from '../codebridgeContext';
import CodebridgeRegistry from '../CodebridgeRegistry';
import {getSystemMessage} from '../Console/MessageHelpers';
import {DEFAULT_FOLDER_ID} from '../constants';
import {useCodebridgeSettings} from '../hooks/useCodebridgeSettings';
import {validateBackpackFileName} from '../utils';

import moduleStyles from './styles/info-panel.module.scss';
interface InfoPanelProps {
  style?: React.CSSProperties;
  className?: string;
}

export const InfoPanel: React.FunctionComponent<InfoPanelProps> = ({
  style,
  className,
}) => {
  const {
    levelProperties,
    onRun,
    onStop,
    hiddenContextCallback,
    startSources,
    aiTutorSystemPrompt,
    aiTutorMultimodalEnabled,
    aiTutorChatButtonData,
    aiTutorResponseSchemaSettings,
    aiTutorStartMode,
    tutorVideos,
    config,
    onAssetUploaded,
    onAssetRemoved,
    aiTutorInitialWelcomeMessage,
  } = useCodebridgeContext();

  const dispatch = useAppDispatch();
  const scriptId = useAppSelector(state => state.lab.scriptId);
  const source = useAppSelector(
    state => state.lab2Project.projectSources?.source
  ) as MultiFileSource | undefined;
  const isRunning = useAppSelector(state => state.lab2System.isRunning);
  const hasRun = useAppSelector(state => state.lab2System.hasRun);
  const isValidating = useAppSelector(state => state.lab2System.isValidating);
  const hasEdited = useAppSelector(state => state.lab2Project.hasEdited);
  const hasLoadedEnvironment = useAppSelector(
    state => state.lab2System.loadedCodeEnvironment
  );

  const {appName, id: levelId} = levelProperties;
  const settings = useCodebridgeSettings();
  const backpackProps = useMemo(() => {
    const projectFiles = source?.files || {};
    return {
      validateFileName: (fileName: string) =>
        validateBackpackFileName(
          fileName,
          projectFiles,
          levelProperties.validationFile
        ),
      saveFileToProject: (fileId: string, contents: string, url?: string) =>
        dispatch(saveFileThunk({fileId, contents, url})),
      createNewProjectFile: (
        fileName: string,
        contents: string,
        url?: string
      ) => dispatch(createNewFileThunk({fileName, contents, url})),
      findIdForFileName: (fileName: string) =>
        Object.keys(projectFiles).find(
          id =>
            projectFiles[id].name === fileName &&
            projectFiles[id].folderId === DEFAULT_FOLDER_ID
        ),
      supportedFileTypes: config.supportedFileTypes,
    };
  }, [
    source?.files,
    config.supportedFileTypes,
    levelProperties.validationFile,
    dispatch,
  ]);

  const handleValidate = () => {
    if (onRun) {
      // The first console write lands before React re-renders, so this has to
      // be set synchronously.
      const consoleManager =
        CodebridgeRegistry.getInstance().getConsoleManager();
      consoleManager?.setFocusOnWrite(false);
      dispatch(setIsValidating(true));
      sendLab2AnalyticsEvent(EVENTS.CODEBRIDGE_VALIDATE_CLICK);
      logUserLevelInteraction({
        levelId: levelId,
        scriptId: scriptId,
        interaction: UserLevelInteractions.click_validate,
      });
      onRun(true, dispatch, source).finally(() => {
        consoleManager?.setFocusOnWrite(true);
        dispatch(setIsValidating(false));
      });
      dispatch(setHasValidated(true));
    } else {
      CodebridgeRegistry.getInstance()
        .getConsoleManager()
        ?.writeConsoleMessage(
          getSystemMessage(codebridgeI18n.cannotTest(), appName)
        );
    }
  };

  const handleStopValidation = () => {
    if (onStop) {
      onStop();
      dispatch(setIsValidating(false));
    } else {
      CodebridgeRegistry.getInstance()
        .getConsoleManager()
        ?.writeConsoleMessage(
          getSystemMessage(codebridgeI18n.cannotStop(), appName)
        );
      dispatch(setIsValidating(false));
    }
  };

  // The widget2 editor has no instructions of its own, so its panel starts collapsed.
  const isEditingWidget2 = !!getAppOptionsWidget2Id();

  const documentationUrl = useMemo(() => {
    if (appName === 'pythonlab') {
      return '/docs/ide/pythonlab';
    } else if (appName === 'weblab2') {
      return '/docs/ide/weblab2';
    }
    return undefined;
  }, [appName]);

  return (
    <div style={style} className={className}>
      <ResourcePanel
        isRunning={isRunning}
        hasRun={hasRun}
        hasEdited={hasEdited}
        validationSettings={{
          onValidate: handleValidate,
          onStopValidation: handleStopValidation,
          isValidating,
          isValidateDisabled: !hasLoadedEnvironment || isRunning,
        }}
        className={moduleStyles.instructionsContainer}
        headerClassName={moduleStyles.infoPanelHeader}
        levelProperties={levelProperties}
        requireRun={appName === 'pythonlab'}
        hiddenContextCallback={hiddenContextCallback}
        settings={settings}
        aiTutorSystemPrompt={aiTutorSystemPrompt}
        versionHistoryProps={{startSources}}
        aiTutorMultimodalEnabled={aiTutorMultimodalEnabled}
        aiTutorChatButtonData={aiTutorChatButtonData}
        aiTutorResponseSchemaSettings={aiTutorResponseSchemaSettings}
        aiTutorStartMode={aiTutorStartMode}
        tutorVideos={tutorVideos}
        documentationUrl={documentationUrl}
        backpackProps={backpackProps}
        hasInstructionsDrawer={appName === 'weblab2'}
        onAssetUploaded={onAssetUploaded}
        onAssetRemoved={onAssetRemoved}
        initialWelcomeMessage={aiTutorInitialWelcomeMessage}
        collapsible={isEditingWidget2 || undefined}
        initiallyCollapsed={isEditingWidget2}
      />
    </div>
  );
};
