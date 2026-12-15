import classNames from 'classnames';
import React, {useState} from 'react';

import {useVerticalLayout} from '@cdo/apps/lab2/hooks/useVerticalLayout';
import {getAppOptionsIsBuildingQuizQuestions} from '@cdo/apps/lab2/projects/utils';
import {LabProps} from '@cdo/apps/lab2/types';
import ResourcePanel from '@cdo/apps/lab2/views/components/Instructions/ResourcePanel';
import ResizeBar from '@cdo/apps/lab2/views/components/layout/ResizeBar';
import {useAppSelector} from '@cdo/apps/util/reduxHooks';

import useQuizAttemptView from './attempt/useQuizAttemptView';
import useQuizBuilderView from './builder/useQuizBuilderView';
import {QuizViewContent} from './types';

import styles from './quiz-view.module.scss';

const RESOURCE_PANEL_MIN_WIDTH = 350;
const CONTENT_MIN_WIDTH = 300;

// Renders one mode's component, so only that mode's hooks ever run.
const QuizView: React.FunctionComponent<LabProps> = props =>
  getAppOptionsIsBuildingQuizQuestions() ? (
    <QuizBuilderView {...props} />
  ) : (
    <QuizAttemptView {...props} />
  );

const QuizBuilderView: React.FunctionComponent<LabProps> = props => (
  <QuizLayout
    levelProperties={props.levelProperties}
    {...useQuizBuilderView(props)}
  />
);

const QuizAttemptView: React.FunctionComponent<LabProps> = props => (
  <QuizLayout
    levelProperties={props.levelProperties}
    {...useQuizAttemptView(props)}
  />
);

type QuizLayoutProps = Pick<LabProps, 'levelProperties'> & QuizViewContent;

// Shared shell for both quiz modes - build and attempt.
const QuizLayout: React.FunctionComponent<QuizLayoutProps> = ({
  levelProperties,
  resourcePanelProps,
  workspaceContent,
}) => {
  const [hasResourcePanelTabs, setHasResourcePanelTabs] = useState(false);
  const isResourcePanelCollapsed = useAppSelector(
    state => state.lab2View.isStandaloneCollapsed
  );
  const isResourcePanelExpanded =
    hasResourcePanelTabs && !isResourcePanelCollapsed;

  const {
    leftPanelWidth: sidebarWidth,
    leftPanelSeparatorProps: sidebarSeparatorProps,
    leftPanelDragging: isSidebarResizing,
  } = useVerticalLayout({
    leftPanel: {
      minWidth: RESOURCE_PANEL_MIN_WIDTH,
      initialWidth: RESOURCE_PANEL_MIN_WIDTH,
      name: 'resourcePanel',
    },
    rightPanel: {
      minWidth: CONTENT_MIN_WIDTH,
      initialWidth: CONTENT_MIN_WIDTH,
      name: 'content',
    },
    appName: 'quiz',
  });

  return (
    <div className={styles.quiz}>
      <div
        className={classNames(
          styles.resourcePanel,
          !isResourcePanelExpanded && styles.resourcePanelCollapsed
        )}
        style={isResourcePanelExpanded ? {width: sidebarWidth} : undefined}
      >
        <ResourcePanel
          levelProperties={levelProperties}
          isRunning={false}
          hasRun={false}
          hasEdited={false}
          hideAllNavigation
          collapsible
          onHasTabsChange={setHasResourcePanelTabs}
          {...resourcePanelProps}
        />
      </div>
      {isResourcePanelExpanded ? (
        <ResizeBar
          isVertical
          isDragging={isSidebarResizing}
          separatorProps={sidebarSeparatorProps}
        />
      ) : (
        <div className={styles.divider} />
      )}
      <div className={styles.content}>{workspaceContent}</div>
    </div>
  );
};

export default QuizView;
