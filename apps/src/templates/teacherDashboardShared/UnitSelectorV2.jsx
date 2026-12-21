import {MuiSimpleDropdown as SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import classNames from 'classnames';
import PropTypes from 'prop-types';
import React from 'react';
import {connect} from 'react-redux';

import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import {getStore} from '@cdo/apps/redux';
import {
  asyncLoadCoursesWithProgress,
  setUnit,
  getSelectedCourseId,
  getSelectedUnitPosition,
} from '@cdo/apps/redux/unitSelectionRedux';
import {loadUnitProgress} from '@cdo/apps/templates/sectionProgressV2/sectionProgressLoader';
import i18n from '@cdo/locale';

import styles from './unit-selector-v2.module.scss';
import skeletonizeContent from '@cdo/apps/sharedComponents/skeletonize-content.module.scss';

function UnitSelectorV2({
  filterToSelectedCourse = false,
  sectionId,
  unitId,
  courseVersionId,
  courseId,
  unitPosition,
  coursesWithProgress,
  className,
  setUnit,
  asyncLoadCoursesWithProgress,
  isLoadingCourses,
  isLoadingSectionData,
  selectedSectionCourse,
  isLabelVisible = false,
  labelText = i18n.selectUnit(),
  v1Styles = false,
  onUserUnitChange,
}) {
  // Reload courses with progress when selected section changes.
  // Guard on !isLoadingSectionData: sectionId updates before section data
  // arrives, so without this guard the effect fires for the old section,
  // sets isLoadingCoursesWithProgress=true, and blocks the correct section's
  // load when the effect refires.
  React.useEffect(() => {
    if (sectionId && !isLoadingSectionData) {
      asyncLoadCoursesWithProgress();
    }
  }, [sectionId, isLoadingSectionData, asyncLoadCoursesWithProgress]);

  const onSelectUnit = React.useCallback(
    e => {
      const value = e.target.value;
      const [newCourseVersionId, newUnitId] = value
        .split('-')
        .map(id => parseInt(id));
      setUnit(newUnitId, newCourseVersionId);
      const currentState = getStore().getState();
      const newCourseId = getSelectedCourseId(currentState);
      const newUnitPosition = getSelectedUnitPosition(currentState);
      loadUnitProgress(newUnitId, sectionId, newCourseId, newUnitPosition);

      analyticsReporter.sendEvent(EVENTS.PROGRESS_V2_CHANGE_UNIT, {
        sectionId: sectionId,
        oldUnitId: unitId,
        unitId: newUnitId,
      });
      onUserUnitChange?.(newUnitId);
    },
    [unitId, setUnit, sectionId, onUserUnitChange]
  );

  const itemGroups = coursesWithProgress
    .filter(
      version =>
        !filterToSelectedCourse ||
        version.id === selectedSectionCourse ||
        !version.id
    )
    .map(version => ({
      label: version.display_name,
      groupItems: version.units.map(unit => {
        const itemValue = `${version.id}-${unit.id}`;
        return {
          value: itemValue,
          text: unit.name,
        };
      }),
    }));

  const loadingDropdown = () => {
    const skeleton = (
      <div
        className={classNames(
          skeletonizeContent.skeletonizeContent,
          v1Styles ? styles.v1SkeletonDropdown : styles.skeleton
        )}
      />
    );

    if (!isLabelVisible) {
      return skeleton;
    }

    // Keep the label on screen while the course list loads. SimpleDropdown
    // renders it only once there is a <select> to label, so without this the
    // label disappears for the length of the fetch and everything below it
    // jumps down when the dropdown finally arrives. loadingLabel mirrors the
    // dropdown's own label at size="s", so the two are the same height.
    return (
      <div>
        <span className={styles.loadingLabel}>{labelText}</span>
        {skeleton}
      </div>
    );
  };

  if (isLoadingCourses || isLoadingSectionData) {
    return loadingDropdown();
  } else if (!coursesWithProgress || coursesWithProgress.length === 0) {
    return null;
  }

  return (
    <SimpleDropdown
      itemGroups={itemGroups}
      selectedValue={`${courseVersionId}-${unitId}`}
      name="unitSelector"
      onChange={onSelectUnit}
      className={classNames(className, v1Styles && styles.v1Dropdown)}
      isLabelVisible={isLabelVisible}
      size="s"
      dropdownTextThickness="thin"
      id="unit-selector-v2"
      color="gray"
      labelText={labelText}
    />
  );
}

UnitSelectorV2.propTypes = {
  filterToSelectedCourse: PropTypes.bool,
  unitId: PropTypes.number,
  courseVersionId: PropTypes.number,
  courseId: PropTypes.number,
  unitPosition: PropTypes.number,
  sectionId: PropTypes.number,
  coursesWithProgress: PropTypes.array.isRequired,
  setUnit: PropTypes.func.isRequired,
  className: PropTypes.string,
  asyncLoadCoursesWithProgress: PropTypes.func.isRequired,
  isLoadingCourses: PropTypes.bool,
  isLoadingSectionData: PropTypes.bool.isRequired,
  selectedSectionCourse: PropTypes.any,
  isLabelVisible: PropTypes.bool,
  labelText: PropTypes.string,
  v1Styles: PropTypes.bool,
  onUserUnitChange: PropTypes.func,
};

export const UnconnectedUnitSelectorV2 = UnitSelectorV2;

export default connect(
  state => ({
    unitId: state.unitSelection.scriptId,
    courseVersionId: state.unitSelection.courseVersionId,
    courseId: getSelectedCourseId(state),
    unitPosition: getSelectedUnitPosition(state),
    sectionId: state.teacherSections.selectedSectionId,
    coursesWithProgress: state.unitSelection.coursesWithProgress,
    isLoadingCourses: state.unitSelection.isLoadingCoursesWithProgress,
    isLoadingSectionData: state.teacherSections.isLoadingSectionData,
    selectedSectionCourse:
      state.teacherSections.sections[state.teacherSections.selectedSectionId]
        ?.courseVersionId,
  }),
  dispatch => ({
    setUnit(unitId, courseVersionId) {
      dispatch(setUnit(unitId, courseVersionId));
    },
    asyncLoadCoursesWithProgress() {
      dispatch(asyncLoadCoursesWithProgress());
    },
  })
)(UnitSelectorV2);
