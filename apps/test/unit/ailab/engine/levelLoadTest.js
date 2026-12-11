import {setAssetPath} from '@cdo/apps/ailab/engine/assetPath';
import I18n from '@cdo/apps/ailab/engine/i18n';
import {loadLevel} from '@cdo/apps/ailab/engine/levelLoad';
import {loadDataset} from '@cdo/apps/ailab/engine/loadDataset';
import {
  resetState,
  setAccuracyCheckExamples,
  setCurrentPanel,
} from '@cdo/apps/ailab/engine/redux';
import {store} from '@cdo/apps/ailab/engine/store';

jest.mock('@cdo/apps/ailab/engine/csvReaderWrapper');
jest.mock('@cdo/apps/ailab/engine/jsonReaderWrapper');
jest.mock('@cdo/apps/ailab/engine/loadDataset');

beforeEach(() => I18n.initI18n());
afterEach(() => I18n.reset());

describe('loadLevel', () => {
  beforeEach(() => {
    loadLevel(undefined);
    store.dispatch(setCurrentPanel('results'));
    store.dispatch(setAccuracyCheckExamples([[4]]));
  });

  test('resets the lab to the start of the level', () => {
    loadLevel(undefined);

    expect(store.getState().currentPanel).toBe('selectDataset');
    expect(store.getState().accuracyCheckExamples).toEqual([]);
  });

  test('counts the reset, so the contexts clear', () => {
    const before = store.getState().resetCount;

    loadLevel(undefined);

    expect(store.getState().resetCount).toBe(before + 1);
  });

  test("takes the level's mode", () => {
    loadLevel({hideSave: true});

    expect(store.getState().mode).toEqual({hideSave: true});
  });

  test('reserves random rows for testing unless the mode asks for the last rows', () => {
    loadLevel(undefined);
    expect(store.getState().reserveLocation).toBe('random');

    loadLevel({reserveLastRows: true});
    expect(store.getState().reserveLocation).toBe('end');
  });

  test('shows the dataset as a table unless the mode asks for cards', () => {
    loadLevel({defaultCardView: true});
    expect(store.getState().datasetLayout).toBe('cards');

    loadLevel(undefined);
    expect(store.getState().datasetLayout).toBe('table');
  });
});

describe('loadLevel with a dataset', () => {
  const SAVED_BIRDS = {
    id: 'birds',
    name: 'Birds',
    path: '/ailab_datasets/birds/csv?v=1',
    metadataPath: '/ailab_datasets/birds/metadata?v=1',
    rowCount: 2,
  };

  beforeEach(() => setAssetPath('/assets/'));
  afterEach(() => setAssetPath(''));

  test('loads a bundled dataset from the asset path', () => {
    loadLevel({datasets: ['zoo']});

    expect(loadDataset).toHaveBeenCalledWith(
      '/assets/datasets/zoo.csv',
      '/assets/datasets/zoo.json'
    );
  });

  test('loads a saved dataset from its URLs', () => {
    loadLevel({datasets: ['birds']}, [SAVED_BIRDS]);

    expect(loadDataset).toHaveBeenCalledWith(
      SAVED_BIRDS.path,
      SAVED_BIRDS.metadataPath
    );
    expect(store.getState().name).toBe('Birds');
    expect(store.getState().currentPanel).toBe('datasetView');
  });

  test('keeps the saved datasets through a reset', () => {
    loadLevel(undefined, [SAVED_BIRDS]);
    store.dispatch(resetState());

    expect(store.getState().storedDatasets).toEqual([SAVED_BIRDS]);
  });
});
