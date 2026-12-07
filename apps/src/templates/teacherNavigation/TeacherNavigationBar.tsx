import {MuiSimpleDropdown as SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import {TagProps} from '@code-dot-org/component-library/tags';
import {Typography} from '@mui/material';
import _ from 'lodash';
import React, {useState, useEffect} from 'react';
import {
  generatePath,
  matchPath,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';

import {
  canToggleAiChallenges,
  shouldShowAiChatEssentialAlert,
} from '@cdo/apps/aichat/helpers/aiChatAccess';
import AiDiffFloatingActionButton from '@cdo/apps/aiDifferentiation/AiDiffFloatingActionButton';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import SidebarOption from '@cdo/apps/templates/teacherNavigation/SidebarOption';
import experiments from '@cdo/apps/util/experiments';
import {useAppSelector} from '@cdo/apps/util/reduxHooks';
import {AiDiffContext} from '@cdo/generated-scripts/sharedConstants';
import i18n from '@cdo/locale';

import {selectedSectionSelector} from '../teacherDashboard/teacherSectionsReduxSelectors';
import {Section} from '../teacherDashboard/types/teacherSectionTypes';

import {asyncLoadSelectedSection} from './selectedSectionLoader';
import {
  LABELED_TEACHER_NAVIGATION_PATHS,
  TEACHER_NAVIGATION_PATH_NAMES,
  TEACHER_NAVIGATION_PATHS,
} from './TeacherNavigationPaths';

import styles from './teacher-navigation.module.scss';

const sectionDropdownText = (section: Section) =>
  section.demoType ? `${section.name} (demo)` : section.name;

// The three keys the "Course" sidebar option resolves to, depending on
// whether a course, a unit, or a unit nested in a course is assigned.
const COURSE_OVERVIEW_PATH_KEYS = [
  TEACHER_NAVIGATION_PATH_NAMES.courseOverview,
  TEACHER_NAVIGATION_PATH_NAMES.unitOverview,
  TEACHER_NAVIGATION_PATH_NAMES.nestedUnitOverview,
];

const TeacherNavigationBar: React.FC<{
  showAiChatSettings: boolean;
}> = ({showAiChatSettings}) => {
  const {sections, sectionOrder} = useAppSelector(
    state => state.teacherSections
  );

  const [sectionArray, setSectionArray] = useState<
    {value: string; text: string}[]
  >([]);

  const selectedSection = useAppSelector(selectedSectionSelector);

  const isLoadingSectionData = useAppSelector(
    state => state.teacherSections.isLoadingSectionData
  );

  const teacherAiChatAccessLevel = useAppSelector(
    state => state.currentUser.aiChatAccessLevel
  );

  useEffect(() => {
    const sectionIds =
      !selectedSection || _.includes(sectionOrder, selectedSection.id)
        ? sectionOrder
        : [selectedSection.id, ...sectionOrder];
    const updatedSectionArray = sectionIds
      .map(sectionId => sections[sectionId] || null)
      .filter(section => section !== null)
      .filter(section => {
        return !(section.hidden && section.id !== selectedSection?.id);
      })
      .map(section => ({
        value: section.id.toString(),
        text: sectionDropdownText(section),
      }));

    setSectionArray(updatedSectionArray);
  }, [sections, selectedSection, sectionOrder]);

  const getSectionHeader = (label: string) => {
    return (
      <Typography
        className={styles.sectionHeader}
        component="h2"
        variant="overline2"
        gutterBottom
      >
        {label}
      </Typography>
    );
  };

  const navigate = useNavigate();
  const location = useLocation();
  const urlSectionId = useParams().sectionId;

  const [currentPathName, currentPathObject] = React.useMemo(() => {
    return (
      _.find(
        Object.entries(LABELED_TEACHER_NAVIGATION_PATHS),
        path => !!matchPath(path[1].absoluteUrl, location.pathname)
      ) || [null, null]
    );
  }, [location]);

  React.useEffect(() => {
    if (urlSectionId && parseInt(urlSectionId) !== selectedSection?.id) {
      asyncLoadSelectedSection(urlSectionId);
    }
  }, [urlSectionId, selectedSection?.id]);

  const coursecontentSectionTitle = getSectionHeader(i18n.courseContent());

  let courseContentKeys: (keyof typeof LABELED_TEACHER_NAVIGATION_PATHS)[];
  if (selectedSection?.unitName) {
    if (experiments.isEnabled(experiments.MODULARITY)) {
      courseContentKeys = ['nestedUnitOverview', 'lessonMaterials', 'calendar'];
    } else {
      courseContentKeys = ['unitOverview', 'lessonMaterials', 'calendar'];
    }
  } else {
    courseContentKeys = ['courseOverview', 'lessonMaterials', 'calendar'];
  }

  const performanceSectionTitle = getSectionHeader(i18n.performance());

  const defaultPerformanceContentKeys: (keyof typeof LABELED_TEACHER_NAVIGATION_PATHS)[] =
    [
      'progress',
      'assessments',
      'projects',
      'stats',
      'textResponses',
      'studentSnapshot',
    ];

  const classroomContentSectionTitle = getSectionHeader(i18n.classroom());
  const defaultClassroomContentKeys: (keyof typeof LABELED_TEACHER_NAVIGATION_PATHS)[] =
    ['roster', 'settings'];
  const classroomContentKeys: (keyof typeof LABELED_TEACHER_NAVIGATION_PATHS)[] =
    showAiChatSettings
      ? [...defaultClassroomContentKeys, 'aiChatSettings']
      : defaultClassroomContentKeys;

  const teacherNavigationBarContent = [
    {
      title: coursecontentSectionTitle,
      keys: courseContentKeys,
    },
    {
      title: performanceSectionTitle,
      keys: defaultPerformanceContentKeys,
    },
    {
      title: classroomContentSectionTitle,
      keys: classroomContentKeys,
    },
  ];

  const navigateToDifferentSection = (sectionId: number) => {
    if (currentPathObject?.absoluteUrl) {
      if (
        currentPathObject.url === TEACHER_NAVIGATION_PATHS.courseOverview ||
        currentPathObject.url === TEACHER_NAVIGATION_PATHS.unitOverview ||
        currentPathObject.url === TEACHER_NAVIGATION_PATHS.nestedUnitOverview
      ) {
        let overviewUrl =
          LABELED_TEACHER_NAVIGATION_PATHS.courseOverview.absoluteUrl;
        if (sections[sectionId]?.unitName) {
          if (experiments.isEnabled(experiments.MODULARITY)) {
            overviewUrl =
              LABELED_TEACHER_NAVIGATION_PATHS.nestedUnitOverview.absoluteUrl;
          } else {
            overviewUrl =
              LABELED_TEACHER_NAVIGATION_PATHS.unitOverview.absoluteUrl;
          }
        }
        navigate(
          generatePath(overviewUrl, {
            sectionId: sectionId,
            courseVersionName: sections[sectionId]?.courseVersionName,
            unitName: sections[sectionId]?.unitName,
            unitPosition: sections[sectionId]?.unitPosition,
          })
        );
      } else {
        navigate(
          generatePath(currentPathObject.absoluteUrl, {
            sectionId: sectionId,
            courseVersionName: sections[sectionId]?.courseVersionName,
            unitName: sections[sectionId]?.unitName,
            unitPosition: sections[sectionId]?.unitPosition,
          })
        );
      }

      analyticsReporter.sendEvent(EVENTS.NAVIGATE_TO_SECTION, {
        sectionId: sectionId,
        currentPage: currentPathName,
      });
    }
  };

  const isOptionSelected = React.useCallback(
    (key: string) => {
      return (
        currentPathName === key ||
        (currentPathName === TEACHER_NAVIGATION_PATH_NAMES.courseOverview &&
          key === TEACHER_NAVIGATION_PATH_NAMES.unitOverview) ||
        (currentPathName === TEACHER_NAVIGATION_PATH_NAMES.unitOverview &&
          key === TEACHER_NAVIGATION_PATH_NAMES.courseOverview) ||
        (currentPathName === TEACHER_NAVIGATION_PATH_NAMES.nestedUnitOverview &&
          key === TEACHER_NAVIGATION_PATH_NAMES.courseOverview)
      );
    },
    [currentPathName]
  );

  const shouldShowErrorIcon = React.useCallback(
    (key: string) => {
      if (!selectedSection) {
        return false;
      }
      // Error icon pairs with RequiresAiChatToolsAlert on the AI chat settings page
      if (key === TEACHER_NAVIGATION_PATH_NAMES.aiChatSettings) {
        return shouldShowAiChatEssentialAlert({
          assignedAiChatToolsDependency:
            selectedSection.assignedAiChatToolsDependency,
          sectionAiChatAccessLevel: selectedSection.aiChatAccessLevel,
          teacherAiChatAccessLevel,
        });
      }
      // Error icon pairs with RequiresInaccessibleAiModelsAlert on the course page
      if (COURSE_OVERVIEW_PATH_KEYS.includes(key)) {
        return !!selectedSection.assignedRequiredInaccessibleAiModels;
      }
      return false;
    },
    [selectedSection, teacherAiChatAccessLevel]
  );

  const getTag = (key: string): TagProps | undefined => {
    if (
      selectedSection &&
      key === TEACHER_NAVIGATION_PATH_NAMES.aiChatSettings &&
      !shouldShowErrorIcon(key) &&
      canToggleAiChallenges({
        lessonTutorAvailable: selectedSection.lessonTutorAvailable,
        sectionAiChatAccessLevel: selectedSection.aiChatAccessLevel,
        teacherAiChatAccessLevel,
      })
    ) {
      return {label: 'New', color: 'pink'};
    }
    return undefined;
  };

  const getSidebarOptionsForSection = (
    sidebarKeys: (keyof typeof LABELED_TEACHER_NAVIGATION_PATHS)[]
  ) => {
    if (!selectedSection) {
      return [];
    }
    return sidebarKeys.map(key => (
      <SidebarOption
        key={'ui-test-sidebar-' + key}
        isSelected={isOptionSelected(key)}
        sectionId={selectedSection.id}
        courseVersionName={selectedSection.courseVersionName}
        unitPosition={selectedSection.unitPosition}
        unitName={selectedSection.unitName}
        pathKey={key as keyof typeof LABELED_TEACHER_NAVIGATION_PATHS}
        showErrorIcon={shouldShowErrorIcon(key)}
        tag={getTag(key)}
      />
    ));
  };

  const navbarComponents = teacherNavigationBarContent.map(
    ({title, keys}, index) => {
      const sidebarOptions = getSidebarOptionsForSection(keys);

      return (
        <div key={`section-${index}`}>
          <div className={styles.sidebarSectionHeader}>{title}</div>
          {sidebarOptions}
        </div>
      );
    }
  );

  const aiContext = () => {
    const onProgressPage =
      currentPathObject?.absoluteUrl &&
      currentPathObject.url === TEACHER_NAVIGATION_PATHS.progress;
    if (selectedSection?.courseId && selectedSection?.unitId)
      return {
        type: onProgressPage ? AiDiffContext.PROGRESS : AiDiffContext.UNIT,
        courseId: selectedSection.courseId,
        unitId: selectedSection.unitId,
        sectionId: selectedSection.id,
      };
    if (selectedSection?.courseId)
      return {
        type: onProgressPage ? AiDiffContext.PROGRESS : AiDiffContext.COURSE,
        courseId: selectedSection.courseId,
        sectionId: selectedSection.id,
      };
    if (selectedSection?.unitId)
      return {
        type: onProgressPage ? AiDiffContext.PROGRESS : AiDiffContext.UNIT,
        unitId: selectedSection.unitId,
        sectionId: selectedSection.id,
      };
    return {
      type: AiDiffContext.GENERAL,
    };
  };

  return (
    <nav className={styles.sidebarContainer} id="ui-test-teacher-sidebar">
      <div className={styles.sidebarContent}>
        <Typography
          className={styles.sectionHeader}
          component="h2"
          variant="overline2"
          gutterBottom
        >
          {i18n.classSections()}
        </Typography>
        <SimpleDropdown
          items={sectionArray}
          onChange={event =>
            navigateToDifferentSection(parseInt(event.target.value))
          }
          labelText=""
          size="m"
          selectedValue={String(selectedSection?.id)}
          className={styles.sectionDropdown}
          name="section-dropdown"
          id="uitest-sidebar-section-dropdown"
          color="gray"
          disabled={isLoadingSectionData || !selectedSection}
        />
        {navbarComponents.map(component => component)}
      </div>
      {experiments.isEnabled('ai-differentiation') && (
        <AiDiffFloatingActionButton
          context={aiContext()}
          scriptName={selectedSection?.courseVersionName}
        />
      )}
    </nav>
  );
};

export default TeacherNavigationBar;
