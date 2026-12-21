import Checkbox from '@code-dot-org/component-library/checkbox';
import {MuiSimpleDropdown as SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import {MuiTextField as TextField} from '@code-dot-org/component-library/textField';
import {Typography} from '@mui/material';
import React, {useState} from 'react';

import {setJsonObjectValue} from '../jsonUtils';

import {
  BooleanModeKey,
  clearDataset,
  DEFAULT_TRAINER,
  getLevelIdColumn,
  getSelectedDataset,
  isSetByHiddenTesting,
  isSetByPretrained,
  isValidAccuracy,
  MAX_ACCURACY,
  MIN_ACCURACY,
  ModeObject,
  needsDataset,
  setDataset,
  setHideTestingView,
  setTrainer,
  withoutLabelInFeatures,
} from './ailabMode';
import {DatasetFiles, withoutIdColumn} from './datasetColumns';
import FeaturesField from './FeaturesField';
import HyperparameterField from './HyperparameterField';
import IdColumnField from './IdColumnField';
import LabelField from './LabelField';
import PretrainedField from './PretrainedField';
import TestRowsField from './TestRowsField';
import {useDatasetColumns} from './useDatasetColumns';

import moduleStyles from './edit-ailab-mode.module.scss';

export interface AilabDataset extends DatasetFiles {
  name: string;
  isToy?: boolean;
}

interface AilabModeFieldsProps {
  mode: ModeObject;
  datasets: AilabDataset[];
  // Saved values that were not valid and are dropped from the mode.
  removed: string[];
  onChange: (mode: ModeObject) => void;
}

const BOOLEAN_FIELDS: {key: BooleanModeKey; label: string}[] = [
  {key: 'hideSave', label: 'Hide the save model step'},
  {
    key: 'defaultCardView',
    label: 'Show the dataset as cards instead of a table by default',
  },
  {
    key: 'hideColumnClicking',
    label: 'Disable clicking and highlighting columns in the data table',
  },
  {
    key: 'reserveLastRows',
    label: 'Reserve the last rows for testing instead of random rows',
  },
];

const STUDENTS_CHOOSE = '';

const TRAINER_ITEMS = [
  {value: 'knn', text: 'k-nearest neighbors'},
  {value: 'decisionTree', text: 'Decision tree'},
];

const getAccuracyText = (mode: ModeObject) =>
  isValidAccuracy(mode.requireAccuracy) ? String(mode.requireAccuracy) : '';

const AilabModeFields: React.FunctionComponent<AilabModeFieldsProps> = ({
  mode,
  datasets,
  removed,
  onChange,
}) => {
  const [accuracyText, setAccuracyText] = useState(() => getAccuracyText(mode));

  const selectedDataset = getSelectedDataset(mode);
  const {columns: datasetColumns, failed: columnsFailed} = useDatasetColumns(
    datasets.find(dataset => dataset.id === selectedDataset)
  );
  const columns = withoutIdColumn(
    datasetColumns,
    getLevelIdColumn(mode, datasetColumns?.defaultIdColumn)
  );

  const datasetItems = [
    {value: STUDENTS_CHOOSE, text: 'None: students choose one or upload a CSV'},
    ...[
      ...datasets.filter(dataset => !dataset.isToy),
      ...datasets.filter(dataset => dataset.isToy),
    ].map(dataset => ({
      value: dataset.id,
      text: `${dataset.name} (${dataset.id})`,
    })),
  ];

  const selectedTrainer =
    (mode.trainer as string | undefined) ?? DEFAULT_TRAINER;
  const hyperparameterLocked = isSetByHiddenTesting(mode, 'hyperparameters');
  const testRowsLocked = isSetByHiddenTesting(mode, 'testRows');

  let columnsHelperMessage: string | undefined;
  if (!selectedDataset) {
    columnsHelperMessage = 'Choose a dataset to set its columns.';
  } else if (!columns && !columnsFailed) {
    columnsHelperMessage = "Loading the dataset's columns...";
  }

  const changeMode = (newMode: ModeObject) =>
    onChange(withoutLabelInFeatures(newMode, columns?.defaultLabel));

  const renderCheckbox = (key: BooleanModeKey, checkboxLabel: string) => (
    <Checkbox
      name={`ailab_mode_${key}`}
      label={checkboxLabel}
      checked={mode[key] === true}
      disabled={
        isSetByPretrained(mode, key) ||
        isSetByHiddenTesting(mode, key) ||
        needsDataset(mode, key)
      }
      onChange={e =>
        changeMode(
          setJsonObjectValue(mode, key, e.target.checked ? true : undefined)
        )
      }
      size="s"
    />
  );

  const handleAccuracyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    const accuracy = Number(text);
    setAccuracyText(text);
    changeMode(
      setJsonObjectValue(
        mode,
        'requireAccuracy',
        text.trim() !== '' && isValidAccuracy(accuracy) ? accuracy : undefined
      )
    );
  };
  const accuracyError =
    accuracyText.trim() !== '' && !isValidAccuracy(Number(accuracyText))
      ? 'Enter a number from 0 to 100.'
      : undefined;

  return (
    <div>
      {removed.length > 0 && (
        <Typography variant="body4" className={moduleStyles.warningText}>
          These saved values are not valid for Lab 2 AI Lab and will be removed
          when you save: {removed.join('; ')}
        </Typography>
      )}
      <div className={moduleStyles.fieldArea}>
        <SimpleDropdown
          labelText="Dataset"
          name="ailab_mode_dataset"
          items={datasetItems}
          selectedValue={selectedDataset ?? STUDENTS_CHOOSE}
          onChange={e =>
            changeMode(
              e.target.value === STUDENTS_CHOOSE
                ? clearDataset(mode)
                : setDataset(mode, e.target.value)
            )
          }
          helperMessage={
            selectedDataset
              ? 'Students start with this dataset loaded.'
              : 'Students start by choosing a dataset or uploading a CSV.'
          }
          size="s"
        />
        {!selectedDataset && (
          <Typography variant="body4" className={moduleStyles.warningText}>
            Warning: for development only. Letting students choose a dataset is
            not ready for real levels yet.
          </Typography>
        )}
      </div>
      <div className={moduleStyles.fieldArea}>
        <PretrainedField
          mode={mode}
          columns={columns}
          onChange={newMode => {
            setAccuracyText(getAccuracyText(newMode));
            changeMode(newMode);
          }}
        />
        {mode.pretrained === true && (
          <div className={moduleStyles.booleanField}>
            {renderCheckbox(
              'hideDatasetView',
              'Hide the dataset view so students start on testing'
            )}
          </div>
        )}
        <div className={moduleStyles.booleanField}>
          <Checkbox
            name="ailab_mode_hideTestingView"
            label="Hide training and testing so students only explore the dataset"
            checked={mode.hideTestingView === true}
            disabled={isSetByPretrained(mode, 'hideTestingView')}
            onChange={e => {
              setAccuracyText('');
              changeMode(setHideTestingView(mode, e.target.checked));
            }}
            size="s"
          />
        </div>
      </div>
      <div className={moduleStyles.fieldArea}>
        <LabelField
          mode={mode}
          columns={columns}
          columnsFailed={columnsFailed}
          helperMessage={
            columnsHelperMessage ?? 'The column students start out predicting.'
          }
          onChange={changeMode}
        />
        <div className={moduleStyles.booleanField}>
          {renderCheckbox(
            'hideSelectLabel',
            'Lock the label so students cannot change it'
          )}
        </div>
      </div>
      <div className={moduleStyles.fieldArea}>
        <FeaturesField
          mode={mode}
          columns={columns}
          helperMessage={
            columnsHelperMessage ??
            'The columns students start out predicting from.'
          }
          onChange={changeMode}
        />
      </div>
      <div className={moduleStyles.fieldArea}>
        <IdColumnField
          mode={mode}
          columns={columns}
          helperMessage={
            columnsHelperMessage ??
            'Names each row in the tables and cards. Students cannot use it as the label or a feature.'
          }
          onChange={changeMode}
        />
      </div>

      <Typography variant="body2" className={moduleStyles.label}>
        Other Mode Configurations
      </Typography>
      <div className={moduleStyles.fieldArea}>
        <SimpleDropdown
          labelText="Trainer"
          name="ailab_mode_trainer"
          items={TRAINER_ITEMS}
          selectedValue={selectedTrainer}
          onChange={e => changeMode(setTrainer(mode, e.target.value))}
          size="s"
        />
      </div>
      <div className={moduleStyles.fieldArea}>
        <HyperparameterField
          key={`${selectedTrainer}:${hyperparameterLocked}`}
          mode={mode}
          disabled={hyperparameterLocked}
          onChange={changeMode}
        />
      </div>
      <div className={moduleStyles.fieldArea}>
        <TextField
          label="Required accuracy (%)"
          name="ailab_mode_require_accuracy"
          inputType="number"
          // Native limits make the browser refuse to submit an out-of-range value.
          min={MIN_ACCURACY}
          max={MAX_ACCURACY}
          step="any"
          value={accuracyText}
          onChange={handleAccuracyChange}
          disabled={
            isSetByPretrained(mode, 'requireAccuracy') ||
            isSetByHiddenTesting(mode, 'requireAccuracy')
          }
          helperMessage="Students cannot continue past the results step until the model reaches this accuracy. Leave blank for no requirement."
          errorMessage={accuracyError}
          size="s"
        />
      </div>
      <div className={moduleStyles.fieldArea}>
        <TestRowsField
          key={String(testRowsLocked)}
          mode={mode}
          datasetRowCount={columns?.rowCount}
          disabled={testRowsLocked}
          onChange={changeMode}
        />
      </div>

      <div className={moduleStyles.fieldArea}>
        {BOOLEAN_FIELDS.map(({key, label: checkboxLabel}) => (
          <div key={key} className={moduleStyles.booleanField}>
            {renderCheckbox(key, checkboxLabel)}
          </div>
        ))}
      </div>
    </div>
  );
};

export default AilabModeFields;
