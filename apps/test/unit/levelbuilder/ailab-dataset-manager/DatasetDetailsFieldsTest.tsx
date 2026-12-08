import {fireEvent, render, screen, within} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import DatasetDetailsFields from '@cdo/apps/levelbuilder/ailab-dataset-manager/DatasetDetailsFields';
import {
  type DatasetDraft,
  draftFromCsv,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetDraft';

const ROWS = [
  {ID: 'A1', Steps: '4000', Activity: 'Walk', 'Day Type': 'Rest Day'},
  {ID: 'A2', Steps: '9000', Activity: 'Run', 'Day Type': 'Active Day'},
  {ID: 'A3', Steps: '5000', Activity: 'Walk', 'Day Type': 'Rest Day'},
];

const DRAFT = draftFromCsv('fitness.csv', ROWS);

const REPLACE_WARNING =
  'This ID belongs to the dataset "Zoo Animals". Use it only to replace that dataset.';

function renderFields(draft: DatasetDraft = DRAFT) {
  const onChange = jest.fn();
  render(
    <DatasetDetailsFields
      draft={draft}
      rows={ROWS}
      existingDatasets={[{id: 'zoo', name: 'Zoo Animals'}]}
      onChange={onChange}
    />
  );
  return onChange;
}

const textField = (label: string) =>
  screen.getByRole('textbox', {name: new RegExp(`^${label}`)});

const pickerCheckbox = () =>
  screen.getByRole('checkbox', {name: 'Hide from the dataset picker'});

const labelColumn = () =>
  screen.getByRole('combobox', {name: /^Default label column/});

const idColumn = () =>
  screen.getByRole('combobox', {name: /^Default ID column/});

const optionNames = (dropdown: HTMLElement) =>
  within(dropdown)
    .getAllByRole('option')
    .map(option => option.textContent);

describe('DatasetDetailsFields', () => {
  it('shows the values of the draft and the size of the CSV', () => {
    renderFields();

    expect(
      screen.getByText('This CSV has 3 rows and 4 columns.')
    ).toBeInTheDocument();
    expect(textField('Dataset ID')).toHaveValue('fitness');
    expect(textField('Name')).toHaveValue('Fitness');
    expect(pickerCheckbox()).toBeChecked();
    expect(labelColumn()).toHaveValue('Day Type');
    expect(idColumn()).toHaveValue('ID');
    expect(screen.queryByText(REPLACE_WARNING)).not.toBeInTheDocument();
  });

  it.each([
    {label: 'Dataset ID', key: 'id', value: 'fitness_app'},
    {label: 'Name', key: 'name', value: 'Fitness App'},
    {label: 'Description', key: 'description', value: 'Days of exercise.'},
    {label: 'Source', key: 'source', value: 'A fitness app'},
    {label: 'Last updated', key: 'lastUpdated', value: '2025'},
    {label: 'Created by', key: 'createdBy', value: 'Code.org'},
    {label: 'Potential uses', key: 'potentialUses', value: 'Predict a day.'},
    {label: 'Potential misuses', key: 'potentialMisuses', value: 'Judging.'},
  ])('puts the $label in the draft', ({label, key, value}) => {
    const onChange = renderFields();

    fireEvent.change(textField(label), {target: {value}});

    expect(onChange).toHaveBeenCalledWith({...DRAFT, [key]: value});
  });

  it('puts the picker setting in the draft', () => {
    const onChange = renderFields();

    fireEvent.click(pickerCheckbox());

    expect(onChange).toHaveBeenCalledWith({...DRAFT, isToy: false});
    expect(pickerCheckbox()).toHaveAccessibleDescription(
      'Only levels that select this dataset show it to students.'
    );
  });

  it('puts the chosen label and ID columns in the draft', () => {
    const onChange = renderFields();

    fireEvent.change(labelColumn(), {target: {value: 'Activity'}});
    expect(onChange).toHaveBeenLastCalledWith({
      ...DRAFT,
      defaultLabelColumn: 'Activity',
    });

    fireEvent.change(idColumn(), {target: {value: 'Steps'}});
    expect(onChange).toHaveBeenLastCalledWith({
      ...DRAFT,
      defaultIdColumn: 'Steps',
    });
  });

  it('clears the label and ID columns when None is chosen', () => {
    const onChange = renderFields();

    fireEvent.change(labelColumn(), {target: {value: ''}});
    expect(onChange).toHaveBeenLastCalledWith({
      ...DRAFT,
      defaultLabelColumn: undefined,
    });

    fireEvent.change(idColumn(), {target: {value: ''}});
    expect(onChange).toHaveBeenLastCalledWith({
      ...DRAFT,
      defaultIdColumn: undefined,
    });
  });

  it('offers every usable column but the ID column as the label', () => {
    renderFields({...DRAFT, defaultIdColumn: 'Activity'});

    expect(optionNames(labelColumn())).toEqual([
      'None',
      'ID',
      'Steps',
      'Day Type',
    ]);
  });

  it('does not let the label column be the ID column', () => {
    renderFields();

    expect(
      within(idColumn()).getByRole('option', {name: 'Day Type (label)'})
    ).toBeDisabled();
  });

  it('does not let a column with repeated values be the ID column', () => {
    renderFields();

    expect(
      within(idColumn()).getByRole('option', {
        name: 'Activity (values repeat)',
      })
    ).toBeDisabled();
  });

  it('explains an ID that is not valid', () => {
    renderFields({...DRAFT, id: 'fitness app'});

    expect(textField('Dataset ID')).toHaveAccessibleDescription(
      'Use only letters, numbers, hyphens and underscores.'
    );
  });

  it('warns when the ID belongs to another dataset', () => {
    renderFields({...DRAFT, id: 'zoo'});

    expect(screen.getByText(REPLACE_WARNING)).toBeInTheDocument();
  });

  it('gives the exact ID when the ID differs from another only in case', () => {
    renderFields({...DRAFT, id: 'Zoo'});

    expect(
      screen.getByText(
        'The dataset "Zoo Animals" has the ID "zoo". Enter that ID to replace it, or choose another.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(REPLACE_WARNING)).not.toBeInTheDocument();
  });

  it('asks for a name', () => {
    renderFields({...DRAFT, name: ' '});

    expect(textField('Name')).toHaveAccessibleDescription('Enter a name.');
  });
});
