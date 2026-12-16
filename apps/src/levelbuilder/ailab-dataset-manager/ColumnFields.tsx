import {MuiSimpleDropdown as SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import {MuiTextField} from '@code-dot-org/component-library/textField';
import {Typography} from '@mui/material';
import React, {useId, useMemo} from 'react';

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
  const warningIdPrefix = useId();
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

  // An ID column has a different value in every row by design.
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
          const warningId = `${warningIdPrefix}-warning-${index}`;
          const isWarned = hasTooManyValues(column);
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
                  aria-describedby={isWarned ? warningId : undefined}
                  size="s"
                  className={styles.type}
                />
              </td>
              <td>
                {differentCount}
                <div role="status">
                  {isWarned && (
                    <Typography
                      id={warningId}
                      variant="body4"
                      className={styles.warning}
                    >
                      Too many values for a categorical column. Students cannot
                      use this column.
                    </Typography>
                  )}
                </div>
              </td>
              <td>
                <MuiTextField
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
