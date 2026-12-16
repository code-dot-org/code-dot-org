import RadioButton from '@code-dot-org/component-library/radioButton';
import {Typography} from '@mui/material';
import classnames from 'classnames';
import _ from 'lodash';
import React from 'react';

import taImage from '@cdo/apps/templates/rubrics/images/ai-teaching-assistant-assign.png';
import experiments from '@cdo/apps/util/experiments';

import moduleStyles from './sections-refresh.module.scss';

/*
This is a file to house the shared pieces of both types of Curriculum
QuickAssign tables, so that the GradeBand and Hoc/Pl tables don't repeat code.
*/

/*
  Responsible for rendering the category headers and calling the next
  function to render the course offerings. This 'key=' uses the header as
  a unique identifier.
*/
export function renderRows(
  courseData,
  sectionCourse,
  updateCourse,
  setSelectedCourseOffering,
  selectedCourseUnavailable
) {
  const headers = Object.keys(courseData);
  return headers.map(header => (
    <tr key={header} className={moduleStyles.courseTableRow}>
      <td className={moduleStyles.courseHeaders}>
        <Typography variant="h5" gutterBottom>
          {header}
        </Typography>
        {renderOfferings(
          courseData[header],
          sectionCourse,
          updateCourse,
          setSelectedCourseOffering,
          selectedCourseUnavailable
        )}
      </td>
    </tr>
  ));
}

/*
  Renders all the radio type inputs within each table. Only one can be
  selected at a time. Selecting one immediately calls updateCourse.
*/
function renderOfferings(
  courseData,
  sectionCourse,
  updateCourse,
  setSelectedCourseOffering,
  selectedCourseUnavailable
) {
  const courseValues = Object.values(courseData);

  return courseValues.map(course => {
    const isSelected = sectionCourse?.courseOfferingId === course.id;
    return (
      <div
        className={classnames(
          moduleStyles.flexDisplay,
          moduleStyles.courseOption
        )}
        key={course.display_name}
      >
        <div>
          <RadioButton
            name={course.display_name}
            label={course.display_name}
            value={course.display_name}
            checked={isSelected}
            onChange={() => {
              updateSectionCourse(updateCourse, course);
              setSelectedCourseOffering(course);
            }}
          />
          {isSelected && selectedCourseUnavailable && (
            <span className={moduleStyles.unavailableLanguageTag}>
              Unavailable for the current language
            </span>
          )}
        </div>
        {course.ai_teaching_assistant_available &&
          !experiments.isEnabled('ta-teacher-panel') && (
            <img
              src={taImage}
              className={moduleStyles.taImage}
              alt="AI Teaching Assistant available"
            />
          )}
      </div>
    );
  });
}

export function updateSectionCourse(updateCourse, course) {
  let courseVersionId;
  const courseVersions = {};
  // The structure of cv is an array with the first item an id and the second
  // item an object of everything. See 'CourseOfferingsTestData' for examples
  course.course_versions.map(cv => {
    courseVersions[cv[1].id] = cv[1];
  });
  if (Object.keys(courseVersions).length === 1) {
    courseVersionId = Object.values(courseVersions)[0].id;
  } else {
    courseVersionId = Object.values(courseVersions)?.find(
      versions => versions.is_recommended
    )?.id;
  }

  // If no recommended version, fall back to the most recent stable version.
  if (courseVersionId === undefined) {
    const stableVersions = Object.values(courseVersions)
      .filter(version => version.is_stable)
      .sort((a, b) => b.key - a.key);
    courseVersionId = stableVersions[0]?.id;
  }

  const courseVersion = courseVersions[courseVersionId];

  updateCourse({
    displayName: course.display_name,
    courseOfferingId: course.id,
    versionId: courseVersionId,
    ...defaultUnitFields(courseVersion),
  });
}

/*
  The unit a newly chosen course version starts on, and the settings that
  come from it.
*/
export function defaultUnitFields(courseVersion) {
  // Same order as the unit dropdown in VersionUnitDropdowns.
  const orderedUnits = _.orderBy(courseVersion?.units, 'position');
  const firstUnit = orderedUnits.find(unit => !unit.hide_within_course);
  // The unit dropdown is shown only for multi-unit courses.
  const isMultiUnit = orderedUnits.length > 1;

  return {
    unitId: isMultiUnit ? firstUnit?.id ?? null : null,
    lessonExtrasAvailable: firstUnit?.lesson_extras_available,
    textToSpeechEnabled: firstUnit?.text_to_speech_enabled,
  };
}
