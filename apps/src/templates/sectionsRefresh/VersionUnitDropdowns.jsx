import _ from 'lodash';
import PropTypes from 'prop-types';
import React from 'react';

import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import i18n from '@cdo/locale';

import AssignmentVersionSelector from '../teacherDashboard/AssignmentVersionSelector';

import {defaultUnitFields} from './QuickAssignTableHelpers';

import moduleStyles from './sections-refresh.module.scss';

export default function VersionUnitDropdowns({
  courseOffering,
  updateCourse,
  sectionCourse,
  isNewSection,
}) {
  const VERSION_ID = 'versionId';
  const noAssignment = '__noAssignment__';

  const updateCourseVersion = id => {
    updateCourse({
      ...sectionCourse,
      [VERSION_ID]: id,
      ...defaultUnitFields(prepareCourseVersions()[id]),
    });
  };

  const prepareCourseVersions = () => {
    const versionObject = {};
    courseOffering?.course_versions.map(cv => {
      versionObject[cv[1].id] = cv[1];
    });
    return versionObject;
  };

  const selectedCourseVersionObject =
    prepareCourseVersions()[sectionCourse?.versionId];

  const orderedUnits = _.orderBy(
    selectedCourseVersionObject?.units,
    'position'
  );
  const selectableUnits = orderedUnits.filter(
    unit => !unit.hide_within_course || unit.id === sectionCourse?.unitId
  );

  const selectedUnitId = sectionCourse?.unitId
    ? sectionCourse.unitId
    : noAssignment;

  const sendUnitChangedEvent = unitPath => {
    analyticsReporter.sendEvent(EVENTS.COURSE_UNIT_CHANGED_IN_DROPDOWN, {
      course_name: courseOffering?.key,
      unit_path: unitPath,
      page: isNewSection ? 'section_setup' : 'section_settings',
    });
  };

  const onChangeUnit = event => {
    if (event.target.value === noAssignment) {
      sendUnitChangedEvent(null);
      updateCourse({...sectionCourse, unitId: null});
    } else {
      const unitId = Number(event.target.value);
      const selectedUnit = Object.values(orderedUnits).find(
        unit => unit.id === unitId
      );
      sendUnitChangedEvent(selectedUnit.path);
      updateCourse({
        ...sectionCourse,
        unitId: unitId,
        lessonExtrasAvailable: selectedUnit.lesson_extras_available,
        textToSpeechEnabled: selectedUnit.text_to_speech_enabled,
      });
    }
  };

  return (
    <div className={moduleStyles.buttonRow}>
      <div className={moduleStyles.buttonsInRow}>
        {Object.values(prepareCourseVersions()).length > 1 &&
          courseOffering && (
            <AssignmentVersionSelector
              selectedCourseVersionId={sectionCourse.versionId}
              courseVersions={prepareCourseVersions()}
              onChangeVersion={id => updateCourseVersion(id)}
            />
          )}
        {sectionCourse?.versionId &&
          orderedUnits.length > 1 &&
          selectableUnits.length > 0 && (
            <span className={moduleStyles.unitDropdown}>
              <div className={moduleStyles.unitDropdownLabel}>
                {i18n.startWithUnit()}
              </div>
              <select
                id="uitest-secondary-assignment"
                value={selectedUnitId}
                onChange={onChangeUnit}
              >
                {selectableUnits.map(unit => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
                <option value={noAssignment} />
              </select>
            </span>
          )}
      </div>
    </div>
  );
}

VersionUnitDropdowns.propTypes = {
  courseOffering: PropTypes.object,
  updateCourse: PropTypes.func.isRequired,
  sectionCourse: PropTypes.object,
  isNewSection: PropTypes.bool,
};
