import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {MuiTextField} from '@code-dot-org/component-library/textField';
import {Button, IconButton, Typography} from '@mui/material';
import React, {useCallback, useEffect, useId, useRef, useState} from 'react';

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
      event.preventDefault();
      commit();
    } else if (event.key === 'Escape') {
      cancel();
    }
  };

// Indexes into HTMLTableElement.rows and HTMLTableRowElement.cells, so the
// header row and the row-number column count.
interface GridPosition {
  row: number;
  column: number;
}

const cellOf = (element: Element) =>
  element.closest('td, th') as HTMLTableCellElement;

const positionOf = (cell: HTMLTableCellElement): GridPosition => ({
  row: (cell.parentElement as HTMLTableRowElement).rowIndex,
  column: cell.cellIndex,
});

const widgetsIn = (cell: HTMLTableCellElement) =>
  Array.from(cell.querySelectorAll<HTMLElement>('textarea, input, button'));

function positionAfterKey(
  event: React.KeyboardEvent,
  {row, column}: GridPosition,
  last: GridPosition
): GridPosition | undefined {
  if (event.altKey || event.metaKey) {
    return undefined;
  }
  switch (event.key) {
    case 'ArrowUp':
      return {row: row - 1, column};
    case 'ArrowDown':
      return {row: row + 1, column};
    case 'ArrowLeft':
      return {row, column: column - 1};
    case 'ArrowRight':
      return {row, column: column + 1};
    case 'Home':
      return {row: event.ctrlKey ? 0 : row, column: 0};
    case 'End':
      return {row: event.ctrlKey ? last.row : row, column: last.column};
    default:
      return undefined;
  }
}

interface CsvEditorRowProps {
  row: string[];
  rowIndex: number;
  columns: string[];
  activeColumn?: number;
  cellEdit?: CellEdit;
  emptyCellNoteId: string;
  onEditCell: (edit: CellEdit) => void;
  onCommitCell: (edit?: CellEdit) => void;
  onSubmitCell: (edit?: CellEdit) => void;
  onCancelCell: () => void;
  onDeleteRow: (rowIndex: number) => void;
}

// Plain textareas in memoized rows: MuiTextField cells took seconds per page.
const CsvEditorRow = React.memo(function CsvEditorRow({
  row,
  rowIndex,
  columns,
  activeColumn,
  cellEdit,
  emptyCellNoteId,
  onEditCell,
  onCommitCell,
  onSubmitCell,
  onCancelCell,
  onDeleteRow,
}: CsvEditorRowProps) {
  const rowNumber = rowIndex + 1;
  const commit = () => onCommitCell(cellEdit);
  const tabIndexAt = (column: number) => (column === activeColumn ? 0 : -1);
  return (
    <tr>
      <th scope="row" tabIndex={tabIndexAt(0)}>
        <div className={styles.cellWithAction}>
          {rowNumber}
          <IconButton
            aria-label={`Delete row ${rowNumber}`}
            variant="text"
            color="secondary"
            size="extraSmall"
            tabIndex={-1}
            onClick={() => onDeleteRow(rowIndex)}
          >
            <FontAwesomeV6Icon iconName="trash" aria-hidden="true" />
          </IconButton>
        </div>
      </th>
      {row.map((cell, columnIndex) => {
        const value =
          cellEdit?.columnIndex === columnIndex ? cellEdit.value : cell;
        const isEmpty = value === '';
        return (
          <td key={columnIndex} tabIndex={tabIndexAt(columnIndex + 1)}>
            <textarea
              className={styles.cell}
              rows={1}
              tabIndex={-1}
              name={`cell_${rowIndex}_${columnIndex}`}
              aria-label={`${columns[columnIndex]}, row ${rowNumber}`}
              aria-invalid={isEmpty}
              aria-describedby={isEmpty ? emptyCellNoteId : undefined}
              value={value}
              onChange={event =>
                onEditCell({rowIndex, columnIndex, value: event.target.value})
              }
              onBlur={commit}
              onKeyDown={handleEditKeys(
                () => onSubmitCell(cellEdit),
                onCancelCell
              )}
            />
          </td>
        );
      })}
    </tr>
  );
});

const CsvEditor: React.FunctionComponent<CsvEditorProps> = ({
  id,
  table,
  onChange,
}) => {
  const emptyCellNoteId = useId();
  const keyboardHintId = useId();
  const [page, setPage] = useState(0);
  const [cellEdit, setCellEdit] = useState<CellEdit>();
  const [nameEdit, setNameEdit] = useState<NameEdit>();
  const [fieldToFocus, setFieldToFocus] = useState<string>();
  const [activeCell, setActiveCell] = useState<GridPosition>({
    row: 1,
    column: 1,
  });
  const [isReturningToCell, setIsReturningToCell] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const pageCount = Math.max(1, Math.ceil(table.rows.length / PAGE_SIZE));
  const shownPage = Math.min(page, pageCount - 1);
  const firstRowIndex = shownPage * PAGE_SIZE;
  const shownRows = table.rows.slice(firstRowIndex, firstRowIndex + PAGE_SIZE);

  const lastPosition = {row: shownRows.length, column: table.columns.length};
  const activeRow = Math.min(activeCell.row, lastPosition.row);
  const activeColumn = Math.min(activeCell.column, lastPosition.column);
  const headerTabIndexAt = (column: number) =>
    activeRow === 0 && activeColumn === column ? 0 : -1;

  useEffect(() => {
    if (!fieldToFocus) {
      return;
    }
    editorRef.current
      ?.querySelector<HTMLElement>(`[name="${fieldToFocus}"]`)
      ?.focus();
    setFieldToFocus(undefined);
  }, [fieldToFocus]);

  // Waits for a render, so that blurring the field does not commit an edit
  // that Enter or Escape has just ended.
  useEffect(() => {
    if (!isReturningToCell) {
      return;
    }
    tableRef.current!.rows[activeRow].cells[activeColumn].focus();
    setIsReturningToCell(false);
  }, [isReturningToCell, activeRow, activeColumn]);

  const returnToCell = useCallback(() => setIsReturningToCell(true), []);

  const handleGridFocus = (event: React.FocusEvent) =>
    setActiveCell(positionOf(cellOf(event.target)));

  const handleCellKeyDown = (
    event: React.KeyboardEvent,
    cell: HTMLTableCellElement
  ) => {
    if (event.key === 'Enter' || event.key === 'F2') {
      const [widget] = widgetsIn(cell);
      if (widget) {
        event.preventDefault();
        widget.focus();
      }
      return;
    }
    const next = positionAfterKey(event, positionOf(cell), lastPosition);
    if (next) {
      event.preventDefault();
      tableRef.current!.rows[next.row]?.cells[next.column]?.focus();
    }
  };

  const handleWidgetKeyDown = (
    event: React.KeyboardEvent,
    widget: HTMLElement,
    cell: HTMLTableCellElement
  ) => {
    if (event.key === 'Escape') {
      returnToCell();
    } else if (event.key === 'Tab') {
      const widgets = widgetsIn(cell);
      const next = widgets[widgets.indexOf(widget) + (event.shiftKey ? -1 : 1)];
      if (next) {
        event.preventDefault();
        next.focus();
      }
    }
  };

  const handleGridKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    const target = event.target as HTMLElement;
    const cell = cellOf(target);
    if (target === cell) {
      handleCellKeyDown(event, cell);
    } else {
      handleWidgetKeyDown(event, target, cell);
    }
  };

  const commitCell = useCallback(
    (edit?: CellEdit) => {
      if (!edit) {
        return;
      }
      const {rowIndex, columnIndex, value} = edit;
      setCellEdit(undefined);
      if (value !== table.rows[rowIndex][columnIndex]) {
        onChange(setCell(table, rowIndex, columnIndex, value));
      }
    },
    [table, onChange]
  );

  const submitCell = useCallback(
    (edit?: CellEdit) => {
      commitCell(edit);
      returnToCell();
    },
    [commitCell, returnToCell]
  );

  const cancelCell = useCallback(() => setCellEdit(undefined), []);

  const deleteRowAt = useCallback(
    (rowIndex: number) => {
      const emptiesItsPage =
        rowIndex % PAGE_SIZE === 0 && rowIndex === table.rows.length - 1;
      onChange(deleteRow(table, rowIndex));
      if (emptiesItsPage) {
        setActiveCell(cell => ({...cell, row: PAGE_SIZE}));
      }
      returnToCell();
    },
    [table, onChange, returnToCell]
  );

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
    if (nameEdit) {
      const error = nameEditError(nameEdit);
      if (error) {
        setNameEdit({...nameEdit, error});
        return;
      }
      applyName(nameEdit);
    }
    returnToCell();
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
    returnToCell();
  };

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
      <Typography id={keyboardHintId} variant="body3">
        Use the arrow keys to move between cells. Press Enter to edit a cell and
        Escape to stop editing.
      </Typography>
      <div className={styles.scroller}>
        <table
          ref={tableRef}
          className={styles.table}
          role="grid"
          aria-label="CSV editor"
          aria-describedby={keyboardHintId}
          onFocus={handleGridFocus}
          onKeyDown={handleGridKeyDown}
        >
          <thead>
            <tr>
              <th scope="col" tabIndex={headerTabIndexAt(0)}>
                Row
              </th>
              {table.columns.map((column, columnIndex) => {
                const isEditing = nameEdit?.columnIndex === columnIndex;
                return (
                  <th
                    key={columnIndex}
                    scope="col"
                    tabIndex={headerTabIndexAt(columnIndex + 1)}
                  >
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
                        tabIndex={-1}
                      />
                      <IconButton
                        aria-label={`Delete column ${column}`}
                        variant="text"
                        color="secondary"
                        size="extraSmall"
                        tabIndex={-1}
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
              const isActiveRow = shownIndex + 1 === activeRow;
              return (
                <CsvEditorRow
                  key={rowIndex}
                  row={row}
                  rowIndex={rowIndex}
                  columns={table.columns}
                  activeColumn={isActiveRow ? activeColumn : undefined}
                  cellEdit={
                    cellEdit?.rowIndex === rowIndex ? cellEdit : undefined
                  }
                  emptyCellNoteId={emptyCellNoteId}
                  onEditCell={setCellEdit}
                  onCommitCell={commitCell}
                  onSubmitCell={submitCell}
                  onCancelCell={cancelCell}
                  onDeleteRow={deleteRowAt}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CsvEditor;
