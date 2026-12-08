import {SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import TextField from '@code-dot-org/component-library/textField';
import {Typography} from '@mui/material';
import React, {useMemo} from 'react';

import {
  containsOnlyNumbers,
  type DataRow,
  getUniqueOptions,
  tooManyUniqueOptions,
} from '@cdo/apps/ailab/engine';

import {
  type ColumnDraft,
  type ColumnType,
  type DatasetDraft,
  setColumnType,
} from './datasetDraft';

import styles from './column-fields.module.scss';

interface ColumnFieldsProps {
  draft: DatasetDraft;
  rows: DataRow[];
  onChange: (draft: DatasetDraft) => void;
}

interface ColumnValues {
  differentCount: number;
  hasOnlyNumbers: boolean;
}

const typeItems = (hasOnlyNumbers: boolean) => [
  {value: 'categorical', text: 'Categorical'},
  hasOnlyNumbers
    ? {value: 'numerical', text: 'Numerical'}
    : {value: 'numerical', text: 'Numerical (has text)', disabled: true},
];

const ColumnFields: React.FunctionComponent<ColumnFieldsProps> = ({
  draft,
  rows,
  onChange,
}) => {
  const valuesByColumn = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(rows[0]).map((column): [string, ColumnValues] => [
          column,
          {
            differentCount: getUniqueOptions(rows, column).length,
            hasOnlyNumbers: containsOnlyNumbers(rows, column),
          },
        ])
      ),
    [rows]
  );

  const setDescription = (columnId: string, description: string) =>
    onChange({
      ...draft,
      columns: draft.columns.map(column =>
        column.id === columnId ? {...column, description} : column
      ),
    });

  // Students cannot use the ID column, so it may have any number of values.
  const hasTooManyValues = (column: ColumnDraft) =>
    column.type === 'categorical' &&
    column.id !== draft.defaultIdColumn &&
    tooManyUniqueOptions(valuesByColumn[column.id].differentCount);

  return (
    <table className={styles.columns}>
      <thead>
        <tr>
          <th scope="col">Column</th>
          <th scope="col" className={styles.typeColumn}>
            Type
          </th>
          <th scope="col">Different values</th>
          <th scope="col" className={styles.descriptionColumn}>
            Description
          </th>
        </tr>
      </thead>
      <tbody>
        {draft.columns.map((column, index) => {
          const {differentCount, hasOnlyNumbers} = valuesByColumn[column.id];
          return (
            <tr key={column.id}>
              <th scope="row">{column.id}</th>
              <td>
                <SimpleDropdown
                  labelText={`Type of ${column.id}`}
                  isLabelVisible={false}
                  name={`column_type_${index}`}
                  items={typeItems(hasOnlyNumbers)}
                  selectedValue={column.type}
                  onChange={event =>
                    onChange(
                      setColumnType(
                        draft,
                        rows,
                        column.id,
                        event.target.value as ColumnType
                      )
                    )
                  }
                  size="s"
                  className={styles.type}
                />
              </td>
              <td>
                {differentCount}
                {hasTooManyValues(column) && (
                  <Typography variant="body4" className={styles.warning}>
                    Too many values for a categorical column. Students cannot
                    use this column.
                  </Typography>
                )}
              </td>
              <td>
                <TextField
                  aria-label={`Description of ${column.id}`}
                  name={`column_description_${index}`}
                  value={column.description}
                  onChange={event =>
                    setDescription(column.id, event.target.value)
                  }
                  size="s"
                  className={styles.description}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

export default ColumnFields;
