import {act, fireEvent, screen, within} from '@testing-library/react';
import {createElement} from 'react';
import {createStore} from 'redux';

import {setAssetPath} from '@cdo/apps/ailab/engine/assetPath';
import {getAvailableDatasets} from '@cdo/apps/ailab/engine/datasetManifest';
import I18n from '@cdo/apps/ailab/engine/i18n';
import {
  loadDataset,
  loadUploadedDataset,
} from '@cdo/apps/ailab/engine/loadDataset';
import rootReducer, {
  setInvalidData,
  setMode,
  setSelectedCSV,
  setStoredDatasets,
} from '@cdo/apps/ailab/engine/redux';
import SelectDataset from '@cdo/apps/ailab/engine/UIComponents/SelectDataset';

import {renderWithProviders} from './renderWithProviders';

jest.mock('@cdo/apps/ailab/engine/loadDataset');

const UPLOAD_NAME = 'mydataset.csv';

function renderPicker(csvfile, mode, storedDatasets = []) {
  const store = createStore(rootReducer);
  store.dispatch(setMode(mode));
  store.dispatch(setStoredDatasets(storedDatasets));
  if (csvfile) {
    store.dispatch(setSelectedCSV(csvfile));
  }
  return renderWithProviders(createElement(SelectDataset), {store});
}

const SAVED_NAME = 'Backyard Birds';

const savedDataset = (id, isToy = false) => ({
  id,
  name: SAVED_NAME,
  isToy,
  path: `/ailab_datasets/${id}/csv?v=1`,
  metadataPath: `/ailab_datasets/${id}/metadata?v=1`,
  rowCount: 2,
});

const savedTile = () => screen.queryByText(SAVED_NAME)?.closest('button');

const chip = () => screen.queryByRole('button', {name: UPLOAD_NAME});
const removeButton = () =>
  screen.queryByRole('button', {name: `Remove ${UPLOAD_NAME}`});
const clickFirstTile = () =>
  fireEvent.click(
    screen.getByText(getAvailableDatasets()[0].name).closest('button')
  );

describe('SelectDataset', () => {
  beforeEach(() => I18n.initI18n());
  afterEach(() => {
    I18n.reset();
    jest.clearAllMocks();
  });

  test('shows no file chip for a curated dataset', () => {
    renderPicker('datasets/songs.csv');
    expect(screen.queryByRole('button', {name: /^Remove /})).toBeNull();
  });

  test('selects a newly uploaded file', () => {
    const {container, store} = renderPicker();
    const file = new File(['a,b\n1,2'], UPLOAD_NAME);
    // The file input hides behind the Upload button, out of reach of role queries.
    // eslint-disable-next-line no-restricted-properties
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: {files: [file]},
    });
    expect(store.getState().csvfile).toBe(file);
    expect(loadUploadedDataset).toHaveBeenCalledWith(file);
    expect(chip().getAttribute('aria-pressed')).toBe('true');
  });

  test('keeps the upload while browsing our datasets', () => {
    const {store} = renderPicker(new File(['a,b\n1,2'], UPLOAD_NAME));
    clickFirstTile();
    expect(typeof store.getState().csvfile).toBe('string');
    expect(chip().getAttribute('aria-pressed')).toBe('false');
  });

  test('reselects the upload from the chip', () => {
    const file = new File(['a,b\n1,2'], UPLOAD_NAME);
    const {store} = renderPicker(file);
    clickFirstTile();
    fireEvent.click(chip());
    expect(store.getState().csvfile).toBe(file);
    expect(loadUploadedDataset).toHaveBeenCalledWith(file);
  });

  test('clears the selected upload on remove', () => {
    const {store} = renderPicker(new File(['a,b\n1,2'], UPLOAD_NAME));
    fireEvent.click(removeButton());
    expect(store.getState().csvfile).toBeUndefined();
    expect(removeButton()).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', {name: /^Upload/})
    );
  });

  test('keeps our selected dataset when removing the upload', () => {
    const {store} = renderPicker(new File(['a,b\n1,2'], UPLOAD_NAME));
    clickFirstTile();
    const csvfile = store.getState().csvfile;
    fireEvent.click(removeButton());
    expect(store.getState().csvfile).toBe(csvfile);
    expect(removeButton()).toBeNull();
  });

  test('drops a rejected upload', () => {
    const {store} = renderPicker(new File(['a,b'], UPLOAD_NAME));
    act(() => store.dispatch(setInvalidData('tooFewRows')));
    expect(removeButton()).toBeNull();
    clickFirstTile();
    expect(removeButton()).toBeNull();
  });

  test('reports a failed load in a level that offers no upload', () => {
    const datasets = getAvailableDatasets()
      .slice(0, 2)
      .map(dataset => dataset.id);
    const {store} = renderPicker('datasets/songs.csv', {datasets});
    expect(screen.queryByRole('button', {name: /^Upload/})).toBeNull();
    act(() => store.dispatch(setInvalidData('loadFailed')));
    expect(screen.getByRole('alert').textContent).toBe(
      'This dataset could not be loaded. Try another one.'
    );
  });

  test('offers a saved dataset and loads it from its URLs', () => {
    renderPicker(undefined, undefined, [savedDataset('birds')]);
    fireEvent.click(savedTile());
    expect(loadDataset).toHaveBeenCalledWith(
      '/ailab_datasets/birds/csv?v=1',
      '/ailab_datasets/birds/metadata?v=1'
    );
  });

  test('hides a saved dataset that is hidden from the picker', () => {
    renderPicker(undefined, undefined, [savedDataset('birds', true)]);
    expect(savedTile()).toBeUndefined();
  });

  test('offers a saved dataset in place of the bundled dataset with its ID', () => {
    const bundled = getAvailableDatasets()[0];
    renderPicker(undefined, undefined, [savedDataset(bundled.id)]);
    expect(screen.queryByText(bundled.name)).toBeNull();
    fireEvent.click(savedTile());
    expect(loadDataset).toHaveBeenCalledWith(
      `/ailab_datasets/${bundled.id}/csv?v=1`,
      `/ailab_datasets/${bundled.id}/metadata?v=1`
    );
  });

  test('loads a bundled image from the asset path and a saved image from its URL', () => {
    setAssetPath('/assets/');
    const bundled = getAvailableDatasets().find(dataset => dataset.imagePath);
    const imagePath = '/blockly/media/skins/ailab/datasets/zoo.jpg';
    renderPicker(undefined, undefined, [{...savedDataset('birds'), imagePath}]);
    setAssetPath('');

    const bundledTile = screen.getByText(bundled.name).closest('button');
    expect(within(bundledTile).getByRole('img').getAttribute('src')).toBe(
      '/assets/' + bundled.imagePath
    );
    expect(within(savedTile()).getByRole('img').getAttribute('src')).toBe(
      imagePath
    );
  });

  test('selects only the chosen one of two saved datasets with the same name', () => {
    const birds = savedDataset('birds');
    const robins = savedDataset('robins');
    renderPicker(birds.path, undefined, [birds, robins]);
    const [birdsTile, robinsTile] = screen
      .getAllByText(SAVED_NAME)
      .map(name => name.closest('button'));
    expect(birdsTile.getAttribute('aria-pressed')).toBe('true');
    expect(robinsTile.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(robinsTile);
    expect(loadDataset).toHaveBeenCalledWith(robins.path, robins.metadataPath);
  });

  test('keeps a valid upload when one of our datasets fails', () => {
    const {store} = renderPicker(new File(['a,b\n1,2'], UPLOAD_NAME));
    clickFirstTile();
    act(() => store.dispatch(setInvalidData('loadFailed')));
    expect(chip().getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(
      screen.getByText(getAvailableDatasets()[1].name).closest('button')
    );
    expect(chip()).toBeTruthy();
  });
});
