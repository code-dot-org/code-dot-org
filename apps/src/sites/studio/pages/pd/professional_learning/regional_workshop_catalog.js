import $ from 'jquery';
import React from 'react';

import RegionalWorkshopCatalog from '@cdo/apps/code-studio/pd/professional_learning/RegionalWorkshopCatalog';
import WorkshopCatalog from '@cdo/apps/code-studio/pd/professional_learning/WorkshopCatalog';
import {createReactRoot} from '@cdo/apps/util/createReactRoot';
import experiments from '@cdo/apps/util/experiments';
import getScriptData from '@cdo/apps/util/getScriptData';

$(() => {
  const zipFromSchoolInfo = getScriptData('zipFromSchoolInfo');
  createReactRoot(
    experiments.isEnabled(experiments.UNIFIED_WORKSHOP_CATALOG) ? (
      <WorkshopCatalog zipFromSchoolInfo={zipFromSchoolInfo} />
    ) : (
      <RegionalWorkshopCatalog
        nationalWorkshops={getScriptData('nationalWorkshops')}
        zipFromSchoolInfo={zipFromSchoolInfo}
      />
    ),
    document.getElementById('regional-workshop-catalog')
  );
});
