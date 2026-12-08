import {MuiActionDropdown as ActionDropdown} from '@code-dot-org/component-library/dropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import React from 'react';

import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import i18n from '@cdo/locale';

import {RESOURCE_ICONS} from './ResourceIconType';

type UnitResourcesDropdownProps = {
  unitNumber?: number | null;
  hasNumberedUnits?: boolean;
  scriptOverviewPdfUrl: string;
  scriptResourcesPdfUrl: string;
  disabled?: boolean;
};

const UnitResourcesDropdown: React.FC<UnitResourcesDropdownProps> = ({
  unitNumber,
  hasNumberedUnits,
  scriptOverviewPdfUrl,
  scriptResourcesPdfUrl,
  disabled = false,
}) => {
  const downloadLessonPlansLabel =
    hasNumberedUnits && unitNumber
      ? i18n.downloadUnitXLessonPlans({unitNumber: unitNumber})
      : i18n.downloadUnitLessonPlans();
  const downloadHandoutsLabel =
    hasNumberedUnits && unitNumber
      ? i18n.downloadUnitXHandouts({unitNumber: unitNumber})
      : i18n.downloadUnitHandouts();

  const dropdownOptions = [
    {
      value: 'download-lesson-plans',
      label: downloadLessonPlansLabel,
      icon: {iconName: RESOURCE_ICONS.LESSON_PLAN.icon},
      onClick: () => {
        window.location.href = scriptOverviewPdfUrl;

        analyticsReporter.sendEvent(
          EVENTS.LESSON_MATERIALS_DOWNLOAD_ALL_LESSON_PLANS
        );
      },
    },
    {
      value: 'download-resources',
      label: downloadHandoutsLabel,
      icon: {iconName: RESOURCE_ICONS.GOOGLE_DOC.icon},
      onClick: () => {
        window.location.href = scriptResourcesPdfUrl;
        analyticsReporter.sendEvent(
          EVENTS.LESSON_MATERIALS_DOWNLOAD_ALL_HANDOUTS
        );
      },
    },
  ];

  return (
    // eslint-disable-next-line react/forbid-dom-props
    <div data-testid={'unit-resources-download-dropdown'}>
      <ActionDropdown
        name="view-options"
        labelText="View unit options dropdown"
        options={dropdownOptions}
        size="s"
        disabled={disabled}
        menuPlacement="right"
        useIconButton
        triggerButtonProps={{
          color: 'tertiary',
          variant: 'outlined',
          children: (
            <FontAwesomeV6Icon iconName="ellipsis-vertical" iconStyle="solid" />
          ),
        }}
      />
    </div>
  );
};

export default UnitResourcesDropdown;
