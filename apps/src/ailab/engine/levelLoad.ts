import {datasetFileUrl} from './assetPath';
import {TestDataLocations} from './constants';
import {invalidatePendingDatasetLoads} from './datasetLoad';
import {type Dataset, getDatasets} from './datasetManifest';
import {loadDataset} from './loadDataset';
import {
  setMode,
  setStoredDatasets,
  setCurrentPanel,
  setSelectedCSV,
  setSelectedName,
  setReserveLocation,
  setDatasetLayout,
  resetState,
} from './redux';
import {store} from './store';
import train from './train';
import type {Mode} from './types';

/**
 * Prepare the lab for a level.
 */
export const loadLevel = function (
  mode?: Mode,
  storedDatasets: Dataset[] = []
): void {
  invalidatePendingDatasetLoads();
  store.dispatch(resetState());
  train.reset();
  store.dispatch(setMode(mode));
  store.dispatch(setStoredDatasets(storedDatasets));
  processMode(mode, storedDatasets);
};

// Process an optional mode.
const processMode = (
  mode: Mode | undefined,
  storedDatasets: Dataset[]
): void => {
  const reserveLocation = mode?.reserveLastRows
    ? TestDataLocations.END
    : TestDataLocations.RANDOM;
  store.dispatch(setReserveLocation(reserveLocation));
  store.dispatch(setDatasetLayout(mode?.defaultCardView ? 'cards' : 'table'));

  const onlyDatasetId =
    mode?.datasets?.length === 1 ? mode.datasets[0] : undefined;
  if (!onlyDatasetId) {
    store.dispatch(setCurrentPanel('selectDataset'));
    return;
  }

  const item = getDatasets(storedDatasets).find(
    (item: Dataset) => item.id === onlyDatasetId
  );
  if (!item) {
    console.error('AI Lab could not find a dataset to load.');
    return;
  }

  const csvUrl = datasetFileUrl(item.path);
  store.dispatch(setSelectedName(item.name));
  store.dispatch(setSelectedCSV(csvUrl));
  loadDataset(csvUrl, datasetFileUrl(item.metadataPath));

  store.dispatch(setCurrentPanel('datasetView'));
};
