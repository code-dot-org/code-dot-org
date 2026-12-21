import {setInstructionsDismissed} from './redux';
import {store} from './store';

export const instructionsDismissed = function (): void {
  store.dispatch(setInstructionsDismissed());
};

export {default as AilabEngine} from './AilabEngine';
export type {AilabEngineProps} from './AilabEngine';

export {store} from './store';
export {loadLevel} from './levelLoad';
export {ProjectProvider} from './ProjectContext';
export {TrainingDataProvider} from './TrainingDataContext';

export {defaultProject, describeTestRows} from './types';
export {DEFAULT_TEST_ROWS_PERCENT} from './constants';
export {isValidHyperparameter} from './helpers/utils';
export type {AilabProject, HistoricResult, Hyperparameters} from './types';

export type {
  InstructionsKey,
  Metadata,
  Mode,
  ModelDataToSave,
  SaveResponse,
  TestRows,
} from './types';
export {INSTRUCTIONS_KEYS} from './types';
export type {DataRow, DatasetError} from './types';
export {
  containsOnlyNumbers,
  getUniqueOptions,
  selectableColumns,
  tooManyUniqueOptions,
} from './helpers/columnDetails';
export type {CsvResult} from './csvReaderWrapper';
export {
  inferColumnTypes,
  MIN_CSV_COLUMNS,
  MIN_CSV_ROWS,
  parseCsvFile,
  parseCsvText,
} from './csvReaderWrapper';
export type {Lab2Instructions} from './lab2Instructions';
export {LAB2_INSTRUCTIONS} from './lab2Instructions';
export type {Dataset} from './datasetManifest';
export {
  getAvailableDatasets,
  getDatasets,
  getRawDatasets,
} from './datasetManifest';
