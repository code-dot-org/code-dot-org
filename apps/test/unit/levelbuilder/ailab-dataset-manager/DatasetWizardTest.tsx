import {fireEvent, render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import {saveDataset} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetApi';
import DatasetWizard from '@cdo/apps/levelbuilder/ailab-dataset-manager/DatasetWizard';

jest.mock('@cdo/apps/levelbuilder/ailab-dataset-manager/datasetApi');

const FITNESS_CSV = [
  'ID,Steps,Activity,Day Type',
  'A1,4000,Walk,Rest Day',
  'A2,9000,Run,Active Day',
  'A3,,Walk,Rest Day',
  'A4,7000,Run,Active Day',
].join('\n');

const PETS_CSV = ['Pet,Legs', 'Rex,4', 'Tweety,2'].join('\n');

function renderWizard() {
  const {container} = render(
    <DatasetWizard
      existingDatasets={[{id: 'pets', name: 'Pets'}]}
      maxCsvBytes={5 * 2 ** 20}
    />
  );
  return (csv: string, fileName: string) => {
    const file = new File([csv], fileName, {type: 'text/csv'});
    // The file input hides behind the Upload button, out of reach of role queries.
    // eslint-disable-next-line no-restricted-properties
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: {files: [file]},
    });
    return file;
  };
}

const textField = (label: string) =>
  screen.getByRole('textbox', {name: new RegExp(`^${label}`)});

const shownMetadata = () =>
  JSON.parse(screen.getByText(/"fields":/).textContent!);

describe('DatasetWizard', () => {
  afterEach(() => jest.restoreAllMocks());

  it('shows only the upload step before an upload', () => {
    renderWizard();

    expect(
      screen.getByRole('button', {name: 'Upload a CSV'})
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', {level: 2})).toHaveLength(1);
  });

  it('fills the form from the CSV and warns about dropped rows', async () => {
    renderWizard()(FITNESS_CSV, 'daily fitness.csv');

    expect(await screen.findByText('3. Columns')).toBeInTheDocument();
    expect(
      screen.getByText(
        'AI Lab drops 1 row with empty cells. The row count leaves them out.'
      )
    ).toBeInTheDocument();
    expect(textField('Dataset ID')).toHaveValue('daily_fitness');
    expect(textField('Name')).toHaveValue('Daily Fitness');
    expect(
      screen.getByText('This CSV has 3 rows and 4 columns.')
    ).toBeInTheDocument();
    expect(shownMetadata()).toMatchObject({
      name: 'daily_fitness',
      defaultIdColumn: 'ID',
      defaultLabelColumn: 'Day Type',
      fields: [
        {id: 'ID', type: 'categorical'},
        {id: 'Steps', type: 'numerical'},
        {id: 'Activity', type: 'categorical'},
        {id: 'Day Type', type: 'categorical'},
      ],
    });
  });

  it.each([
    ['too few rows', 'Pet,Legs\nRex,4', 'The CSV needs at least 2 rows'],
    ['too few columns', 'Pet\nRex\nTweety', 'The CSV needs at least 2 columns'],
  ])('reports a CSV with %s', async (_, csv, error) => {
    renderWizard()(csv, 'bad.csv');

    expect(await screen.findByText(new RegExp(error))).toBeInTheDocument();
    expect(screen.queryByText('2. Dataset details')).not.toBeInTheDocument();
  });

  it('refuses a CSV over the size limit without reading it', async () => {
    renderWizard()(`Pet,Legs\n${'Rex,4\n'.repeat(900_000)}`, 'big.csv');

    expect(
      await screen.findByText('The CSV must be 5 MB or less.')
    ).toBeInTheDocument();
    expect(screen.queryByText('2. Dataset details')).not.toBeInTheDocument();
  });

  it('reports a file that cannot be read', async () => {
    jest
      .spyOn(FileReader.prototype, 'readAsText')
      .mockImplementation(function (this: FileReader) {
        this.dispatchEvent(new ProgressEvent('error'));
      });
    renderWizard()(PETS_CSV, 'pets.csv');

    expect(
      await screen.findByText('The wizard could not read this file.')
    ).toBeInTheDocument();
  });

  it('keeps the last good upload when a file is rejected', async () => {
    const upload = renderWizard();
    upload(PETS_CSV, 'pets.csv');
    fireEvent.change(await screen.findByRole('textbox', {name: /^Name/}), {
      target: {value: 'My pets'},
    });

    upload('Pet\nRex\nTweety', 'bad.csv');

    expect(
      await screen.findByText(/The form still shows pets.csv/)
    ).toBeInTheDocument();
    expect(textField('Name')).toHaveValue('My pets');
  });

  it('replaces every value on a new upload', async () => {
    const upload = renderWizard();
    upload(FITNESS_CSV, 'fitness.csv');
    fireEvent.change(await screen.findByRole('textbox', {name: /^Name/}), {
      target: {value: 'My fitness'},
    });

    upload(PETS_CSV, 'pets.csv');

    expect(await screen.findByText(/^pets.csv\./)).toBeInTheDocument();
    expect(textField('Name')).toHaveValue('Pets');
    expect(
      screen.getByText(/This ID belongs to the dataset "Pets"/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/AI Lab drops/)).not.toBeInTheDocument();
    expect(shownMetadata().fields.map(({id}: {id: string}) => id)).toEqual([
      'Pet',
      'Legs',
    ]);
  });

  it('shows changes in the metadata and saves them with the file', async () => {
    jest.mocked(saveDataset).mockResolvedValue([]);
    const file = renderWizard()(FITNESS_CSV, 'fitness.csv');
    fireEvent.change(await screen.findByRole('textbox', {name: /^Source/}), {
      target: {value: 'A class survey'},
    });
    fireEvent.change(
      screen.getByRole('textbox', {name: 'Description of Steps'}),
      {target: {value: 'Steps walked'}}
    );

    expect(shownMetadata().card.source).toBe('A class survey');
    expect(shownMetadata().fields[1].description).toBe('Steps walked');

    fireEvent.click(screen.getByRole('button', {name: 'Save dataset'}));

    expect(await screen.findByText(/The dataset is saved/)).toBeInTheDocument();
    expect(saveDataset).toHaveBeenCalledWith(
      file,
      expect.objectContaining({
        id: 'fitness',
        rowCount: 3,
        source: 'A class survey',
      })
    );
  });

  it('warns about the ID of a dataset saved on this page', async () => {
    jest.mocked(saveDataset).mockResolvedValue([]);
    const upload = renderWizard();
    upload(FITNESS_CSV, 'fitness.csv');
    fireEvent.click(await screen.findByRole('button', {name: 'Save dataset'}));
    await screen.findByText(/The dataset is saved/);

    upload(PETS_CSV, 'fitness.csv');

    await screen.findByRole('textbox', {name: 'Description of Legs'});
    expect(
      screen.getByText(/This ID belongs to the dataset "Fitness"/)
    ).toBeInTheDocument();
  });
});
