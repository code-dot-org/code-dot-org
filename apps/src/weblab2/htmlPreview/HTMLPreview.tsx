import {useCodebridgeContext} from '@codebridge/codebridgeContext';
import {CodebridgeEmptyState} from '@codebridge/components/CodebridgeEmptyState';
import {DEFAULT_FOLDER_ID} from '@codebridge/constants';
import classNames from 'classnames';
import {isEqual} from 'lodash';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import codebridgeI18n from '@cdo/apps/codebridge/locale';
import {getFilesByLanguage} from '@cdo/apps/codebridge/utils/getFilesByLanguage';
import {getFolderPath} from '@cdo/apps/codebridge/utils/getFolderPath';
import useLifecycleNotifier from '@cdo/apps/lab2/hooks/useLifecycleNotifier';
import {setIsFullScreenView} from '@cdo/apps/lab2/lab2Redux';
import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import {
  getAppOptionsViewingExemplar,
  getAppOptionsEditingExemplar,
  getIsStartMode,
} from '@cdo/apps/lab2/projects/utils';
import {isPredictResponseSubmitted} from '@cdo/apps/lab2/redux/predictLevelRedux';
import {MultiFileSource} from '@cdo/apps/lab2/types';
import {LifecycleEvent, sendLab2AnalyticsEvent} from '@cdo/apps/lab2/utils';
import PanelContainer from '@cdo/apps/lab2/views/components/PanelContainer';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import {getInnerEnvironment} from '@cdo/apps/util/codeprojectsPreviewOrigin';
import experiments from '@cdo/apps/util/experiments';
import {useAppSelector, useAppDispatch} from '@cdo/apps/util/reduxHooks';
import {getPreviewDomain} from '@cdo/apps/util/sandboxedPreviewDomain';
import {filterSourceForPreview} from '@cdo/apps/weblab2/htmlPreview/filterSourceForPreview';
import {inlineGatedStarterAssets} from '@cdo/apps/weblab2/htmlPreview/inlineGatedStarterAssets';
import {
  addConsoleLog,
  clearConsoleLogs,
} from '@cdo/apps/weblab2/redux/consoleRedux';
import {
  addRequestData,
  addResponseData,
  clearRequests,
} from '@cdo/apps/weblab2/redux/networkRedux';

import {Weblab2LevelProperties} from '../types';
import {setDebugPanelOpen, setInspectorEnabled} from '../weblab2Redux';

import {
  IframeMessageType,
  PreviewViewMode,
  DEFAULT_START_HTML_FILE,
} from './constants';
import {HTMLPreviewHeader} from './HTMLPreviewHeader';
import PreviewConnectionError from './PreviewConnectionError';
import PreviewEmptyState from './PreviewEmptyState';
import PreviewStopped from './PreviewStopped';

import moduleStyles from './styles/html-preview.module.scss';

const SOURCE_CHANGE_DELAY_MS = 500;
const IFRAME_CONNECTION_TIMEOUT_MS = 15000;

export const HTMLPreview: React.FC = () => {
  const normalizedChannelId = useAppSelector(
    // Make channel id all lower case and remove underscores, as underscores are not valid in domain names,
    // and domain names are case-insensitive.
    state => state.lab.channel?.id?.toLowerCase().replace('_', '') || ''
  );

  const isViewingExemplar = getAppOptionsViewingExemplar();
  const isEditingExemplar = getAppOptionsEditingExemplar();
  const isStartMode = getIsStartMode();
  const isFullScreenView = useAppSelector(state => state.lab.isFullScreenView);
  const isShareView = useAppSelector(state => state.lab.isShareView);
  const codebridgeContext = useCodebridgeContext();
  const levelProperties =
    codebridgeContext.levelProperties as Weblab2LevelProperties;
  const levelId = levelProperties.id;
  const widget2 = levelProperties.widget2;
  // Hide the header in either widget mode, unless editing a widget in start mode.
  const hideHeader =
    !!widget2 || (!!levelProperties.widgetView && !isStartMode);
  const viewOnlyHeader =
    !!isShareView || (!!levelProperties.showcaseView && !isStartMode);
  // The header holds the only exit control, so no header means no full screen.
  const isFullScreen = !!isFullScreenView && !hideHeader;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewUrl = useMemo(() => {
    const {subdomain, isLocalhost, port} = getInnerEnvironment();
    const useFullUrlOnLocal = experiments.isEnabledAllowingQueryString(
      experiments.WEBLAB2_FULL_URLS
    );
    // When testing on localhost, it is convenient to have a fixed subdomain
    // to avoid having to give permissions to every channel id version of the preview url.
    // Use the flag ?weblab2-full-urls=true or ?enableExperiments=weblab2-full-urls
    // to use the true channel id based url on localhost (this makes it so having multiple tabs with different projects
    // open at the same time works correctly).
    let prefix =
      !useFullUrlOnLocal && isLocalhost ? 'localtesting' : normalizedChannelId;
    // In some cases we have no channel id, so we fall back to other prefixes.
    if (!prefix) {
      if (isViewingExemplar || isEditingExemplar) {
        prefix = `exemplar-${levelId}`;
      } else if (isStartMode) {
        prefix = `start-mode-${levelId}`;
      } else {
        // Unknown channel, not in exemplar or start mode, use generic preview prefix.
        prefix = `weblab2-${levelId}`;
      }
    }

    return `${
      location.protocol
    }//${prefix}.preview.${subdomain}${getPreviewDomain()}${port}`;
  }, [
    isEditingExemplar,
    isStartMode,
    isViewingExemplar,
    levelId,
    normalizedChannelId,
  ]);

  const isAiTutorVersion = useAppSelector(
    state => state.lab2Project.viewingAiTutorVersion
  );

  const [navigationHistory, setNavigationHistory] = useState<string[]>([]);
  const [navigationHistoryIndex, setNavigationHistoryIndex] = useState(-1);

  const source = useAppSelector(
    state =>
      state.lab2Project.projectSources?.source as MultiFileSource | undefined
  );

  const isEmptyProject =
    !source ||
    (Object.keys(source.files).length === 0 &&
      Object.keys(source.folders).length === 0);

  const aiFilePathToPreview = useAppSelector(
    state => state.weblab2.aiFilePathToPreview
  );
  const [isIframeLoaded, setIsIframeLoaded] = useState(false);
  const [debouncedSource, setDebouncedSource] = useState(
    filterSourceForPreview(source)
  );
  // The source as sent to the preview iframe; unset until starter assets are inlined.
  const [previewSource, setPreviewSource] = useState<
    MultiFileSource | undefined
  >(undefined);
  useEffect(() => {
    let cancelled = false;
    inlineGatedStarterAssets(debouncedSource).then(inlined => {
      if (!cancelled) {
        setPreviewSource(inlined);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [debouncedSource]);
  const sourceLevelId = useRef<number | undefined>(undefined);
  const [isLevelLoading, setIsLevelLoading] = useState(false);
  const [inputValue, setInputValue] = useState<string>(DEFAULT_START_HTML_FILE);
  const [currentFile, setCurrentFile] = useState<string>(
    DEFAULT_START_HTML_FILE
  );
  const [previewViewMode, setPreviewViewMode] = useState<PreviewViewMode>(
    PreviewViewMode.DESKTOP
  );
  const [isStopped, setIsStopped] = useState<boolean>(false);
  const [isConnectionBlocked, setIsConnectionBlocked] = useState(false);
  const isPredictLevel = levelProperties?.predictSettings?.isPredictLevel;
  const hasSubmittedPredictResponse = useAppSelector(
    isPredictResponseSubmitted
  );
  const allowUserScripts =
    !isPredictLevel || hasSubmittedPredictResponse || isStartMode;
  const blockNetwork = useAppSelector(
    state => state.weblab2Network.networkRequestsBlocked
  );
  const inspectorEnabled = useAppSelector(
    state => state.weblab2.inspectorEnabled
  );
  const canNavigateBack = navigationHistoryIndex > 0;
  const canNavigateForward =
    navigationHistoryIndex < navigationHistory.length - 1;

  // We use a ref here to avoid rerendering on every source change (ie, when the contents of a file are changed).
  const htmlFileOptionsRef = useRef<string[]>([]);

  const htmlFileOptions = useMemo(() => {
    if (!source) {
      return [];
    }
    const options = getFilesByLanguage(source, 'html')
      .map(file => {
        if (file.folderId === DEFAULT_FOLDER_ID) {
          return file.name;
        }
        const folderPath = getFolderPath(file.folderId, source.folders);
        const fullPath = `${folderPath}/${file.name}`;
        return fullPath.startsWith('/') ? fullPath.substring(1) : fullPath;
      })
      .sort((a, b) => a.localeCompare(b));
    return options;
  }, [source]);

  useEffect(() => {
    htmlFileOptionsRef.current = htmlFileOptions;
  }, [htmlFileOptions]);

  const fetchHtmlFileOptions = useCallback(async (searchValue: string) => {
    const normalizedSearch = searchValue.trim().toLowerCase();
    const options = htmlFileOptionsRef.current;
    if (!normalizedSearch) {
      return options;
    }
    return options.filter(option =>
      option.toLowerCase().includes(normalizedSearch)
    );
  }, []);

  useEffect(() => {
    if (aiFilePathToPreview) {
      setCurrentFile(aiFilePathToPreview.path);
      setInputValue(aiFilePathToPreview.path);
    } else {
      setCurrentFile(DEFAULT_START_HTML_FILE);
      setInputValue(DEFAULT_START_HTML_FILE);
      setNavigationHistory([DEFAULT_START_HTML_FILE]);
      setNavigationHistoryIndex(0);
    }
  }, [aiFilePathToPreview]);

  const dispatch = useAppDispatch();
  // A level without the debug and inspector controls has no way to close the
  // debug panel or turn the inspector off, so neither carries over into one.
  useEffect(() => {
    if (!hideHeader && !viewOnlyHeader) return;
    dispatch(setDebugPanelOpen(false));
    dispatch(setInspectorEnabled(false));
  }, [dispatch, levelId, hideHeader, viewOnlyHeader]);

  const handleUrlSubmit = (newInputValue: string) => {
    setCurrentFile(newInputValue);
    iframeRef.current?.contentWindow?.postMessage(
      {type: IframeMessageType.CHANGE_FILE_URL_BAR, fileName: newInputValue},
      previewUrl
    );
    // Focus the iframe after submitting the URL
    if (isIframeLoaded && iframeRef.current) {
      previewContainerRef.current?.focus();
    }
    addToNavigationHistory(
      newInputValue,
      navigationHistoryIndex,
      navigationHistory
    );
    if (isAiTutorVersion) {
      sendLab2AnalyticsEvent(
        EVENTS.AI_TUTOR_VERSION_FILE_PREVIEWED_IN_URL_BAR,
        {
          fileName: newInputValue,
          fileType: newInputValue.split('.').pop() || '',
        }
      );
    }
  };

  const onNavigateBack = () => {
    if (!canNavigateBack) {
      return;
    }
    const updatedFile = navigationHistory[navigationHistoryIndex - 1];
    setNavigationHistoryIndex(navigationHistoryIndex - 1);
    setCurrentFile(updatedFile);
    setInputValue(updatedFile);
    iframeRef.current?.contentWindow?.postMessage(
      {type: IframeMessageType.CHANGE_FILE_URL_BAR, fileName: updatedFile},
      previewUrl
    );
  };
  const onNavigateForward = () => {
    if (!canNavigateForward) {
      return;
    }
    const updatedFile = navigationHistory[navigationHistoryIndex + 1];
    setNavigationHistoryIndex(navigationHistoryIndex + 1);
    setCurrentFile(updatedFile);
    setInputValue(updatedFile);
    iframeRef.current?.contentWindow?.postMessage(
      {type: IframeMessageType.CHANGE_FILE_URL_BAR, fileName: updatedFile},
      previewUrl
    );
  };

  const toggleFullScreen = () => {
    dispatch(setIsFullScreenView(!isFullScreenView));
  };

  useEffect(() => {
    if (!isFullScreen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        dispatch(setIsFullScreenView(false));
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isFullScreen, dispatch]);

  // Clear the lab-wide flag on unmount so it does not leak into the next level.
  useEffect(
    () => () => {
      dispatch(setIsFullScreenView(false));
    },
    [dispatch]
  );

  const addToNavigationHistory = (
    filePath: string,
    navigationHistoryIndex: number,
    navigationHistory: string[]
  ) => {
    // Only add filePath to navigation history if it is not already in history at the current index.
    const addToNavHistory =
      filePath !== navigationHistory[navigationHistoryIndex];
    // If navigationHistoryIndex is the last index, add filePath to the end of the array.
    // Otherwise, truncate the array after the current index and then add filePath to the end.
    if (addToNavHistory) {
      const updatedNavigationHistory =
        navigationHistoryIndex === navigationHistory.length - 1
          ? [...navigationHistory, filePath]
          : [
              ...navigationHistory.slice(0, navigationHistoryIndex + 1),
              filePath,
            ];
      setNavigationHistory(updatedNavigationHistory);
      setNavigationHistoryIndex(updatedNavigationHistory.length - 1);
    }
  };

  const onRefresh = () => {
    iframeRef.current?.contentWindow?.postMessage(
      {type: IframeMessageType.REFRESH},
      previewUrl
    );
    dispatch(clearRequests());
    dispatch(clearConsoleLogs());
    setIsStopped(false);
  };

  const onStopPreview = () => {
    setIsStopped(true);
    setIsIframeLoaded(false);
  };

  const onReloadPreview = () => {
    setIsStopped(false);
    dispatch(clearRequests());
    dispatch(clearConsoleLogs());
  };

  useLifecycleNotifier(LifecycleEvent.LevelLoadStarted, () => {
    // When we switch levels, clear the source so the preview does not show outdated content.
    setDebouncedSource(undefined);
    // When we switch levels, reset stopped state and iframe state.
    setIsStopped(false);
    setIsLevelLoading(true);
    setIsIframeLoaded(false);
    dispatch(clearRequests());
    dispatch(clearConsoleLogs());
    dispatch(setIsFullScreenView(false));
  });

  useLifecycleNotifier(LifecycleEvent.LevelLoadCompleted, () => {
    setIsLevelLoading(false);
  });

  // Update inputValue when currentFile changes (for navigation buttons)
  useEffect(() => {
    setInputValue(currentFile);
  }, [currentFile]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== previewUrl) {
        return;
      }
      if (event.data.type === IframeMessageType.IFRAME_READY) {
        setIsIframeLoaded(true);
        // Send the source immediately when iframe is ready
        if (previewSource) {
          iframeRef.current?.contentWindow?.postMessage(
            {
              type: IframeMessageType.SET_SOURCE,
              source: previewSource,
              parameters: widget2?.parameters,
            },
            previewUrl
          );
        }
        iframeRef.current?.contentWindow?.postMessage(
          {type: IframeMessageType.CHANGE_FILE_URL_BAR, fileName: currentFile},
          previewUrl
        );
      } else if (
        event.data.type === IframeMessageType.FILE_UPDATED &&
        event.origin === previewUrl
      ) {
        setCurrentFile(event.data.fileName);
        setInputValue(event.data.fileName);
        addToNavigationHistory(
          event.data.fileName,
          navigationHistoryIndex,
          navigationHistory
        );
      } else if (
        event.data.type === IframeMessageType.SERVICE_WORKER_UNAVAILABLE
      ) {
        Lab2Registry.getInstance()
          .getMetricsReporter()
          .logWarning('Service worker unavailable in HTMLPreview iframe.');
      } else if (event.data.type === IframeMessageType.NETWORK_REQUEST) {
        const {id, ...request} = event.data.request;
        dispatch(addRequestData({id, request}));
      } else if (event.data.type === IframeMessageType.NETWORK_RESPONSE) {
        const {id, ...response} = event.data.response;
        dispatch(addResponseData({id, response: response}));
      } else if (event.data.type === IframeMessageType.CONSOLE_LOG) {
        dispatch(
          addConsoleLog({level: event.data.level, args: event.data.args})
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [
    previewUrl,
    currentFile,
    navigationHistory,
    navigationHistoryIndex,
    previewSource,
    dispatch,
    widget2?.parameters,
  ]);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      {type: IframeMessageType.CHANGE_FILE_URL_BAR, fileName: currentFile},
      previewUrl
    );
  }, [currentFile, previewUrl]);

  useEffect(() => {
    if (isLevelLoading) {
      // If the level is currently loading, we skip sending a potentially outdated source.
      return;
    }
    if (sourceLevelId.current !== levelProperties.id) {
      // If we have a new level id, update the source immediately.
      setDebouncedSource(filterSourceForPreview(source));
      sourceLevelId.current = levelProperties.id;
      setCurrentFile(DEFAULT_START_HTML_FILE);
      setInputValue(DEFAULT_START_HTML_FILE);
      setNavigationHistory([DEFAULT_START_HTML_FILE]);
      setNavigationHistoryIndex(0);
    } else {
      // Set a timeout to send the debounced value after 500ms
      const debouncedSourceSetter = setTimeout(() => {
        // Only update the source if the filtered source has changed.
        setDebouncedSource(previousSource => {
          const newFilteredSource = filterSourceForPreview(source);
          if (!isEqual(previousSource, newFilteredSource)) {
            return newFilteredSource;
          }
          return previousSource;
        });
      }, SOURCE_CHANGE_DELAY_MS);

      // Cleanup the timeout if source or level changes before 500ms has elapsed.
      return () => {
        clearTimeout(debouncedSourceSetter);
      };
    }
  }, [source, levelProperties.id, isLevelLoading]);

  useEffect(() => {
    if (isIframeLoaded && iframeRef.current && previewSource && previewUrl) {
      iframeRef.current.contentWindow?.postMessage(
        {
          type: IframeMessageType.SET_SOURCE,
          source: previewSource,
          parameters: widget2?.parameters,
        },
        previewUrl
      );
    }
  }, [previewUrl, previewSource, isIframeLoaded, widget2?.parameters]);

  // Inform the inner preview when we start/finish loading the level,
  // so it can avoid showing outdated content while we are loading.
  useEffect(() => {
    if (isIframeLoaded && iframeRef.current) {
      iframeRef.current.contentWindow?.postMessage(
        {type: IframeMessageType.LEVEL_LOADING, isLoading: isLevelLoading},
        previewUrl
      );
    }
  }, [isIframeLoaded, isLevelLoading, previewUrl]);

  // Keep inner preview's script permission in sync with predict level state.
  useEffect(() => {
    if (isIframeLoaded && iframeRef.current && previewUrl) {
      iframeRef.current.contentWindow?.postMessage(
        {type: IframeMessageType.SET_ALLOW_SCRIPTS, allow: allowUserScripts},
        previewUrl
      );
    }
  }, [isIframeLoaded, previewUrl, allowUserScripts]);

  // Keep inner preview's network block state in sync with the debug panel toggle.
  useEffect(() => {
    if (isIframeLoaded && iframeRef.current && previewUrl) {
      iframeRef.current.contentWindow?.postMessage(
        {type: IframeMessageType.SET_BLOCK_NETWORK, block: blockNetwork},
        previewUrl
      );
    }
  }, [isIframeLoaded, previewUrl, blockNetwork]);

  // Keep inner preview's element inspector in sync with the header toggle.
  useEffect(() => {
    if (isIframeLoaded && iframeRef.current && previewUrl) {
      iframeRef.current.contentWindow?.postMessage(
        {
          type: IframeMessageType.SET_INSPECTOR_ENABLED,
          enabled: inspectorEnabled,
        },
        previewUrl
      );
    }
  }, [isIframeLoaded, previewUrl, inspectorEnabled]);

  const isPreviewShowing = !isEmptyProject && !isStopped && !isLevelLoading;

  // The preview iframe announces itself with IFRAME_READY once it loads. If we never hear from it,
  // the preview origin is most likely unreachable (firewall, DNS, or a browser extension),
  // which would otherwise leave the panel blank with no explanation.
  useEffect(() => {
    if (isIframeLoaded || !isPreviewShowing) {
      setIsConnectionBlocked(false);
      return;
    }
    const timeoutId = setTimeout(() => {
      setIsConnectionBlocked(true);
      Lab2Registry.getInstance()
        .getMetricsReporter()
        .logWarning(
          `HTMLPreview iframe did not connect to ${previewUrl} within ${IFRAME_CONNECTION_TIMEOUT_MS}ms.`
        );
    }, IFRAME_CONNECTION_TIMEOUT_MS);
    return () => clearTimeout(timeoutId);
  }, [isIframeLoaded, isPreviewShowing, previewUrl]);

  return (
    <PanelContainer
      id={'html-preview'}
      headerContent={codebridgeI18n.preview()}
      hideHeaders
      className={classNames(
        isFullScreen && moduleStyles.fullScreenPanelContainer
      )}
    >
      <div
        className={classNames(
          moduleStyles.previewContainer,
          hideHeader && moduleStyles.previewContainerNoHeader,
          isFullScreen && moduleStyles.fullScreenPreviewContainer
        )}
      >
        {!hideHeader && (
          <HTMLPreviewHeader
            value={inputValue}
            onChange={setInputValue}
            onSubmit={handleUrlSubmit}
            canNavigateBack={canNavigateBack}
            canNavigateForward={canNavigateForward}
            onNavigateBack={onNavigateBack}
            onNavigateForward={onNavigateForward}
            onRefresh={onRefresh}
            onToggleFullScreen={toggleFullScreen}
            previewViewMode={previewViewMode}
            setPreviewViewMode={setPreviewViewMode}
            onStopPreview={onStopPreview}
            isStopEnabled={!isStopped}
            fetchFileSearchOptions={fetchHtmlFileOptions}
            viewOnly={viewOnlyHeader}
          />
        )}
        {isEmptyProject ? (
          <PreviewEmptyState />
        ) : isStopped ? (
          <PreviewStopped onReload={onReloadPreview} />
        ) : isLevelLoading ? (
          <CodebridgeEmptyState title="Loading..." />
        ) : (
          /* This iframe points to the environment-specific preview origin (see previewUrl above). That url will eventually
            route to InnerHTMLPreview. */
          <>
            {isConnectionBlocked && (
              <div role="alert">
                <PreviewConnectionError />
              </div>
            )}
            <div
              ref={previewContainerRef}
              // This provides a small visual indicator when the iframe is focused after submitting the URL.
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
              // The iframe stays mounted while the error shows, so a late connection still recovers.
              className={classNames(
                moduleStyles.previewWrapper,
                isConnectionBlocked && moduleStyles.hiddenPreviewWrapper
              )}
              role="application"
              aria-label="Web Preview Frame"
            >
              <iframe
                sandbox="allow-scripts allow-same-origin allow-forms"
                allow="self"
                title="Web Preview"
                ref={iframeRef}
                id="preview"
                className={classNames(
                  moduleStyles.previewIframe,
                  previewViewMode === PreviewViewMode.DESKTOP
                    ? moduleStyles.desktopPreviewIframe
                    : moduleStyles.mobilePreviewIframe
                )}
                src={previewUrl}
              />
            </div>
          </>
        )}
      </div>
    </PanelContainer>
  );
};
