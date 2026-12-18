import Alert from '@code-dot-org/component-library/alert';
import Checkbox from '@code-dot-org/component-library/checkbox';
import {MuiSimpleDropdown as SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import {MuiTextField} from '@code-dot-org/component-library/textField';
import {Typography} from '@mui/material';
import React, {useId, useMemo} from 'react';

import type {DataRow} from '@cdo/apps/ailab/engine';

import {
  type DatasetDraft,
  hasUniqueValues,
  idError,
  labelChoices,
} from './datasetDraft';
import TextAreaField from './TextAreaField';

import styles from './dataset-details-fields.module.scss';

export interface ExistingDataset {
  id: string;
  name: string;
}

interface DatasetDetailsFieldsProps {
  draft: DatasetDraft;
  rows: DataRow[];
  existingDatasets: ExistingDataset[];
  isIdLocked?: boolean;
  onChange: (draft: DatasetDraft) => void;
}

const NO_COLUMN = '';

const columnOrNone = (value: string): string | undefined =>
  value === NO_COLUMN ? undefined : value;

function idWarning(
  id: string,
  existingDatasets: ExistingDataset[]
): string | undefined {
  const sameId = existingDatasets.find(dataset => dataset.id === id);
  if (sameId) {
    return `This ID belongs to the dataset "${sameId.name}". Use it only to replace that dataset.`;
  }
  const sameIdButCase = existingDatasets.find(
    dataset => dataset.id.toLowerCase() === id.toLowerCase()
  );
  if (sameIdButCase) {
    return `The dataset "${sameIdButCase.name}" has the ID "${sameIdButCase.id}". Enter that ID to replace it, or choose another.`;
  }
}

const DatasetDetailsFields: React.FunctionComponent<
  DatasetDetailsFieldsProps
> = ({draft, rows, existingDatasets, isIdLocked = false, onChange}) => {
  const pickerHintId = useId();
  const update = (changes: Partial<DatasetDraft>) =>
    onChange({...draft, ...changes});
  const warning = idWarning(draft.id, existingDatasets);

  const {columns, defaultIdColumn} = draft;
  const choices = useMemo(
    () => labelChoices({columns, defaultIdColumn}, rows),
    [columns, defaultIdColumn, rows]
  );
  const uniqueColumns = useMemo(
    () =>
      new Set(
        columns.map(({id}) => id).filter(id => hasUniqueValues(rows, id))
      ),
    [columns, rows]
  );

  const labelItems = [
    {value: NO_COLUMN, text: 'None'},
    ...choices.map(column => ({value: column, text: column})),
  ];
  const idColumnItem = (id: string) => {
    if (id === draft.defaultLabelColumn) {
      return {value: id, text: `${id} (label)`, disabled: true};
    }
    if (!uniqueColumns.has(id)) {
      return {value: id, text: `${id} (values repeat)`, disabled: true};
    }
    return {value: id, text: id};
  };
  const idColumnItems = [
    {value: NO_COLUMN, text: 'None: number the rows'},
    ...draft.columns.map(({id}) => idColumnItem(id)),
  ];

  return (
    <div className={styles.details}>
      <Typography variant="body3">
        This CSV has {draft.rowCount} rows and {draft.columns.length} columns.
      </Typography>
      <MuiTextField
        label="Dataset ID"
        name="dataset_id"
        value={draft.id}
        onChange={event => update({id: event.target.value})}
        readOnly={isIdLocked}
        helperMessage={
          isIdLocked
            ? 'Levels refer to datasets by this ID, so it cannot change.'
            : "Levels and the dataset's file names use this ID."
        }
        errorMessage={idError(draft.id)}
        size="s"
        className={styles.fullWidth}
      />
      {warning && (
        <Alert
          type="warning"
          size="s"
          isImmediateImportance={false}
          text={warning}
        />
      )}
      <MuiTextField
        label="Name"
        name="dataset_name"
        value={draft.name}
        onChange={event => update({name: event.target.value})}
        helperMessage="Students see this name."
        errorMessage={draft.name.trim() === '' ? 'Enter a name.' : undefined}
        size="s"
        className={styles.fullWidth}
      />
      <div>
        <Checkbox
          name="dataset_is_toy"
          label="Hide from the dataset picker"
          checked={draft.isToy}
          onChange={event => update({isToy: event.target.checked})}
          aria-describedby={pickerHintId}
          size="s"
        />
        <Typography id={pickerHintId} variant="body4" className={styles.hint}>
          Only levels that select this dataset show it to students.
        </Typography>
      </div>
      <TextAreaField
        label="Description"
        value={draft.description}
        onChange={description => update({description})}
      />
      <MuiTextField
        label="Source"
        name="dataset_source"
        value={draft.source}
        onChange={event => update({source: event.target.value})}
        size="s"
        className={styles.fullWidth}
      />
      <MuiTextField
        label="Last updated"
        name="dataset_last_updated"
        value={draft.lastUpdated}
        onChange={event => update({lastUpdated: event.target.value})}
        helperMessage="The year the data was last updated."
        size="s"
      />
      <MuiTextField
        label="Created by"
        name="dataset_created_by"
        value={draft.createdBy}
        onChange={event => update({createdBy: event.target.value})}
        size="s"
        className={styles.fullWidth}
      />
      <TextAreaField
        label="Potential uses"
        value={draft.potentialUses}
        onChange={potentialUses => update({potentialUses})}
      />
      <TextAreaField
        label="Potential misuses"
        value={draft.potentialMisuses}
        onChange={potentialMisuses => update({potentialMisuses})}
      />
      <SimpleDropdown
        labelText="Default label column"
        name="dataset_default_label_column"
        items={labelItems}
        selectedValue={draft.defaultLabelColumn ?? NO_COLUMN}
        onChange={event =>
          update({defaultLabelColumn: columnOrNone(event.target.value)})
        }
        helperMessage="A level that locks the label uses this column, unless the level names another."
        size="s"
      />
      <SimpleDropdown
        labelText="Default ID column"
        name="dataset_default_id_column"
        items={idColumnItems}
        selectedValue={draft.defaultIdColumn ?? NO_COLUMN}
        onChange={event =>
          update({defaultIdColumn: columnOrNone(event.target.value)})
        }
        helperMessage="Names each row in the tables and cards. Students cannot use it as the label or a feature."
        size="s"
      />
    </div>
  );
};

export default DatasetDetailsFields;
