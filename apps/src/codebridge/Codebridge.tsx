import {CodebridgeContextProvider} from '@codebridge/codebridgeContext';
import {LayoutKey} from '@codebridge/constants';
import {useSyncValidationOverride, useZoomTracker} from '@codebridge/hooks';
import {setWidgetViewShowCode} from '@codebridge/redux/workspaceRedux';
import {
  ConfigType,
  SetConfigFunction,
  OnRunFunction,
  SendConsoleInputFunction,
  SendTypedInputMessageFunction,
  CodebridgeLevelProperties,
  ProjectPickerSettings,
  LayoutProps,
} from '@codebridge/types';
import classNames from 'classnames';
import React, {useEffect, useMemo} from 'react';

import {useAiChatDisabledState} from '@cdo/apps/aichat/hooks/useAiChatDisabledState';
import {ChatButtonData, ResponseSchemaSettings} from '@cdo/apps/aichat/types';
import {ChatAsset} from '@cdo/apps/aichat/types/assets';
import type {JsonVideoFileMetadata} from '@cdo/apps/jsonVideo/jsonVideoPrompt';
import {aiTutorModelParametersFor} from '@cdo/apps/lab2/ai/ai-tutor-model-id';
import {START_SOURCES} from '@cdo/apps/lab2/constants';
import {useFlaggedImage} from '@cdo/apps/lab2/hooks/useFlaggedImage';
import useLifecycleNotifier from '@cdo/apps/lab2/hooks/useLifecycleNotifier';
import {getAppOptionsEditBlocks} from '@cdo/apps/lab2/projects/utils';
import {isProjectOwner} from '@cdo/apps/lab2/redux/lab2ReduxSelectors';
import {ProjectSources} from '@cdo/apps/lab2/types';
import {LifecycleEvent} from '@cdo/apps/lab2/utils/LifecycleNotifier';
import UserPreferences from '@cdo/apps/lib/util/UserPreferences';
import FlaggedImageModal from '@cdo/apps/sharedComponents/FlaggedImageModal';
import {SignInState} from '@cdo/apps/templates/currentUserRedux';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';
import {AiChatClientTypes} from '@cdo/generated-scripts/sharedConstants';

import moduleStyles from './styles/codebridgeContainer.module.scss';

import './styles/codebridge.scss';

const RUN_BUTTON_ID = '#uitest-codebridge-run';
const EDITOR_ID = '#uitest-codebridge-editor';
const CONSOLE_CLASS = '.xterm-helper-textarea';

type CodebridgeProps = {
  config: ConfigType;
  setConfig: SetConfigFunction;
  startSources: ProjectSources;
  onRun?: OnRunFunction;
  onStop?: () => void;
  sendConsoleInput?: SendConsoleInputFunction;
  sendTypedInputMessage?: SendTypedInputMessageFunction;
  levelProperties: CodebridgeLevelProperties;
  projectPickerSettings?: ProjectPickerSettings;
  hiddenContextCallback?: () => Promise<string>;
  aiTutorMultimodalEnabled?: boolean;
  aiTutorChatButtonData?: ChatButtonData[];
  aiTutorSystemPrompt?: string;
  aiTutorResponseSchemaSettings?: ResponseSchemaSettings;
  tutorVideos?: JsonVideoFileMetadata[];
  onAssetUploaded?: (asset: ChatAsset, assetUrl: string) => void;
  onAssetRemoved?: (asset: ChatAsset) => void;
  aiTutorInitialWelcomeMessage?: string;
  allowMultipleValidationFiles?: boolean;
  enableUserAddedSelectionContext?: boolean;
};

export const Codebridge = React.memo(
  ({
    config,
    setConfig,
    startSources,
    onRun,
    onStop,
    sendConsoleInput,
    sendTypedInputMessage,
    levelProperties,
    projectPickerSettings,
    hiddenContextCallback,
    aiTutorMultimodalEnabled,
    aiTutorChatButtonData,
    aiTutorSystemPrompt,
    aiTutorResponseSchemaSettings,
    tutorVideos,
    onAssetUploaded,
    onAssetRemoved,
    aiTutorInitialWelcomeMessage,
    allowMultipleValidationFiles,
    enableUserAddedSelectionContext = false,
  }: CodebridgeProps) => {
    const isShareView = useAppSelector(state => state.lab.isShareView);
    const isWidgetView = !!levelProperties.widgetView;
    const isStartMode = getAppOptionsEditBlocks() === START_SOURCES;
    const appName = levelProperties.appName;
    const hasSubmittedPredictResponse = useAppSelector(
      state => state.predictLevel.hasSubmittedResponse
    );
    const {disabled: aiTutorDisabledByAccess} = useAiChatDisabledState({
      appName,
      clientType: AiChatClientTypes.AI_TUTOR,
      selectedModelId: aiTutorModelParametersFor(
        levelProperties.aiTutorModelParameters
      ).selectedModelId,
      isPredictLevel: !!levelProperties.predictSettings?.isPredictLevel,
      hasSubmittedPredictResponse,
    });
    const isNotStandaloneProjectOwner =
      !useAppSelector(isProjectOwner) && !!levelProperties.isProjectLevel;
    const aiTutorDisabled =
      !!levelProperties.hideAiTutor ||
      aiTutorDisabledByAccess ||
      isNotStandaloneProjectOwner;

    // Adds keyboard shortcuts for Editor (1), Run (2), and Console (3)
    // which are preceded by Control (Windows/Linux) or Command (macOS).
    // Runs on mount (see empty dependency list).
    useEffect(() => {
      const handleKeyDown = (event: KeyboardEvent) => {
        // Check if Control (Windows/Linux) or Command (macOS) is pressed
        const isControlOrCommand = event.ctrlKey || event.metaKey;
        const editorElement = document.querySelector(EDITOR_ID);
        const runButton = document.querySelector(RUN_BUTTON_ID);
        const consoleElement = document.querySelector(CONSOLE_CLASS);
        if (isControlOrCommand) {
          switch (event.key) {
            case '1':
              if (editorElement) {
                (editorElement as HTMLElement).focus();
                // Also simulate 'Enter' to actually enter the editor
                const enterKeyEvent = new KeyboardEvent('keydown', {
                  key: 'Enter',
                  keyCode: 13,
                  bubbles: true,
                });
                editorElement.dispatchEvent(enterKeyEvent);
              }
              event.preventDefault();
              break;
            case '2':
              if (runButton) {
                (runButton as HTMLElement).click();
              }
              event.preventDefault();
              break;
            case '3':
              if (consoleElement) {
                (consoleElement as HTMLElement).focus();
              }
              event.preventDefault();
              break;
            default:
              break;
          }
        }
      };

      // Attach the event listener
      document.addEventListener('keydown', handleKeyDown);

      // Cleanup the event listener on unmount
      return () => {
        document.removeEventListener('keydown', handleKeyDown);
      };
    }, []);

    const InnerLayout = useMemo((): React.FunctionComponent<LayoutProps> => {
      if (isShareView && config.layoutComponents.share) {
        return config.layoutComponents.share;
      }
      if (isWidgetView && config.layoutComponents.widget && !isStartMode) {
        return config.layoutComponents.widget;
      }
      let currentLayout = config.activeLayout;
      if (!currentLayout) {
        currentLayout = appName === 'pythonlab' ? 'horizontal' : 'vertical';
      }
      // A lab supplies at least one of horizontal/vertical but not necessarily
      // both, so fall back to whichever it does provide. The config type
      // guarantees one is present, but the dynamic key access can't prove it.
      return (config.layoutComponents[currentLayout] ||
        config.layoutComponents.vertical ||
        config.layoutComponents.horizontal)!;
    }, [
      appName,
      config.activeLayout,
      config.layoutComponents,
      isShareView,
      isStartMode,
      isWidgetView,
    ]);

    const signInState = useAppSelector(state => state.currentUser.signInState);
    useEffect(() => {
      const hasBothLayouts =
        config.layoutComponents.horizontal && config.layoutComponents.vertical;
      if (signInState !== SignInState.SignedIn || !hasBothLayouts) {
        return;
      }
      new UserPreferences()
        .getCodebridgeLayout(appName)
        .then((savedLayout: LayoutKey | null) => {
          if (savedLayout && savedLayout !== config.activeLayout) {
            setConfig({...config, activeLayout: savedLayout});
          }
        });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [appName, signInState]);

    // Send analytics when user zooms in/out (will be compared to user updating font size via settings).
    useZoomTracker(appName);

    // Keep the validation override in sync with the project's validation files.
    useSyncValidationOverride();

    const dispatch = useAppDispatch();

    // Set view code to false if level is switched for any levels in widget view.
    useLifecycleNotifier(LifecycleEvent.LevelLoadStarted, () => {
      dispatch(setWidgetViewShowCode(false));
    });

    const {
      flaggedImageData,
      onImageFlagged,
      handleAcceptFlaggedImage,
      handleCancelFlaggedImage,
    } = useFlaggedImage();

    return (
      <CodebridgeContextProvider
        value={{
          config,
          setConfig,
          startSources,
          onRun,
          onStop,
          sendConsoleInput,
          sendTypedInputMessage,
          levelProperties,
          projectPickerSettings,
          hiddenContextCallback,
          onImageFlagged,
          aiTutorMultimodalEnabled,
          aiTutorChatButtonData,
          aiTutorResponseSchemaSettings,
          aiTutorSystemPrompt,
          tutorVideos,
          aiTutorDisabled,
          onAssetUploaded,
          onAssetRemoved,
          aiTutorInitialWelcomeMessage,
          allowMultipleValidationFiles,
          enableUserAddedSelectionContext,
        }}
      >
        <div className={classNames(moduleStyles.codebridgeContainer)}>
          {flaggedImageData && (
            <FlaggedImageModal
              onAccept={handleAcceptFlaggedImage}
              onCancel={handleCancelFlaggedImage}
              appName={appName}
            />
          )}
          <InnerLayout
            isProjectLevel={levelProperties.isProjectLevel}
            isWidgetView={levelProperties.widgetView}
            isShowcaseView={!!levelProperties.showcaseView && !isStartMode}
          />
        </div>
      </CodebridgeContextProvider>
    );
  }
);
