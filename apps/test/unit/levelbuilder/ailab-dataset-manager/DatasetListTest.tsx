import {fireEvent, render, screen, within} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import DatasetList, {
  type DatasetFilters,
  type ListedDataset,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/DatasetList';
import RailsAuthenticityToken from '@cdo/apps/lib/util/RailsAuthenticityToken';

const NO_FILTERS: DatasetFilters = {q: '', picker: '', usage: ''};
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

const renderList = (datasets = [ANTS, BIRDS], filters = NO_FILTERS) =>
  render(<DatasetList datasets={datasets} filters={filters} />);

const rowOf = (id: string) =>
  within(screen.getByRole('row', {name: new RegExp(`^${id} `)}));

const searchForm = () =>
  screen.getByRole<HTMLInputElement>('textbox', {name: /^Search by/}).form;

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
  });

  it('warns about student projects when the dataset picker shows the dataset', () => {
    renderList([{...BIRDS, isToy: false}]);

    expect(
      openDeleteDialog('Backyard Birds').getByText(
        /Student projects that chose it in the dataset picker may be lost\.$/
      )
    ).toBeInTheDocument();
  });

  it('searches with a GET form that shows the applied filters', () => {
    renderList([BIRDS], {q: 'bird', picker: 'hidden', usage: 'unused'});

    expect(searchForm()).toHaveAttribute('method', 'get');
    expect(searchForm()).toHaveAttribute('action', '/ailab_datasets');
    expect(searchForm()).toHaveFormValues({
      q: 'bird',
      picker: 'hidden',
      usage: 'unused',
    });
    expect(
      screen.getByRole('link', {name: 'Show all datasets'})
    ).toHaveAttribute('href', '/ailab_datasets');

    fireEvent.change(screen.getByRole('combobox', {name: 'Named by levels'}), {
      target: {value: 'used'},
    });
    expect(searchForm()).toHaveFormValues({usage: 'used'});
  });

  it('says whether no dataset is saved or none matches the search', () => {
    const {unmount} = renderList([]);
    expect(
      screen.getByText('No datasets have been saved yet.')
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', {name: 'Show all datasets'})
    ).not.toBeInTheDocument();
    unmount();

    renderList([], {...NO_FILTERS, q: 'whales'});
    expect(
      screen.getByText('No datasets match this search.')
    ).toBeInTheDocument();
  });
});
