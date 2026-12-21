import {act, fireEvent, render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React, {useState} from 'react';

import CsvEditor, {
  PAGE_SIZE,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/CsvEditor';
import type {CsvTable} from '@cdo/apps/levelbuilder/ailab-dataset-manager/csvTable';

const TABLE: CsvTable = {
  columns: ['ID', 'Steps'],
  rows: [
    ['A1', '4000'],
    ['A2', ''],
  ],
};

function renderEditor(table = TABLE) {
  const onChange = jest.fn();
  const {rerender} = render(
    <CsvEditor id="editor" table={table} onChange={onChange} />
  );
  const setTable = (nextTable: CsvTable) =>
    rerender(<CsvEditor id="editor" table={nextTable} onChange={onChange} />);
  return {onChange, setTable};
}

function EditableEditor({initialTable}: {initialTable: CsvTable}) {
  const [table, setTable] = useState(initialTable);
  return <CsvEditor id="editor" table={table} onChange={setTable} />;
}

const field = (name: string) => screen.getByRole('textbox', {name});
const button = (name: string) => screen.getByRole('button', {name});
const cellOf = (element: HTMLElement) =>
  element.closest('td, th') as HTMLElement;

const tabStops = () =>
  Array.from(screen.getByRole('grid').querySelectorAll('[tabindex="0"]'));

function focus(element: HTMLElement) {
  act(() => element.focus());
}

const tableOf = (rowCount: number): CsvTable => ({
  columns: ['ID', 'Steps'],
  rows: Array.from({length: rowCount}, (_, index) => [
    `A${index + 1}`,
    String(index),
  ]),
});

describe('CsvEditor', () => {
  it('changes a cell when the cell loses focus', () => {
    const {onChange} = renderEditor();

    fireEvent.change(field('Steps, row 1'), {target: {value: '4500'}});
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(field('Steps, row 1'));

    expect(onChange).toHaveBeenCalledWith({
      columns: ['ID', 'Steps'],
      rows: [
        ['A1', '4500'],
        ['A2', ''],
      ],
    });
  });

  it('changes a cell on Enter and drops the typed value on Escape', () => {
    const {onChange} = renderEditor();

    fireEvent.change(field('ID, row 1'), {target: {value: 'B1'}});
    fireEvent.keyDown(field('ID, row 1'), {key: 'Escape'});
    fireEvent.blur(field('ID, row 1'));
    expect(field('ID, row 1')).toHaveValue('A1');
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(field('ID, row 1'), {target: {value: 'B1'}});
    const isLineBreakTyped = fireEvent.keyDown(field('ID, row 1'), {
      key: 'Enter',
    });
    expect(isLineBreakTyped).toBe(false);
    expect(onChange.mock.lastCall[0].rows[0]).toEqual(['B1', '4000']);
  });

  it('marks empty cells, including one emptied while typing', () => {
    renderEditor();

    expect(field('Steps, row 2')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Steps, row 2')).toHaveAccessibleDescription(
      'Highlighted cells are empty. AI Lab leaves out every row with an empty cell.'
    );
    expect(field('Steps, row 1')).toHaveAttribute('aria-invalid', 'false');

    fireEvent.change(field('Steps, row 1'), {target: {value: ''}});

    expect(field('Steps, row 1')).toHaveAttribute('aria-invalid', 'true');
  });

  it('renames a column and reports the old and new names', () => {
    const {onChange} = renderEditor();

    fireEvent.change(field('Name of column 2'), {
      target: {value: ' Step Count '},
    });
    fireEvent.blur(field('Name of column 2'));

    expect(onChange).toHaveBeenCalledWith(
      {...TABLE, columns: ['ID', 'Step Count']},
      {from: 'Steps', to: 'Step Count'}
    );
  });

  it('shows an error for a blank or taken column name', () => {
    const {onChange} = renderEditor();

    fireEvent.change(field('Name of column 2'), {target: {value: ' '}});
    fireEvent.keyDown(field('Name of column 2'), {key: 'Enter'});
    expect(field('Name of column 2')).toHaveAccessibleDescription(
      'A column name cannot be blank.'
    );

    fireEvent.change(field('Name of column 2'), {target: {value: 'ID'}});
    fireEvent.keyDown(field('Name of column 2'), {key: 'Enter'});
    expect(field('Name of column 2')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Name of column 2')).toHaveAccessibleDescription(
      'Another column is named "ID".'
    );

    expect(onChange).not.toHaveBeenCalled();
  });

  it('drops a refused column name on Escape', () => {
    renderEditor();

    fireEvent.change(field('Name of column 2'), {target: {value: 'ID'}});
    fireEvent.keyDown(field('Name of column 2'), {key: 'Enter'});
    fireEvent.keyDown(field('Name of column 2'), {key: 'Escape'});

    expect(field('Name of column 2')).toHaveValue('Steps');
    expect(
      screen.queryByText('Another column is named "ID".')
    ).not.toBeInTheDocument();
  });

  it('drops a refused column name when the field loses focus', () => {
    const {onChange} = renderEditor();

    fireEvent.change(field('Name of column 2'), {target: {value: 'ID'}});
    fireEvent.blur(field('Name of column 2'));

    expect(field('Name of column 2')).toHaveValue('Steps');
    expect(field('Name of column 2')).not.toHaveAttribute('aria-invalid');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('drops a refused column name when a column is deleted', () => {
    renderEditor({
      columns: ['ID', 'Steps', 'Sleep'],
      rows: [['A1', '4000', '7']],
    });

    fireEvent.change(field('Name of column 3'), {target: {value: 'ID'}});
    fireEvent.keyDown(field('Name of column 3'), {key: 'Enter'});
    fireEvent.click(screen.getByRole('button', {name: 'Delete column Steps'}));

    expect(field('Name of column 3')).toHaveValue('Sleep');
  });

  it('waits for an input method to finish before Enter commits', () => {
    const {onChange} = renderEditor();

    fireEvent.change(field('ID, row 1'), {target: {value: 'B1'}});
    fireEvent.keyDown(field('ID, row 1'), {key: 'Enter', isComposing: true});

    expect(onChange).not.toHaveBeenCalled();
  });

  it('focuses the new row or column', () => {
    render(<EditableEditor initialTable={TABLE} />);

    fireEvent.click(screen.getByRole('button', {name: 'Add row'}));
    expect(field('ID, row 3')).toHaveFocus();

    fireEvent.click(screen.getByRole('button', {name: 'Add column'}));
    expect(field('Name of column 3')).toHaveFocus();
  });

  it('adds and deletes rows', () => {
    const {onChange} = renderEditor();

    fireEvent.click(screen.getByRole('button', {name: 'Add row'}));
    expect(onChange.mock.lastCall[0].rows).toEqual([...TABLE.rows, ['', '']]);

    fireEvent.click(screen.getByRole('button', {name: 'Delete row 1'}));
    expect(onChange.mock.lastCall[0].rows).toEqual([['A2', '']]);
  });

  it('adds and deletes columns', () => {
    const {onChange} = renderEditor();

    fireEvent.click(screen.getByRole('button', {name: 'Add column'}));
    expect(onChange.mock.lastCall[0]).toEqual({
      columns: ['ID', 'Steps', 'Column 3'],
      rows: [
        ['A1', '4000', ''],
        ['A2', '', ''],
      ],
    });

    fireEvent.click(screen.getByRole('button', {name: 'Delete column ID'}));
    expect(onChange.mock.lastCall[0]).toEqual({
      columns: ['Steps'],
      rows: [['4000'], ['']],
    });
  });

  it('shows the rows a page at a time', () => {
    const rowCount = PAGE_SIZE + 1;
    renderEditor(tableOf(rowCount));

    expect(
      screen.getByText(`Rows 1 to ${PAGE_SIZE} of ${rowCount}`)
    ).toBeVisible();
    expect(screen.getByRole('button', {name: 'Previous rows'})).toBeDisabled();
    expect(
      screen.queryByRole('textbox', {name: `ID, row ${rowCount}`})
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: 'Next rows'}));

    expect(
      screen.getByText(`Rows ${rowCount} to ${rowCount} of ${rowCount}`)
    ).toBeVisible();
    expect(field(`ID, row ${rowCount}`)).toHaveValue(`A${rowCount}`);
    expect(screen.getByRole('button', {name: 'Next rows'})).toBeDisabled();

    fireEvent.click(screen.getByRole('button', {name: 'Previous rows'}));
    expect(field('ID, row 1')).toHaveValue('A1');
  });

  it('is one tab stop, moved between cells by the arrow keys', () => {
    renderEditor();
    expect(tabStops()).toEqual([cellOf(field('ID, row 1'))]);

    focus(cellOf(field('ID, row 1')));
    fireEvent.keyDown(document.activeElement!, {key: 'ArrowRight'});
    fireEvent.keyDown(document.activeElement!, {key: 'ArrowDown'});
    expect(cellOf(field('Steps, row 2'))).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, {key: 'ArrowDown'});
    expect(cellOf(field('Steps, row 2'))).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, {
      key: 'ArrowLeft',
      altKey: true,
    });
    expect(cellOf(field('Steps, row 2'))).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, {key: 'Home'});
    expect(cellOf(button('Delete row 2'))).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, {key: 'End', ctrlKey: true});
    fireEvent.keyDown(document.activeElement!, {key: 'ArrowUp'});
    expect(cellOf(field('Steps, row 1'))).toHaveFocus();
    expect(tabStops()).toEqual([cellOf(field('Steps, row 1'))]);
  });

  it('edits a cell on Enter and returns to the cell on Enter or Escape', () => {
    const {onChange} = renderEditor();
    const cell = cellOf(field('ID, row 1'));

    focus(cell);
    fireEvent.keyDown(cell, {key: 'Enter'});
    expect(field('ID, row 1')).toHaveFocus();
    fireEvent.change(field('ID, row 1'), {target: {value: 'B1'}});
    fireEvent.keyDown(field('ID, row 1'), {key: 'Enter'});
    expect(cell).toHaveFocus();
    expect(onChange).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(cell, {key: 'F2'});
    fireEvent.change(field('ID, row 1'), {target: {value: 'C1'}});
    fireEvent.keyDown(field('ID, row 1'), {key: 'Escape'});
    expect(cell).toHaveFocus();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('returns to a column header only once its new name is accepted', () => {
    renderEditor();
    const header = cellOf(field('Name of column 2'));

    focus(header);
    fireEvent.keyDown(header, {key: 'Enter'});
    fireEvent.change(field('Name of column 2'), {target: {value: 'ID'}});
    fireEvent.keyDown(field('Name of column 2'), {key: 'Enter'});
    expect(field('Name of column 2')).toHaveFocus();

    fireEvent.change(field('Name of column 2'), {target: {value: 'Count'}});
    fireEvent.keyDown(field('Name of column 2'), {key: 'Enter'});
    expect(header).toHaveFocus();
  });

  it('moves between the controls in a cell with Tab', () => {
    renderEditor();
    const header = cellOf(field('Name of column 2'));

    focus(field('Name of column 2'));
    fireEvent.keyDown(field('Name of column 2'), {key: 'Tab'});
    expect(button('Delete column Steps')).toHaveFocus();

    fireEvent.keyDown(button('Delete column Steps'), {key: 'Escape'});
    expect(header).toHaveFocus();
  });

  it('keeps focus in the table when the focused row is deleted', () => {
    render(<EditableEditor initialTable={TABLE} />);

    focus(button('Delete row 2'));
    fireEvent.click(button('Delete row 2'));

    expect(cellOf(button('Delete row 1'))).toHaveFocus();
    expect(tabStops()).toEqual([cellOf(button('Delete row 1'))]);
  });

  it('focuses the row before a deleted row that was alone on its page', () => {
    render(<EditableEditor initialTable={tableOf(PAGE_SIZE + 1)} />);
    fireEvent.click(screen.getByRole('button', {name: 'Next rows'}));

    focus(button(`Delete row ${PAGE_SIZE + 1}`));
    fireEvent.click(button(`Delete row ${PAGE_SIZE + 1}`));

    expect(cellOf(button(`Delete row ${PAGE_SIZE}`))).toHaveFocus();
  });

  it('keeps the last page in view as rows come and go', () => {
    const {onChange, setTable} = renderEditor(tableOf(PAGE_SIZE));
    expect(
      screen.queryByRole('button', {name: 'Next rows'})
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: 'Add row'}));
    setTable(onChange.mock.lastCall[0]);
    expect(field(`ID, row ${PAGE_SIZE + 1}`)).toHaveValue('');

    setTable(tableOf(PAGE_SIZE));
    expect(field(`ID, row ${PAGE_SIZE}`)).toHaveValue(`A${PAGE_SIZE}`);
  });
});
