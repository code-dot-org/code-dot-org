import Checkbox from '@code-dot-org/component-library/checkbox';
import {Typography} from '@mui/material';
import _ from 'lodash';
import PropTypes from 'prop-types';
import React, {useState, useEffect, useCallback, useMemo, useRef} from 'react';

import AssigningAvailableAiChatToolsAlert from '@cdo/apps/aiComponentLibrary/aiChatToolsDependencyAlerts/AssigningAvailableAiChatToolsAlert';
import AssigningEssentialAiChatToolsAlert from '@cdo/apps/aiComponentLibrary/aiChatToolsDependencyAlerts/AssigningEssentialAiChatToolsAlert';
import {queryParams} from '@cdo/apps/code-studio/utils';
import DCDO from '@cdo/apps/dcdo';
import {
  CourseOfferingCurriculumTypes as curriculumTypes,
  ParticipantAudience,
} from '@cdo/apps/generated/curriculum/sharedCourseConstants';
import {useLocalization} from '@cdo/apps/localization';
import {EVENTS, EXPERIMENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import statsigReporter from '@cdo/apps/metrics/StatsigReporter';
import Spinner from '@cdo/apps/sharedComponents/Spinner';
import experiments from '@cdo/apps/util/experiments';
import {
  AiChatToolsDependency,
  LocalizeToI18nLocales,
  LocaleFallbacks,
} from '@cdo/generated-scripts/sharedConstants';
import i18n from '@cdo/locale';

import CurriculumQuickAssignTopRow from './CurriculumQuickAssignTopRow';
import QuickAssignTable from './QuickAssignTable';
import {updateSectionCourse} from './QuickAssignTableHelpers';
import QuickAssignTableHocPl from './QuickAssignTableHocPl';
import RecommendedCoursesBanner from './RecommendedCoursesBanner';
import VersionUnitDropdowns from './VersionUnitDropdowns';

import moduleStyles from './sections-refresh.module.scss';

export const MARKETING_AUDIENCE = {
  ELEMENTARY: 'elementary',
  MIDDLE: 'middle',
  HIGH: 'high',
  HOC: 'hoc',
  HOAI: 'hoai',
  PL: 'pl',
};
const CURRICULUM_TYPES_FOR_AUDIENCE = {
  [MARKETING_AUDIENCE.HIGH]: [
    curriculumTypes.course,
    curriculumTypes.standalone_unit,
    curriculumTypes.module,
  ],
  [MARKETING_AUDIENCE.MIDDLE]: [
    curriculumTypes.course,
    curriculumTypes.standalone_unit,
    curriculumTypes.module,
  ],
  [MARKETING_AUDIENCE.ELEMENTARY]: [
    curriculumTypes.course,
    curriculumTypes.module,
  ],
  [MARKETING_AUDIENCE.HOC]: null,
  [MARKETING_AUDIENCE.HOAI]: null,
  [MARKETING_AUDIENCE.PL]: null,
};

export default function CurriculumQuickAssign({
  isNewSection,
  updateSection,
  sectionCourse,
  initialParticipantType,
  courseFilters,
  setIsEditInProgress = () => {},
  onRecommendedCoursesChange = () => {},
  onCourseSelectionChange = () => {},
}) {
  const locale = useLocalization();
  const [courseOfferings, setCourseOfferings] = useState(null);
  const [filteredCourseOfferings, setFilteredCourseOfferings] = useState(null);
  const [decideLater, setDecideLater] = useState(false);
  const [marketingAudience, setMarketingAudience] = useState('');
  const [selectedCourseOffering, setSelectedCourseOffering] = useState();
  const [isLoading, setIsLoading] = useState(true);
  const [isSelectionAvailableInLocale, setIsSelectionAvailableInLocale] =
    useState(true);
  const [recommendedCourses, setRecommendedCourses] = useState(null);

  const participantType = isNewSection
    ? queryParams('participantType')
    : initialParticipantType;

  const showPlOfferings = participantType !== ParticipantAudience.student;

  // Show the recommended courses banner only on new sections with the DCDO on, to the Statsig test group or users with the show-curriculum-recs flag.
  const isEligibleForRecommendations =
    isNewSection && DCDO.get('curriculum-quick-assign-recs-enabled', false);
  const hasRecommendationsFlag = experiments.isEnabled('show-curriculum-recs');
  const [isInRecommendationsTestGroup, setIsInRecommendationsTestGroup] =
    useState(false);

  useEffect(() => {
    if (!isEligibleForRecommendations || hasRecommendationsFlag) return;
    statsigReporter
      .getIsInExperimentAsync(
        EXPERIMENTS.ASSIGNING_RECOMMENDED_CURRICULUM.name,
        EXPERIMENTS.ASSIGNING_RECOMMENDED_CURRICULUM.parameter,
        false
      )
      .then(setIsInRecommendationsTestGroup);
  }, [isEligibleForRecommendations, hasRecommendationsFlag]);

  const showCourseRecommendations =
    isEligibleForRecommendations &&
    (isInRecommendationsTestGroup || hasRecommendationsFlag);

  const updateCourse = useCallback(
    course => updateSection('course', course),
    [updateSection]
  );

  // Retrieve course offerings on mount and convert to JSON
  useEffect(() => {
    fetch(
      `/course_offerings/quick_assign_course_offerings?participantType=${participantType}`
    )
      .then(response => response.json())
      .then(data => setCourseOfferings(data));
  }, [participantType]);

  useEffect(() => {
    if (!isEligibleForRecommendations) return;
    fetch('/course_offerings/recommended_course_offerings')
      .then(response => response.json())
      .then(data => setRecommendedCourses(data));
  }, [isEligibleForRecommendations]);

  useEffect(() => {
    // Filter the offerings based on the filters provided
    const filterOfferings = data => {
      if (!data) return data;

      const filterLocales = [];

      if (courseFilters?.currentLocale) {
        filterLocales.push(LocalizeToI18nLocales[locale] || locale);
      } else if (courseFilters?.language) {
        filterLocales.push(courseFilters?.language);
      }

      if (filterLocales.length) {
        filterLocales.push(
          ...filterLocales
            .map(locale => LocaleFallbacks[locale])
            .filter(Boolean)
        );

        let selectionAvailableInLocale = false;
        const matchesLocale = versionInfo =>
          filterLocales.some(locale =>
            versionInfo.locale_codes.includes(locale)
          );

        // Crawl data and remove any courses / versions that are not available
        // in the requested language.
        for (const levelInfo of Object.values(data)) {
          // For each level (elementary, middle, high, hoc, etc), go through the categories
          for (const [categoryKey, categoryInfo] of Object.entries(levelInfo)) {
            // Here, we are listing the category (Course, Module, etc)
            // Now for each course, we go through the versions and filter out only ones
            // matching the requested language (CS Fundamentals, Express, etc)
            if (Array.isArray(categoryInfo)) {
              for (const courseInfo of categoryInfo) {
                // These will be the course info blocks which are a tuple of the id and then metadata.
                courseInfo.course_versions = courseInfo.course_versions.filter(
                  ([_, versionInfo]) => {
                    const inLocale = matchesLocale(versionInfo);
                    if (versionInfo.id === sectionCourse?.versionId) {
                      selectionAvailableInLocale = inLocale;
                      // Always keep the version already assigned to this
                      // section, even if it isn't offered in the language.
                      return true;
                    }
                    return inLocale;
                  }
                );
              }

              // Truncate any courses within the category that aren't matching our filter
              levelInfo[categoryKey] = categoryInfo.filter(
                courseInfo => courseInfo.course_versions.length > 0
              );
              // Get rid the category if there are no courses under it anymore
              if (levelInfo[categoryKey].length === 0) {
                delete levelInfo[categoryKey];
              }
            } else {
              for (const [key, unitGroupInfo] of Object.entries(categoryInfo)) {
                for (const courseInfo of unitGroupInfo) {
                  // These will be the course info blocks which are a tuple of the id and then metadata.
                  courseInfo.course_versions =
                    courseInfo.course_versions.filter(([_, versionInfo]) => {
                      const inLocale = matchesLocale(versionInfo);
                      if (versionInfo.id === sectionCourse?.versionId) {
                        selectionAvailableInLocale = inLocale;
                        // Keep the section's currently assigned version even if
                        // it isn't offered in the requested language.
                        return true;
                      }
                      return inLocale;
                    });
                }

                // Truncate any courses within the unit that aren't matching our filter
                categoryInfo[key] = unitGroupInfo.filter(
                  courseInfo => courseInfo.course_versions.length > 0
                );
                // Get rid of the whole unit group if it has no courses
                if (categoryInfo[key].length === 0) {
                  delete categoryInfo[key];
                }
              }
            }
          }
        }

        setIsSelectionAvailableInLocale(selectionAvailableInLocale);
      } else {
        // No locale filter active, so the selection is trivially available.
        setIsSelectionAvailableInLocale(true);
      }

      return data;
    };

    setFilteredCourseOfferings(filterOfferings(courseOfferings));
  }, [
    courseOfferings,
    locale,
    courseFilters?.currentLocale,
    courseFilters?.language,
    sectionCourse?.versionId,
  ]);

  const getCoursesForAudience = useCallback(
    audience => {
      const curriculumTypes = CURRICULUM_TYPES_FOR_AUDIENCE[audience];

      if (!curriculumTypes) {
        // hoc and pl have no curriculum types and just have a list of curriculum in filteredCourseOfferings
        return Object.values(filteredCourseOfferings[audience]).flatMap(
          courseSection => Object.values(courseSection)
        );
      }

      // return a flattened array of all courses for the given audience
      return _.flatten(
        curriculumTypes.flatMap(curriculumType => {
          if (filteredCourseOfferings[audience][curriculumType]) {
            return Object.values(
              filteredCourseOfferings[audience][curriculumType]
            );
          }
          return [];
        })
      );
    },
    [filteredCourseOfferings]
  );

  const findCourseOffering = useCallback(
    courseOfferingId =>
      filteredCourseOfferings &&
      Object.keys(filteredCourseOfferings)
        .flatMap(audience => getCoursesForAudience(audience))
        .find(course => course.id === courseOfferingId),
    [filteredCourseOfferings, getCoursesForAudience]
  );

  // A recommended card's Assign selects a quick-assign offering, so show only those that are assignable
  const assignableRecommendedCourses = useMemo(
    () =>
      recommendedCourses?.filter(course =>
        findCourseOffering(course.course_offering_id)
      ) || [],
    [recommendedCourses, findCourseOffering]
  );

  const isBannerShown =
    showCourseRecommendations && assignableRecommendedCourses.length > 0;

  useEffect(() => {
    if (!isEligibleForRecommendations) return;
    onRecommendedCoursesChange(assignableRecommendedCourses);
  }, [
    isEligibleForRecommendations,
    assignableRecommendedCourses,
    onRecommendedCoursesChange,
  ]);

  const hasReportedBanner = useRef(false);
  useEffect(() => {
    if (!isBannerShown || hasReportedBanner.current) return;
    hasReportedBanner.current = true;
    analyticsReporter.sendEvent(
      EVENTS.RECOMMENDED_COURSES_SECTION_SETUP_VISITED
    );
  }, [isBannerShown]);

  const toggleRecommendedCourse = course => {
    const offering = findCourseOffering(course.course_offering_id);
    const isAssigned = sectionCourse?.courseOfferingId === offering.id;
    analyticsReporter.sendEvent(EVENTS.RECOMMENDED_COURSE_TILE_CLICKED, {
      course_name: course.key,
      action: isAssigned ? 'unassign' : 'assign',
    });
    if (isAssigned) {
      updateCourse({});
      setSelectedCourseOffering(null);
      onCourseSelectionChange(null);
    } else {
      setDecideLater(false);
      setSelectedCourseOffering(offering);
      updateSectionCourse(updateCourse, offering);
      onCourseSelectionChange({source: 'card', courseKey: offering.key});
    }
    setIsEditInProgress(true);
  };

  const selectedSectionFromAudience = useCallback(
    audience => {
      return _.find(
        getCoursesForAudience(audience),
        course => sectionCourse?.courseOfferingId === course.id
      );
    },
    [sectionCourse, getCoursesForAudience]
  );

  const getSelectedCourseOffering = useCallback(() => {
    for (const audience of Object.keys(filteredCourseOfferings)) {
      const selectedCourse = selectedSectionFromAudience(audience);
      if (selectedCourse) {
        return {course: selectedCourse, audience};
      }
    }

    return null;
  }, [filteredCourseOfferings, selectedSectionFromAudience]);

  useEffect(() => {
    if (!filteredCourseOfferings) return;
    if (!isNewSection) {
      const determineSelectedCourseOffering = () => {
        const selection = getSelectedCourseOffering();

        if (selection) {
          setSelectedCourseOffering(selection.course);
          updateSectionCourseForExistingSections(selection.course);
          setMarketingAudience(selection.audience);
          return;
        }
      };

      if (!selectedCourseOffering) {
        determineSelectedCourseOffering(filteredCourseOfferings);
        setIsLoading(false);
      }
      isNewSection && setIsLoading(false);
    }
  }, [
    filteredCourseOfferings,
    isNewSection,
    sectionCourse,
    selectedCourseOffering,
    updateSection,
    updateSectionCourseForExistingSections,
    getSelectedCourseOffering,
  ]);

  const updateSectionCourseForExistingSections = useCallback(
    course => {
      const courseVersions = {};
      // The structure of cv is an array with the first item an id and the second
      // item an object of everything. See 'CourseOfferingsTestData' for examples
      course.course_versions.map(cv => {
        courseVersions[cv[1].id] = cv[1];
      });

      const courseVersionId = sectionCourse.versionId;
      const courseVersion = courseVersions[courseVersionId];

      const targetUnit = courseVersion?.units[sectionCourse.unitId];

      const updateSectionData = {
        displayName: course.display_name,
        courseOfferingId: course.id,
        versionId: courseVersionId,
        unitId: sectionCourse.unitId,
        lessonExtrasAvailable: targetUnit?.lesson_extras_available,
        textToSpeechEnabled: targetUnit?.text_to_speech_enabled,
      };

      updateCourse(updateSectionData);
    },
    [updateCourse, sectionCourse]
  );

  /*
    When toggling 'decide later', erase any selected course assignment.
    Leave the marketing audience alone to prevent toggling of the table that
    might be jarring to the user.
  */
  const toggleDecideLater = () => {
    if (isBannerShown) {
      let action = decideLater
        ? 'decide_later_unchecked'
        : 'decide_later_checked';
      if (selectedCourseOffering) action = 'clear_assigned_curriculum';
      analyticsReporter.sendEvent(EVENTS.DECIDE_LATER_CHECKBOX_CLICKED, {
        action,
      });
    }
    onCourseSelectionChange(null);

    // User clicked "Clear assigned curriculum"
    if (selectedCourseOffering) {
      setDecideLater(false);
    }

    // User clicked "Decide later"
    else {
      setDecideLater(!decideLater);
    }

    setIsEditInProgress(true);
    updateCourse({});
    setSelectedCourseOffering(null);
  };

  // To distinguish between types of tables: HOC & PL vs Grade Bands
  const SelectedQuickAssignTable =
    marketingAudience === MARKETING_AUDIENCE.HOC ||
    marketingAudience === MARKETING_AUDIENCE.HOAI ||
    marketingAudience === MARKETING_AUDIENCE.PL
      ? QuickAssignTableHocPl
      : QuickAssignTable;

  const aiChatToolsDependency = selectedCourseOffering
    ? selectedCourseOffering.ai_chat_tools_dependency
    : AiChatToolsDependency.NONE;

  return (
    <div className={moduleStyles.containerWithMarginTop}>
      {isLoading && !isNewSection ? (
        <>
          <Typography variant="h3" gutterBottom>
            {i18n.assignCurriculum()}
          </Typography>
          <div className={moduleStyles.loadingSpinner}>
            <Spinner />
          </div>
        </>
      ) : (
        <>
          <div>
            <Checkbox
              id="decide-later"
              name="decide-later"
              className={moduleStyles.decideLaterCheckbox}
              label={
                selectedCourseOffering
                  ? i18n.clearAssignedCurriculum()
                  : i18n.decideLater()
              }
              checked={decideLater}
              onChange={toggleDecideLater}
            />
            <Typography variant="h3" gutterBottom>
              {i18n.assignCurriculum()}
            </Typography>
            {isBannerShown && (
              <RecommendedCoursesBanner
                recommendedCourses={assignableRecommendedCourses}
                isEnglish={locale.startsWith('en')}
                assignedCourseOfferingId={sectionCourse?.courseOfferingId}
                onAssignClick={toggleRecommendedCourse}
              />
            )}
            <Typography variant="body2" gutterBottom>
              {i18n.useDropdownMessage()}
            </Typography>
          </div>
          <CurriculumQuickAssignTopRow
            showPlOfferings={showPlOfferings}
            marketingAudience={marketingAudience}
            updateMarketingAudience={setMarketingAudience}
          />
          {marketingAudience && filteredCourseOfferings && (
            <SelectedQuickAssignTable
              marketingAudience={marketingAudience}
              courseOfferings={filteredCourseOfferings}
              setSelectedCourseOffering={offering => {
                setDecideLater(false);
                setSelectedCourseOffering(offering);
                onCourseSelectionChange({
                  source: 'quick_assign_table',
                  courseKey: offering.key,
                });
              }}
              updateCourse={value => {
                updateCourse(value);
                setIsEditInProgress(true);
              }}
              sectionCourse={sectionCourse}
              isNewSection={isNewSection}
              selectedCourseUnavailable={!isSelectionAvailableInLocale}
            />
          )}
          {marketingAudience && (
            <VersionUnitDropdowns
              courseOffering={selectedCourseOffering}
              updateCourse={value => {
                updateCourse(value);
                setIsEditInProgress(true);
              }}
              sectionCourse={sectionCourse}
              isNewSection={isNewSection}
            />
          )}
          {aiChatToolsDependency === AiChatToolsDependency.ESSENTIAL && (
            <AssigningEssentialAiChatToolsAlert />
          )}
          {aiChatToolsDependency === AiChatToolsDependency.AVAILABLE && (
            <AssigningAvailableAiChatToolsAlert />
          )}
        </>
      )}
    </div>
  );
}

CurriculumQuickAssign.propTypes = {
  updateSection: PropTypes.func.isRequired,
  sectionCourse: PropTypes.object,
  isNewSection: PropTypes.bool,
  initialParticipantType: PropTypes.string,
  courseFilters: PropTypes.object,
  setIsEditInProgress: PropTypes.func,
  // Called with the assignable recommended courses, whether or not the banner shows them.
  onRecommendedCoursesChange: PropTypes.func,
  // Called with {source: 'card'|'quick_assign_table', courseKey}, or null when the course is cleared.
  onCourseSelectionChange: PropTypes.func,
};
