import {Tooltip} from '@mui/material';
import classNames from 'classnames';
import type {FunctionComponent, ReactNode} from 'react';
import {useEffect, useMemo, useState, useCallback, useRef} from 'react';

import {Button} from '@code-dot-org/component-library/button';
import {useTheme} from '@code-dot-org/component-library/common/contexts';
import {kitIcons} from '@code-dot-org/component-library/fontAwesomeV6Icon';

//import AiChatHeaderButtons from '@cdo/apps/aichat/views/aiChatHeaderButtons/AiChatHeaderButtons';
import {
  AiTutorPanel,
  TutorHeaderButtons,
  TutorProvider,
  type TutorConfig,
} from '@code-dot-org/aitutor';
//import {StudentRubricView} from '@code-dot-org/rubrics';

//import type {ChatButtonData, ResponseSchemaSettings} from '../../../aichat/types';
import IconButtonWithTooltip from '../../components/IconButtonWithTooltip';
import PanelContainer from '../../components/PanelContainer';
import {useExtraLinksButton} from '../../contexts/ExtraLinksButtonContext';
import usePanelPosition from '../../hooks/usePanelPosition';
import ForTeachersOnly from '../../instructions/components/ForTeachersOnly';
import Instructions, {
  type InstructionsProps,
} from '../../instructions/components/Instructions';
import NavigationArea from '../../instructions/components/NavigationArea';
import {
  isReadOnlyWorkspace,
  isPermanentlyReadOnlyWorkspace,
  isReadOnlyPredictLevel,
} from '../../redux/labSlice';
import {setIsStandaloneCollapsed} from '../../redux/labViewSlice';
import {useAppSelector, useAppDispatch} from '../../redux/store';
import type {ProjectSources} from '../../types';
import {sendLabAnalyticsEvent} from '../../utils/analyticsReporterHelper';
//import {useRubric} from '@code-dot-org/rubrics/contexts';
import {
  resourcePanelInstructionsElementId,
  resourcePanelTabsElementId,
  resourcePanelLinksElementId,
} from '../constants';
import type {ExtraTab, TabsType, Setting} from '../types';
import {Tabs} from '../types';
import '../../introjs.scss';

import CopyrightButton from './CopyrightButton';
import DisclaimerButton from './DisclaimerButton';
import OnboardingTourSteps from './OnboardingTourSteps';
import ResourcePanelExtraLinks from './ResourcePanelExtraLinks';
import SettingsPanel from './SettingsPanel';
import ValidationPanel from './ValidationPanel';
import ValidationTourSteps from './ValidationTourSteps';
import {VersionHistoryPanel} from './VersionHistory';

import styles from './styles.module.scss';

/**
 * Finds the first focusable element within a container.
 * @param container - The element to search within
 * @returns The first focusable element, or null if none found
 */
export const findFirstFocusableElement = (
  container: HTMLElement,
): HTMLElement | null => {
  return container.querySelector<HTMLElement>(
    'a, button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
  );
};

/**
 * Return the keys of an object as a typed array.
 */
function getTypedKeys<K extends string | number | symbol>(object: {
  [key in K]?: unknown;
}): K[] {
  return Object.keys(object) as K[];
}

export interface VersionHistoryProps {
  startSources: ProjectSources;
  alwaysShowAutoSaves?: boolean;
  onLoadVersion?: (sources: ProjectSources) => void;
}

/** One of the panel's own tabs, or the id of an extra one. */
type TabKey = string;

const tabInfo: {[key in TabsType]: {title: string; icon: string}} = {
  [Tabs.Instructions]: {title: 'Instructions', icon: 'info-circle'},
  [Tabs.AiTutor]: {title: 'AI Tutor', icon: 'ai-head-solid'},
  [Tabs.StudentRubric]: {
    title: 'Rubric',
    icon: 'clipboard-list',
  },
  [Tabs.VersionHistory]: {
    title: 'Version History',
    icon: 'history',
  },
  [Tabs.Validation]: {
    title: 'Validation',
    icon: 'clipboard-check',
  },
  [Tabs.TeachersOnly]: {
    title: 'Teaching Tips',
    icon: 'chalkboard-teacher',
  },
};

export type ResourcePanelProps = InstructionsProps & {
  className?: string;
  id?: string;
  headerClassName?: string;
  hiddenContextCallback?: () => Promise<string>;
  rightHeaderContent?: ReactNode;
  includeFooterSpacing?: boolean;
  settings?: Setting[];
  versionHistoryProps?: VersionHistoryProps;
  aiTutorMultimodalEnabled?: boolean;
  /**
   * The AI Tutor tab. Omitted, there is no tab.
   *
   * WHETHER THE TUTOR SHOULD BE HERE AT ALL IS THE LAB'S DECISION, expressed by
   * passing this or not. Legacy asks `shouldShowAiTutor`, which reads the
   * section's `aiChatAccessLevel` — a teacher setting this package cannot see
   * (specs/PLAN.md §12 in `@code-dot-org/aitutor`). Until that is ported, a lab
   * MUST apply it itself before passing a config; a tutor tab appearing where a
   * teacher switched it off is a real bug, and the default here is off.
   */
  aiTutor?: TutorConfig;
  /** If the navigation area in the footer should be styled as a "bubble", like instructions content. */
  styleNavigationAsBubble?: boolean;
  isValidationTourEnabled?: boolean;
  isOnboardingTourEnabled?: boolean;
  //aiTutorSystemPromptName?: string;
  //aiTutorResponseSchemaSettings?: ResponseSchemaSettings;
  documentationUrl?: string;
  /**
   * Buttons a LAB contributes to the bottom icon strip, rendered ahead of the
   * shared ones.
   *
   * The strip holds what is about the session rather than about the code —
   * extra links, documentation, copyright, settings — and a lab occasionally
   * has one of its own to put there. World Lab's is the button that opens its
   * progression map (`labs/world/specs/PROGRESSION_UI.md`).
   *
   * A node rather than a list of descriptors, because what belongs here is
   * whatever the lab already knows how to render, and `ButtonWithDialog` beside
   * this file is the shape to copy.
   */
  extraLinks?: ReactNode;
  /** Tabs of the lab's own, drawn after the panel's unless one says `first`. */
  extraTabs?: readonly ExtraTab[];
  /**
   * A tab to show now, by id. A new object asks again, so the same tab can be
   * asked for twice.
   */
  requestedTab?: {id: string};
  /** Only display the sidebar and hide all tabs. */
  sidebarOnly?: boolean;
};

/**
 * Display various instructional resources for the level as tabs.
 */
const ResourcePanel: FunctionComponent<ResourcePanelProps> = ({
  className,
  id,
  headerClassName,
  //hiddenContextCallback,
  rightHeaderContent,
  settings,
  versionHistoryProps,
  //aiTutorMultimodalEnabled,
  aiTutor,
  // Default hideNavigation to true since most labs pin the navigation area to bottom.
  hideNavigation: hideInstructionsNavigation = true,
  styleNavigationAsBubble = false,
  isValidationTourEnabled,
  isOnboardingTourEnabled,
  //aiTutorSystemPromptName,
  //aiTutorResponseSchemaSettings,
  documentationUrl,
  extraLinks,
  extraTabs,
  requestedTab,
  sidebarOnly = false,
  ...instructionsProps
}) => {
  const {theme} = useTheme();
  //const {showRubric} = useRubric();
  const [currentTab, setCurrentTab] = useState<TabKey | undefined>(undefined);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFloatingSettingsOpen, setIsFloatingSettingsOpen] = useState(false);
  const hasAutoCollapsedNoTabs = useRef(false);
  const settingsButtonRef = useRef<HTMLDivElement | null>(null);
  const floatingPanelRef = useRef<HTMLDivElement | null>(null);
  const tabContentRefs = useRef<{[key in TabKey]?: HTMLDivElement | null}>({});
  const isUserTeacher = useAppSelector(state => state.currentUser.isTeacher);
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const isViewingOldVersion = useAppSelector(
    state => state.labProject.viewingOldVersion,
  );
  const viewAsUserId = useAppSelector(state => state.progress.viewAsUserId);
  const isReadOnly = useAppSelector(isReadOnlyWorkspace); // includes running/validating.
  const isPermanentlyReadOnly = useAppSelector(isPermanentlyReadOnlyWorkspace);
  const isReadOnlyPredict = useAppSelector(isReadOnlyPredictLevel);
  const isStandaloneCollapsed = useAppSelector(
    state => state.labView.isStandaloneCollapsed,
  );

  const levelId = instructionsProps.levelProperties.id;
  const hasValidationConditions = useAppSelector(
    state => state.progress.validationState?.hasConditions,
  );
  //const levelName = instructionsProps.levelProperties.name;
  //const channelId = useAppSelector(state => state.lab.channel?.id);
  const appName = instructionsProps.levelProperties.appName;
  const isProjectLevel = instructionsProps.levelProperties.isProjectLevel;
  const isWidgetView = instructionsProps.levelProperties.widgetView;
  const dispatch = useAppDispatch();

  // Tooltip should disappear quickly.
  const hideTooltipDelayMs = 10;

  // If we are not permanently read-only but are currently in a read-only state, we are temporarily read-only.
  const isTemporarilyReadOnly = !isPermanentlyReadOnly && isReadOnly;

  const levelProperties = instructionsProps.levelProperties;

  // The lab's tab that draws the instructions in place of a tab of their own.
  const instructionsHostId = levelProperties.longInstructions
    ? extraTabs?.find(tab => tab.holdsInstructions)?.id
    : undefined;

  // Build available tabs based on level information.
  const availableTabs = useMemo(() => {
    if (sidebarOnly) {
      return {};
    }
    const tabMap: {[key in TabKey]?: ReactNode} = {};

    const contentOf = (tab: ExtraTab): ReactNode =>
      tab.id === instructionsHostId ? (
        <div className={styles.tabWithInstructions}>
          <Instructions
            {...instructionsProps}
            className={styles.instructionsInTab}
            hideNavigation={hideInstructionsNavigation}
          />
          {tab.content}
        </div>
      ) : (
        tab.content
      );

    for (const tab of extraTabs ?? []) {
      if (tab.first) {
        tabMap[tab.id] = contentOf(tab);
      }
    }

    if (levelProperties.longInstructions && !instructionsHostId) {
      tabMap[Tabs.Instructions] = (
        <Instructions
          {...instructionsProps}
          hideNavigation={hideInstructionsNavigation}
        />
      );
    }

    if (instructionsProps.validationSettings && hasValidationConditions) {
      tabMap[Tabs.Validation] = (
        <ValidationPanel {...instructionsProps.validationSettings} />
      );
    }

    if (aiTutor) {
      tabMap[Tabs.AiTutor] = (
        <TutorProvider {...aiTutor}>
          <AiTutorPanel />
        </TutorProvider>
      );
    }

    // The version history tab is hidden in permanently read-only mode with the following exception:
    // - if a teacher is viewing a student's project (in which case they can view old versions, but not restore them).
    // Version history is also hidden on predict levels and widget view.
    const versionHistoryHidden =
      (isPermanentlyReadOnly && !viewAsUserId) ||
      isWidgetView ||
      isReadOnlyPredict ||
      levelProperties.hideVersionHistory;
    if (versionHistoryProps && !versionHistoryHidden) {
      tabMap[Tabs.VersionHistory] = (
        <VersionHistoryPanel
          selectedVersion={selectedVersion}
          setSelectedVersion={setSelectedVersion}
          startSources={versionHistoryProps.startSources}
          levelId={levelId}
          disabled={isTemporarilyReadOnly && !isViewingOldVersion}
          isOpen={currentTab === Tabs.VersionHistory}
          alwaysShowAutoSaves={versionHistoryProps.alwaysShowAutoSaves}
          onLoadVersion={versionHistoryProps.onLoadVersion}
        />
      );
    }

    /*if (showRubric) {
      tabMap[Tabs.StudentRubric] = <StudentRubricView />;
    }*/

    if (
      isUserTeacher &&
      (levelProperties.teacherMarkdown ||
        levelProperties.predictSettings?.solution)
    ) {
      tabMap[Tabs.TeachersOnly] = (
        <ForTeachersOnly
          levelProperties={levelProperties}
          className={classNames(styles.panelContent, styles.teachersOnlyTab)}
        />
      );
    }

    for (const tab of extraTabs ?? []) {
      if (!tab.first) {
        tabMap[tab.id] = contentOf(tab);
      }
    }

    return tabMap;
  }, [
    extraTabs,
    instructionsHostId,
    sidebarOnly,
    levelProperties,
    instructionsProps,
    hasValidationConditions,
    aiTutor,
    isPermanentlyReadOnly,
    viewAsUserId,
    isWidgetView,
    versionHistoryProps,
    //showRubric,
    isUserTeacher,
    hideInstructionsNavigation,
    //aiTutorMultimodalEnabled,
    //levelName,
    //channelId,
    selectedVersion,
    levelId,
    isTemporarilyReadOnly,
    isViewingOldVersion,
    isReadOnlyPredict,
    currentTab,
  ]);

  const hasTabs = useMemo(() => {
    return Object.keys(availableTabs).length > 0;
  }, [availableTabs]);

  const floatingSettingsPanelStyles = usePanelPosition(
    isFloatingSettingsOpen,
    hasTabs,
    settingsButtonRef,
    floatingPanelRef,
  );

  useEffect(() => {
    // Auto-collapse on initial mount if on a standalone project and there are no available tabs.
    // Only run this once to allow user to toggle the panel.
    if (!hasAutoCollapsedNoTabs.current && isProjectLevel && !hasTabs) {
      dispatch(setIsStandaloneCollapsed(true));
      hasAutoCollapsedNoTabs.current = true;
    }
  }, [isProjectLevel, hasTabs, dispatch]);

  const infoOf = useCallback(
    (tab: TabKey): {title: string; icon: string; badge?: string} =>
      extraTabs?.find(extra => extra.id === tab) ?? tabInfo[tab as TabsType],
    [extraTabs],
  );

  // Show the tab a lab asks for, opening the panel if it is collapsed.
  const [shownRequest, setShownRequest] = useState(requestedTab);
  if (requestedTab !== shownRequest) {
    setShownRequest(requestedTab);
    if (requestedTab && requestedTab.id in availableTabs) {
      setCurrentTab(requestedTab.id);
    }
  }
  useEffect(() => {
    if (requestedTab && isStandaloneCollapsed) {
      dispatch(setIsStandaloneCollapsed(false));
    }
    // Only when asked: a learner may collapse the panel again afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedTab]);

  // Tell an extra tab each time it comes to be the one on show.
  const shownExtra =
    !isStandaloneCollapsed && currentTab
      ? extraTabs?.find(tab => tab.id === currentTab)
      : undefined;
  const onShowRef = useRef(shownExtra?.onShow);
  onShowRef.current = shownExtra?.onShow;
  const shownExtraId = shownExtra?.id;
  useEffect(() => {
    if (shownExtraId) {
      onShowRef.current?.();
    }
  }, [shownExtraId]);

  const updateTab = useCallback(
    (tab: TabsType | undefined) => {
      if (tab === undefined && Object.keys(availableTabs).length > 0) {
        setCurrentTab(getTypedKeys(availableTabs)[0]);
      } else if (tab && !(tab in availableTabs)) {
        setCurrentTab(getTypedKeys(availableTabs)[0]);
      }
    },
    [availableTabs, setCurrentTab],
  );

  // Reset current tab to instructions when switching levels or viewAsUserId.
  const [prevLevelId, setPrevLevelId] = useState(levelId);
  const [prevViewAsUserId, setPrevViewAsUserId] = useState(viewAsUserId);
  if (levelId !== prevLevelId || viewAsUserId !== prevViewAsUserId) {
    setCurrentTab(instructionsHostId ?? Tabs.Instructions);
    setPrevLevelId(levelId);
    setPrevViewAsUserId(viewAsUserId);
  }

  // On initial mount no tab is selected, so the expanded panel would render
  // empty. If the level has instructions (the Instructions tab is available),
  // default to opening it.
  if (currentTab === undefined && Tabs.Instructions in availableTabs) {
    setCurrentTab(Tabs.Instructions);
  } else if (currentTab === undefined) {
    const first = extraTabs?.find(tab => tab.first);
    if (first) {
      setCurrentTab(first.id);
    }
  }

  // Move focus to panel content when AI Tutor or Version History tab is selected via keyboard.
  useEffect(() => {
    if (currentTab === Tabs.AiTutor || currentTab === Tabs.VersionHistory) {
      const panelContent = tabContentRefs.current[currentTab];
      if (panelContent) {
        // Use setTimeout to ensure the panel is rendered and visible before focusing.
        const timeoutId = setTimeout(() => {
          const focusableElement =
            currentTab === Tabs.AiTutor
              ? panelContent.querySelector<HTMLTextAreaElement>(
                  '#uitest-chat-textarea',
                )
              : findFirstFocusableElement(panelContent);
          if (focusableElement) {
            focusableElement.focus();
          } else {
            // If no focusable element exists, make the panel content focusable and focus it
            panelContent.setAttribute('tabindex', '-1');
            panelContent.focus();
          }
        }, 0);
        return () => clearTimeout(timeoutId);
      }
    }
  }, [currentTab]);

  // Hide the page footer and extra links when the resource panel is shown, and show when unmounting.
  const {setShowExtraLinksButton} = useExtraLinksButton();
  useEffect(() => {
    setShowExtraLinksButton(false);
    return () => {
      setShowExtraLinksButton(true);
    };
  }, [setShowExtraLinksButton]);

  const onClickTab = useCallback(
    (tab: TabKey) => {
      if (currentTab && currentTab !== tab) {
        sendLabAnalyticsEvent('Resource Panel Tab Clicked', {
          resourcePanelTabClickedTo: tab,
          resourcePanelTabClickedFrom: currentTab,
        });
      }
      setCurrentTab(tab);
      if (isStandaloneCollapsed) {
        dispatch(setIsStandaloneCollapsed(false));
      }
    },
    [currentTab, dispatch, isStandaloneCollapsed],
  );

  const onClickSettingsButton = useCallback(() => {
    // For standalone projects, we need to handle the resource panel collapsing and expanding in conjunction
    // with toggling the settings panel when there is at least one tab.
    if (hasTabs) {
      if (isStandaloneCollapsed) {
        dispatch(setIsStandaloneCollapsed(false));
        setIsSettingsOpen(true);
        sendLabAnalyticsEvent('Resource Panel Settings Panel Opened');
      } else {
        // If settngs is currently not open, open settings panel and send analytics event.
        if (!isSettingsOpen) {
          sendLabAnalyticsEvent('Resource Panel Settings Panel Opened');
        }
        setIsSettingsOpen(!isSettingsOpen);
      }
    } else {
      // For standalone projects with no tabs, we toggle the floating settings panel.
      if (!isFloatingSettingsOpen) {
        sendLabAnalyticsEvent('Resource Panel Settings Panel Opened');
      }
      setIsFloatingSettingsOpen(!isFloatingSettingsOpen);
    }
  }, [
    hasTabs,
    isStandaloneCollapsed,
    dispatch,
    isSettingsOpen,
    isFloatingSettingsOpen,
  ]);

  return (
    <>
      <div
        id={id || resourcePanelInstructionsElementId}
        className={classNames(
          styles.resourcePanel,
          className,
          isStandaloneCollapsed && styles.resourcePanelCollapsed,
        )}
      >
        {isOnboardingTourEnabled && <OnboardingTourSteps />}
        {isValidationTourEnabled && (
          <ValidationTourSteps
            hasValidationConditions={hasValidationConditions}
            validationSettings={instructionsProps.validationSettings}
            setCurrentTab={updateTab}
            onValidate={instructionsProps.validationSettings?.onValidate}
          />
        )}
        <div
          className={classNames(
            styles.sidebar,
            isStandaloneCollapsed && styles.collapsed,
          )}
        >
          <div className={styles.topSection}>
            <div className={styles.collapseButtonContainer}>
              {/*
              For standalone projects with at least one tab, we display the collapse/expand.
              We hide this button for standalone projects with no tabs, but the bottom buttons
              will still be available for users to access the settings panel, etc.
            */}
              {isProjectLevel && hasTabs && (
                <Tooltip
                  id="tooltip-collapse"
                  title={isStandaloneCollapsed ? 'Expand' : 'Collapse'}
                  placement="right"
                  leaveDelay={hideTooltipDelayMs}
                  disableInteractive
                  slotProps={{
                    tooltip: {...(theme ? {'data-theme': theme} : {})},
                  }}
                >
                  <Button
                    className={styles.resourcePanelButton}
                    onClick={() => {
                      dispatch(
                        setIsStandaloneCollapsed(!isStandaloneCollapsed),
                      );

                      // If no tab is selected... selected the first tab
                      if (!currentTab) {
                        setCurrentTab(getTypedKeys(availableTabs)[0]);
                      }
                    }}
                    isIconOnly={true}
                    icon={{
                      iconName: isStandaloneCollapsed
                        ? 'arrow-right-from-line'
                        : 'arrow-left-from-line',
                    }}
                    color={'gray'}
                    type={'tertiary'}
                    aria-label={isStandaloneCollapsed ? 'Expand' : 'Collapse'}
                  />
                </Tooltip>
              )}
            </div>
            <nav id={resourcePanelTabsElementId} className={styles.tabs}>
              {getTypedKeys(availableTabs).map(tab => (
                <Tooltip
                  id={`tooltip-${tab}`}
                  title={infoOf(tab).title}
                  placement="right"
                  leaveDelay={hideTooltipDelayMs}
                  disableInteractive
                  slotProps={{
                    tooltip: {...(theme ? {'data-theme': theme} : {})},
                  }}
                  key={`tooltip-${tab}`}
                >
                  <div
                    id={`resource-panel-tab-${tab}`}
                    className={styles.tabSlot}
                  >
                    <Button
                      className={classNames(
                        styles.tabButton,
                        (tab === currentTab || isStandaloneCollapsed) &&
                          styles.selected,
                        tab === Tabs.TeachersOnly && styles.teachersOnlyTab,
                      )}
                      onClick={() => onClickTab(tab)}
                      key={tab}
                      color={'gray'}
                      type={'tertiary'}
                      isIconOnly={true}
                      icon={{
                        iconName: infoOf(tab).icon,
                        iconFamily: kitIcons.has(infoOf(tab).icon)
                          ? 'kit'
                          : undefined,
                      }}
                      aria-label={
                        infoOf(tab).badge
                          ? `${infoOf(tab).title}, ${infoOf(tab).badge}`
                          : infoOf(tab).title
                      }
                    />
                    {infoOf(tab).badge && (
                      <span className={styles.tabBadge} aria-hidden="true" />
                    )}
                  </div>
                </Tooltip>
              ))}
            </nav>
          </div>
          <div
            id={resourcePanelLinksElementId}
            className={classNames(styles.bottomTabs)}
          >
            {extraLinks}
            <ResourcePanelExtraLinks levelId={levelId} theme={theme} />
            {documentationUrl && (
              <IconButtonWithTooltip
                id="documentation"
                label="Documentation"
                icon={{iconName: 'book', iconStyle: 'solid'}}
                type="tertiary"
                color="gray"
                tooltipDirection="onRight"
                href={documentationUrl}
                theme={theme}
                buttonSize="s"
              />
            )}
            {aiTutor && <DisclaimerButton theme={theme} />}
            <CopyrightButton theme={theme} />
            <div ref={settingsButtonRef}>
              <IconButtonWithTooltip
                id="settings"
                label="Settings"
                icon={{iconName: 'gear'}}
                type="tertiary"
                color="gray"
                tooltipDirection="onRight"
                onClick={onClickSettingsButton}
                theme={theme}
                buttonSize="s"
              />
            </div>
          </div>
        </div>
        {!isStandaloneCollapsed && hasTabs && (
          <div className={styles.panels}>
            <PanelContainer
              id={currentTab || 'resource-panel'}
              headerContent={currentTab && infoOf(currentTab).title}
              headerClassName={headerClassName}
              rightHeaderContent={
                // The tutor's own buttons — Clear Chat — replace whatever the
                // lab put here, on the tutor's tab only. A lab's header content
                // is about the lab, and on this tab the header belongs to the
                // conversation.
                currentTab === Tabs.AiTutor && aiTutor ? (
                  <TutorProvider {...aiTutor}>
                    <TutorHeaderButtons />
                  </TutorProvider>
                ) : (
                  rightHeaderContent
                )
              }
            >
              <div className={styles.tabContentContainer}>
                {getTypedKeys(availableTabs).map(tab => (
                  <div
                    key={tab}
                    className={classNames(
                      styles.tabContent,
                      tab !== currentTab && styles.tabContentHidden,
                    )}
                    ref={el => {
                      if (el) {
                        el.inert = tab !== currentTab;
                        // Store ref for AI Tutor and Version History tabs.
                        if (
                          tab === Tabs.AiTutor ||
                          tab === Tabs.VersionHistory
                        ) {
                          tabContentRefs.current[tab] = el;
                        }
                      } else {
                        // Clear ref when element is removed.
                        if (
                          tab === Tabs.AiTutor ||
                          tab === Tabs.VersionHistory
                        ) {
                          tabContentRefs.current[tab] = null;
                        }
                      }
                    }}
                  >
                    {availableTabs[tab]}
                  </div>
                ))}
              </div>
              {(hideInstructionsNavigation ||
                currentTab !== Tabs.Instructions) &&
                !isProjectLevel && (
                  <NavigationArea
                    {...instructionsProps}
                    styleAsBubble={styleNavigationAsBubble}
                    className={styles.navigationFooter}
                  />
                )}
              {isSettingsOpen && hasTabs && (
                <SettingsPanel
                  settings={settings || []}
                  closePanel={() => {
                    setIsSettingsOpen(false);
                  }}
                  appName={appName}
                />
              )}
            </PanelContainer>
          </div>
        )}
      </div>
      {isFloatingSettingsOpen && !hasTabs && (
        <div
          className={styles.floatingSettingsPanelContainer}
          id="floating-settings-panel"
          style={floatingSettingsPanelStyles}
          ref={floatingPanelRef}
        >
          <SettingsPanel
            settings={settings || []}
            closePanel={() => {
              setIsFloatingSettingsOpen(!isFloatingSettingsOpen);
            }}
            appName={appName}
          />
        </div>
      )}
    </>
  );
};

export default ResourcePanel;
