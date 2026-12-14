import $ from 'jquery';
import React from 'react';

import DatasetList from '@cdo/apps/levelbuilder/ailab-dataset-manager/DatasetList';
import {createReactRoot} from '@cdo/apps/util/createReactRoot';
import getScriptData from '@cdo/apps/util/getScriptData';

$(document).ready(function () {
  createReactRoot(
    <DatasetList
      datasets={getScriptData('datasets')}
      filters={getScriptData('filters')}
    />,
    document.getElementById('ailab-dataset-list')
  );
});
