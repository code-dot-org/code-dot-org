import {fireEvent, render, screen, within} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import type {DataRow} from '@cdo/apps/ailab/engine';
import ColumnFields from '@cdo/apps/levelbuilder/ailab-dataset-manager/ColumnFields';
import {
  type DatasetDraft,
  draftFromCsv,
  setColumnType,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetDraft';

const ROWS = [
  {ID: 'A1', Steps: '4000', Activity: 'Walk', 'Day Type': 'Rest Day'},
  {ID: 'A2', Steps: '9000', Activity: 'Run', 'Day Type': 'Active Day'},
  {ID: 'A3', Steps: '4000', Activity: 'Walk', 'Day Type': 'Rest Day'},
];

const DRAFT = draftFromCsv('fitness.csv', ROWS);

// 51 different values is 1 more than a categorical column can have.
const SCORE_ROWS = Array.from({length: 51}, (_, index) => ({
  Player: `P${index}`,
  Score: String(index * 10),
}));

const SCORE_DRAFT = draftFromCsv('scores.csv', SCORE_ROWS);

const TOO_MANY_VALUES =
  'Too many values for a categorical column. Students cannot use this column.';

function renderFields(draft: DatasetDraft = DRAFT, rows: DataRow[] = ROWS) {
  const onChange = jest.fn();
  render(<ColumnFields draft={draft} rows={rows} onChange={onChange} />);
  return onChange;
}

const typeOf = (column: string) =>
  screen.getByRole('combobox', {name: `Type of ${column}`});

const rowOf = (column: string) =>
  screen.getByRole('row', {name: new RegExp(`^${column}`)});

describe('ColumnFields', () => {
  it('shows each column with its type and number of different values', () => {
    renderFields();

    expect(typeOf('ID')).toHaveValue('categorical');
    expect(typeOf('Steps')).toHaveValue('numerical');
    expect(typeOf('Activity')).toHaveValue('categorical');
    expect(typeOf('Day Type')).toHaveValue('categorical');
    expect(within(rowOf('ID')).getByText('3')).toBeInTheDocument();
    expect(within(rowOf('Steps')).getByText('2')).toBeInTheDocument();
  });

  it('offers numerical only for a column that holds only numbers', () => {
    renderFields();

    expect(
      within(typeOf('Steps')).getByRole('option', {name: 'Numerical'})
    ).toBeEnabled();
    expect(
      within(typeOf('Activity')).getByRole('option', {
        name: 'Numerical (has text)',
      })
    ).toBeDisabled();
  });

  it('puts a new type in the draft', () => {
    const onChange = renderFields();

    fireEvent.change(typeOf('Steps'), {target: {value: 'categorical'}});

    expect(onChange).toHaveBeenCalledWith(
      setColumnType(DRAFT, ROWS, 'Steps', 'categorical')
    );
  });

  it('shows and changes the descriptions of the draft', () => {
    const columns = DRAFT.columns.map(column => ({
      ...column,
      description: `About ${column.id}`,
    }));
    const onChange = renderFields({...DRAFT, columns});
    const steps = screen.getByRole('textbox', {name: 'Description of Steps'});
    expect(steps).toHaveValue('About Steps');

    fireEvent.change(steps, {target: {value: 'Steps the phone counted.'}});

    expect(onChange).toHaveBeenCalledWith({
      ...DRAFT,
      columns: columns.map(column =>
        column.id === 'Steps'
          ? {...column, description: 'Steps the phone counted.'}
          : column
      ),
    });
  });

  it('warns when a categorical column has too many values', () => {
    renderFields(
      setColumnType(SCORE_DRAFT, SCORE_ROWS, 'Score', 'categorical'),
      SCORE_ROWS
    );

    expect(within(rowOf('Score')).getByRole('status')).toHaveTextContent(
      TOO_MANY_VALUES
    );
    expect(typeOf('Score')).toHaveAccessibleDescription(TOO_MANY_VALUES);
    expect(typeOf('Player')).not.toHaveAccessibleDescription();
  });

  it('does not warn about a numerical column or the ID column', () => {
    renderFields(SCORE_DRAFT, SCORE_ROWS);

    expect(SCORE_DRAFT.defaultIdColumn).toBe('Player');
    expect(screen.queryByText(TOO_MANY_VALUES)).not.toBeInTheDocument();
  });

  it('warns about a former ID column with too many values', () => {
    renderFields({...SCORE_DRAFT, defaultIdColumn: undefined}, SCORE_ROWS);

    expect(within(rowOf('Player')).getByText(TOO_MANY_VALUES)).toBeVisible();
  });
});
