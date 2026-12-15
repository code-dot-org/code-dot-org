import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {MuiTextField} from '@code-dot-org/component-library/textField';
import {Button, IconButton, Typography} from '@mui/material';
import React, {useEffect, useId, useRef, useState} from 'react';

import {
  addColumn,
  addRow,
  columnNameError,
  type CsvTable,
  deleteColumn,
  deleteRow,
  renameColumn,
  setCell,
} from './csvTable';

import styles from './csv-editor.module.scss';

export const PAGE_SIZE = 100;

export interface RenamedColumn {
  from: string;
  to: string;
}

interface CsvEditorProps {
  id: string;
  table: CsvTable;
  onChange: (table: CsvTable, renamedColumn?: RenamedColumn) => void;
}

interface CellEdit {
  rowIndex: number;
  columnIndex: number;
  value: string;
}

interface NameEdit {
  columnIndex: number;
  value: string;
  error?: string;
}

const handleEditKeys =
  (commit: () => void, cancel: () => void) => (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter') {
      commit();
    } else if (event.key === 'Escape') {
      cancel();
    }
  };

const CsvEditor: React.FunctionComponent<CsvEditorProps> = ({
  id,
  table,
  onChange,
}) => {
  const emptyCellNoteId = useId();
  const [page, setPage] = useState(0);
  const [cellEdit, setCellEdit] = useState<CellEdit>();
  const [nameEdit, setNameEdit] = useState<NameEdit>();
  const [fieldToFocus, setFieldToFocus] = useState<string>();
  const editorRef = useRef<HTMLDivElement>(null);

  const pageCount = Math.max(1, Math.ceil(table.rows.length / PAGE_SIZE));
  const shownPage = Math.min(page, pageCount - 1);
  const firstRowIndex = shownPage * PAGE_SIZE;
  const shownRows = table.rows.slice(firstRowIndex, firstRowIndex + PAGE_SIZE);

  useEffect(() => {
    if (!fieldToFocus) {
      return;
    }
    editorRef.current
      ?.querySelector<HTMLInputElement>(`[name="${fieldToFocus}"]`)
      ?.focus();
    setFieldToFocus(undefined);
  }, [fieldToFocus]);

  const commitCell = () => {
    if (!cellEdit) {
      return;
    }
    const {rowIndex, columnIndex, value} = cellEdit;
    setCellEdit(undefined);
    if (value !== table.rows[rowIndex][columnIndex]) {
      onChange(setCell(table, rowIndex, columnIndex, value));
    }
  };

  const applyName = ({columnIndex, value}: NameEdit) => {
    setNameEdit(undefined);
    const from = table.columns[columnIndex];
    const to = value.trim();
    if (to !== from) {
      onChange(renameColumn(table, columnIndex, to), {from, to});
    }
  };

  const nameEditError = (edit: NameEdit) =>
    columnNameError(table, edit.columnIndex, edit.value);

  const submitName = () => {
    if (!nameEdit) {
      return;
    }
    const error = nameEditError(nameEdit);
    if (error) {
      setNameEdit({...nameEdit, error});
    } else {
      applyName(nameEdit);
    }
  };

  const commitOrRevertName = () => {
    if (!nameEdit) {
      return;
    }
    if (nameEditError(nameEdit)) {
      setNameEdit(undefined);
    } else {
      applyName(nameEdit);
    }
  };

  const handleAddRow = () => {
    onChange(addRow(table));
    setPage(Math.floor(table.rows.length / PAGE_SIZE));
    setFieldToFocus(`cell_${table.rows.length}_0`);
  };

  const handleAddColumn = () => {
    onChange(addColumn(table));
    setFieldToFocus(`column_name_${table.columns.length}`);
  };

  const handleDeleteColumn = (columnIndex: number) => {
    setNameEdit(undefined);
    onChange(deleteColumn(table, columnIndex));
  };

  const cellValue = (rowIndex: number, columnIndex: number) =>
    cellEdit?.rowIndex === rowIndex && cellEdit.columnIndex === columnIndex
      ? cellEdit.value
      : table.rows[rowIndex][columnIndex];

  return (
    <div id={id} ref={editorRef} className={styles.editor}>
      <div className={styles.toolbar}>
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          onClick={handleAddRow}
        >
          Add row
        </Button>
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          onClick={handleAddColumn}
        >
          Add column
        </Button>
        {pageCount > 1 && (
          <div className={styles.paging}>
            <Typography variant="body3">
              Rows {firstRowIndex + 1} to {firstRowIndex + shownRows.length} of{' '}
              {table.rows.length}
            </Typography>
            <Button
              variant="text"
              color="secondary"
              size="small"
              disabled={shownPage === 0}
              onClick={() => setPage(shownPage - 1)}
            >
              Previous rows
            </Button>
            <Button
              variant="text"
              color="secondary"
              size="small"
              disabled={shownPage === pageCount - 1}
              onClick={() => setPage(shownPage + 1)}
            >
              Next rows
            </Button>
          </div>
        )}
      </div>
      <Typography id={emptyCellNoteId} variant="body3">
        Highlighted cells are empty. AI Lab leaves out every row with an empty
        cell.
      </Typography>
      <div className={styles.scroller}>
        <table className={styles.table} aria-label="CSV editor">
          <thead>
            <tr>
              <th scope="col">Row</th>
              {table.columns.map((column, columnIndex) => {
                const isEditing = nameEdit?.columnIndex === columnIndex;
                return (
                  <th key={columnIndex} scope="col">
                    <div className={styles.cellWithAction}>
                      <MuiTextField
                        name={`column_name_${columnIndex}`}
                        aria-label={`Name of column ${columnIndex + 1}`}
                        value={isEditing ? nameEdit.value : column}
                        errorMessage={isEditing ? nameEdit.error : undefined}
                        onChange={event =>
                          setNameEdit({columnIndex, value: event.target.value})
                        }
                        onBlur={commitOrRevertName}
                        onKeyDown={handleEditKeys(submitName, () =>
                          setNameEdit(undefined)
                        )}
                        size="s"
                      />
                      <IconButton
                        aria-label={`Delete column ${column}`}
                        variant="text"
                        color="secondary"
                        size="extraSmall"
                        onClick={() => handleDeleteColumn(columnIndex)}
                      >
                        <FontAwesomeV6Icon
                          iconName="trash"
                          aria-hidden="true"
                        />
                      </IconButton>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shownRows.map((row, shownIndex) => {
              const rowIndex = firstRowIndex + shownIndex;
              const rowNumber = rowIndex + 1;
              return (
                <tr key={rowIndex}>
                  <th scope="row">
                    <div className={styles.cellWithAction}>
                      {rowNumber}
                      <IconButton
                        aria-label={`Delete row ${rowNumber}`}
                        variant="text"
                        color="secondary"
                        size="extraSmall"
                        onClick={() => onChange(deleteRow(table, rowIndex))}
                      >
                        <FontAwesomeV6Icon
                          iconName="trash"
                          aria-hidden="true"
                        />
                      </IconButton>
                    </div>
                  </th>
                  {row.map((_, columnIndex) => {
                    const value = cellValue(rowIndex, columnIndex);
                    const isEmpty = value === '';
                    return (
                      <td key={columnIndex}>
                        <MuiTextField
                          name={`cell_${rowIndex}_${columnIndex}`}
                          aria-label={`${table.columns[columnIndex]}, row ${rowNumber}`}
                          aria-invalid={isEmpty}
                          aria-describedby={
                            isEmpty ? emptyCellNoteId : undefined
                          }
                          value={value}
                          onChange={event =>
                            setCellEdit({
                              rowIndex,
                              columnIndex,
                              value: event.target.value,
                            })
                          }
                          onBlur={commitCell}
                          onKeyDown={handleEditKeys(commitCell, () =>
                            setCellEdit(undefined)
                          )}
                          size="s"
                          className={isEmpty ? styles.emptyCell : undefined}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CsvEditor;
