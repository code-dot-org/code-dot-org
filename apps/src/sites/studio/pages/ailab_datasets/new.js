import $ from 'jquery';
import React from 'react';

import DatasetWizard from '@cdo/apps/levelbuilder/ailab-dataset-manager/DatasetWizard';
import {createReactRoot} from '@cdo/apps/util/createReactRoot';
import getScriptData from '@cdo/apps/util/getScriptData';

$(document).ready(function () {
  createReactRoot(
    <DatasetWizard
      existingDatasets={getScriptData('datasets')}
      maxCsvBytes={getScriptData('maxCsvBytes')}
      savedDataset={getScriptData('savedDataset') ?? undefined}
      isBundled={getScriptData('isBundled') ?? undefined}
      legacyLevelNames={getScriptData('legacyLevelNames') ?? undefined}
    />,
    document.getElementById('ailab-dataset-wizard')
  );
});
