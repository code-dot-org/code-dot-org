import {fireEvent, render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import {saveDataset} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetApi';
import {draftFromCsv} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetDraft';
import SaveDataset from '@cdo/apps/levelbuilder/ailab-dataset-manager/SaveDataset';

jest.mock('@cdo/apps/levelbuilder/ailab-dataset-manager/datasetApi');

const DRAFT = draftFromCsv('fitness.csv', [
  {ID: 'A1', Steps: '4000', 'Day Type': 'Rest Day'},
  {ID: 'A2', Steps: '9000', 'Day Type': 'Active Day'},
]);

const CSV = new File(['ID,Steps,Day Type'], 'fitness.csv');

const SAVED = 'The dataset is saved. You can select it in an AI Lab level.';

const saveButton = () => screen.getByRole('button', {name: 'Save dataset'});

describe('SaveDataset', () => {
  it('saves the CSV and the draft, then says the dataset is saved', async () => {
    jest.mocked(saveDataset).mockResolvedValue([]);
    render(
      <SaveDataset csv={CSV} draft={DRAFT} isCsvValid onSaved={jest.fn()} />
    );

    fireEvent.click(saveButton());

    expect(saveButton()).toBeDisabled();
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
    expect(saveDataset).toHaveBeenCalledWith(CSV, DRAFT);
  });

  it('reports a save only when it succeeds', async () => {
    const onSaved = jest.fn();
    jest.mocked(saveDataset).mockResolvedValueOnce(['CSV: must be a file']);
    jest.mocked(saveDataset).mockResolvedValueOnce([]);
    render(
      <SaveDataset csv={CSV} draft={DRAFT} isCsvValid onSaved={onSaved} />
    );

    fireEvent.click(saveButton());
    await screen.findByText(/The dataset is not saved/);
    expect(onSaved).not.toHaveBeenCalled();

    fireEvent.click(saveButton());
    await screen.findByText(SAVED);
    expect(onSaved).toHaveBeenCalledWith(DRAFT);
  });

  it('shows the problems that stopped the save', async () => {
    jest
      .mocked(saveDataset)
      .mockResolvedValue(['Name: must not be blank', 'CSV: must be a file']);
    render(
      <SaveDataset csv={CSV} draft={DRAFT} isCsvValid onSaved={jest.fn()} />
    );

    fireEvent.click(saveButton());

    expect(
      await screen.findByText(
        'The dataset is not saved. Name: must not be blank; CSV: must be a file'
      )
    ).toBeInTheDocument();
  });

  it.each([
    ['draft', {draft: {...DRAFT, name: 'Steps'}}],
    ['CSV', {csv: new File(['ID,Steps'], 'fitness.csv')}],
  ])('drops the result once the %s changes', async (_, change) => {
    jest.mocked(saveDataset).mockResolvedValue([]);
    const {rerender} = render(
      <SaveDataset csv={CSV} draft={DRAFT} isCsvValid onSaved={jest.fn()} />
    );
    fireEvent.click(saveButton());
    await screen.findByText(SAVED);

    rerender(
      <SaveDataset
        csv={CSV}
        draft={DRAFT}
        isCsvValid
        onSaved={jest.fn()}
        {...change}
      />
    );

    expect(screen.queryByText(SAVED)).not.toBeInTheDocument();
  });

  it('cannot save a draft that is not ready', () => {
    render(
      <SaveDataset
        csv={CSV}
        draft={{...DRAFT, id: 'fitness app'}}
        isCsvValid
        onSaved={jest.fn()}
      />
    );

    expect(saveButton()).toBeDisabled();
  });

  it('cannot save a CSV that is not valid', () => {
    render(
      <SaveDataset
        csv={CSV}
        draft={DRAFT}
        isCsvValid={false}
        onSaved={jest.fn()}
      />
    );

    expect(saveButton()).toBeDisabled();
  });
});
