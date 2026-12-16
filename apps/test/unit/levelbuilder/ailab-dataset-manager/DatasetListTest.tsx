import {fireEvent, render, screen, within} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import DatasetList, {
  type ListedDataset,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/DatasetList';
import RailsAuthenticityToken from '@cdo/apps/lib/util/RailsAuthenticityToken';

const BLOCKER = 'A level names this dataset. Remove it from that level first.';

const ANTS: ListedDataset = {
  id: 'ants',
  name: 'Ant Farm',
  rowCount: 12,
  path: '/ailab_datasets/ants/csv?v=1',
  metadataPath: '/ailab_datasets/ants/metadata?v=1',
  levels: [{name: 'Ant Level', editPath: '/levels/7/edit'}],
  deletionBlocker: BLOCKER,
};

const BIRDS: ListedDataset = {
  id: 'birds',
  name: 'Backyard Birds',
  rowCount: 40,
  isToy: true,
  path: '/ailab_datasets/birds/csv?v=2',
  metadataPath: '/ailab_datasets/birds/metadata?v=2',
  levels: [],
  deletionBlocker: null,
};

const CATS: ListedDataset = {...ANTS, id: 'cats', name: 'Cats', isToy: true};

const renderList = (datasets = [ANTS, BIRDS]) =>
  render(<DatasetList datasets={datasets} />);

const rowOf = (id: string) =>
  within(screen.getByRole('row', {name: new RegExp(`^${id} `)}));

const searchBox = () => screen.getByRole('textbox', {name: /^Search by/});

const search = (query: string) =>
  fireEvent.change(searchBox(), {target: {value: query}});

const choose = (filter: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', {name: filter}), {
    target: {value},
  });

const listedIds = () =>
  screen
    .queryAllByRole('row')
    .slice(1)
    .map(row => within(row).getAllByRole('cell')[0].textContent);

const openDeleteDialog = (name: string) => {
  fireEvent.click(screen.getByRole('button', {name: `Delete ${name}`}));
  return within(screen.getByRole('alertdialog', {name: `Delete ${name}?`}));
};

describe('DatasetList', () => {
  beforeEach(() => {
    jest
      .spyOn(RailsAuthenticityToken, 'getRailsCSRFMetaTags')
      .mockReturnValue({param: 'authenticity_token', token: 'token-1'});
  });

  afterEach(() => jest.restoreAllMocks());

  it('lists each dataset with its files, its levels and a link to edit it', () => {
    renderList();

    const ants = rowOf('ants');
    expect(ants.getByRole('cell', {name: 'Ant Farm'})).toBeInTheDocument();
    expect(ants.getByRole('cell', {name: '12'})).toBeInTheDocument();
    expect(ants.getByRole('cell', {name: 'Shown'})).toBeInTheDocument();
    expect(ants.getByRole('link', {name: 'CSV'})).toHaveAttribute(
      'href',
      ANTS.path
    );
    expect(ants.getByRole('link', {name: 'Metadata'})).toHaveAttribute(
      'href',
      ANTS.metadataPath
    );
    expect(ants.getByRole('link', {name: 'Ant Level'})).toHaveAttribute(
      'href',
      '/levels/7/edit'
    );
    expect(ants.getByRole('link', {name: 'Edit Ant Farm'})).toHaveAttribute(
      'href',
      '/ailab_datasets/ants/edit'
    );

    const birds = rowOf('birds');
    expect(birds.getByRole('cell', {name: 'Hidden'})).toBeInTheDocument();
    expect(birds.getByRole('cell', {name: 'None'})).toBeInTheDocument();
  });

  it('disables Delete and says why for a dataset that cannot be deleted', async () => {
    renderList();

    const deleteAnts = screen.getByRole('button', {name: 'Delete Ant Farm'});
    expect(deleteAnts).toBeDisabled();
    fireEvent.mouseOver(deleteAnts);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(BLOCKER);

    expect(
      screen.getByRole('button', {name: 'Delete Backyard Birds'})
    ).toBeEnabled();
  });

  it('asks for confirmation, then posts a delete for the dataset', () => {
    renderList();

    const dialog = openDeleteDialog('Backyard Birds');
    expect(
      dialog.getByText('This removes its CSV and metadata files.')
    ).toBeInTheDocument();
    const confirm = dialog.getByRole<HTMLButtonElement>('button', {
      name: 'Delete',
    });
    expect(confirm).toHaveAttribute('type', 'submit');
    expect(confirm.form).toHaveAttribute('method', 'post');
    expect(confirm.form).toHaveAttribute('action', '/ailab_datasets/birds');
    expect(confirm.form).toHaveFormValues({
      _method: 'delete',
      authenticity_token: 'token-1',
    });

    fireEvent.submit(confirm);
    expect(confirm).toBeDisabled();
  });

  it('warns about student projects when the dataset picker shows the dataset', () => {
    renderList([{...BIRDS, isToy: false}]);

    expect(
      openDeleteDialog('Backyard Birds').getByText(
        /Student projects that chose it in the dataset picker may be lost\.$/
      )
    ).toBeInTheDocument();
  });

  it('searches dataset IDs, dataset names and level names as the text changes', () => {
    renderList();

    search('BACKYARD');
    expect(listedIds()).toEqual(['birds']);
    search(' ants ');
    expect(listedIds()).toEqual(['ants']);
    search('ant level');
    expect(listedIds()).toEqual(['ants']);
    search('whales');
    expect(listedIds()).toEqual([]);
    expect(
      screen.getByText('No datasets match this search.')
    ).toBeInTheDocument();
  });

  it('filters on the dataset picker and on being named by levels', () => {
    renderList([ANTS, BIRDS, CATS]);

    choose('Dataset picker', 'shown');
    expect(listedIds()).toEqual(['ants']);
    choose('Dataset picker', 'hidden');
    expect(listedIds()).toEqual(['birds', 'cats']);
    choose('Named by levels', 'used');
    expect(listedIds()).toEqual(['cats']);
    choose('Dataset picker', '');
    expect(listedIds()).toEqual(['ants', 'cats']);
    choose('Named by levels', 'unused');
    expect(listedIds()).toEqual(['birds']);
  });

  it('shows all datasets again on request once a filter is set', () => {
    renderList();
    const showAll = {name: 'Show all datasets'};
    expect(screen.queryByRole('button', showAll)).not.toBeInTheDocument();
    search('  ');
    expect(screen.queryByRole('button', showAll)).not.toBeInTheDocument();

    search('bird');
    choose('Dataset picker', 'hidden');
    fireEvent.click(screen.getByRole('button', showAll));

    expect(listedIds()).toEqual(['ants', 'birds']);
    expect(searchBox()).toHaveValue('');
    expect(screen.getByRole('combobox', {name: 'Dataset picker'})).toHaveValue(
      ''
    );
  });

  it('says so when no dataset is saved', () => {
    renderList([]);
    choose('Dataset picker', 'hidden');

    expect(
      screen.getByText('No datasets have been saved yet.')
    ).toBeInTheDocument();
  });
});
