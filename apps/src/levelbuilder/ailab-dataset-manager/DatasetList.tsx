import {Dialog} from '@code-dot-org/component-library/dialog';
import {SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import Link from '@code-dot-org/component-library/link';
import {MuiTextField} from '@code-dot-org/component-library/textField';
import {Button, Tooltip, Typography} from '@mui/material';
import React, {useState} from 'react';

import RailsAuthenticityToken from '@cdo/apps/lib/util/RailsAuthenticityToken';

import type {SavedDataset} from './datasetDraft';

import styles from './dataset-list.module.scss';

export interface ListedDataset extends SavedDataset {
  rowCount: number;
  levels: {name: string; editPath: string}[];
  deletionBlocker: string | null;
}

export interface DatasetFilters {
  q: string;
  picker: string;
  usage: string;
}

interface DatasetListProps {
  datasets: ListedDataset[];
  filters: DatasetFilters;
}

const LIST_PATH = '/ailab_datasets';

const PICKER_ITEMS = [
  {value: '', text: 'All'},
  {value: 'shown', text: 'Shown'},
  {value: 'hidden', text: 'Hidden'},
];

const USAGE_ITEMS = [
  {value: '', text: 'All'},
  {value: 'used', text: 'Named'},
  {value: 'unused', text: 'Not named'},
];

const FILES_REMOVED = 'This removes its CSV and metadata files.';
const PICKER_WARNING =
  'Student projects that chose it in the dataset picker may be lost.';

const DatasetList: React.FunctionComponent<DatasetListProps> = ({
  datasets,
  filters: appliedFilters,
}) => {
  const [filters, setFilters] = useState(appliedFilters);
  const [datasetToDelete, setDatasetToDelete] = useState<ListedDataset>();

  const isFiltered = Object.values(appliedFilters).some(value => value !== '');
  const setFilter =
    (name: keyof DatasetFilters) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setFilters({...filters, [name]: event.target.value});
  const closeDeleteDialog = () => setDatasetToDelete(undefined);

  return (
    <div className={styles.list}>
      <header className={styles.header}>
        <Typography component="h1" variant="h3">
          Saved AI Lab Datasets
        </Typography>
        <Link
          href={`${LIST_PATH}/new`}
          text="Add a dataset with the Dataset Wizard"
        />
        <Typography variant="body2">
          A dataset can't be deleted while a level names it.
        </Typography>
      </header>

      <form method="get" action={LIST_PATH} className={styles.filters}>
        <MuiTextField
          label="Search by dataset ID, dataset name or level name"
          name="q"
          value={filters.q}
          onChange={setFilter('q')}
          size="s"
          className={styles.search}
        />
        <SimpleDropdown
          labelText="Dataset picker"
          name="picker"
          items={PICKER_ITEMS}
          selectedValue={filters.picker}
          onChange={setFilter('picker')}
          size="s"
        />
        <SimpleDropdown
          labelText="Named by levels"
          name="usage"
          items={USAGE_ITEMS}
          selectedValue={filters.usage}
          onChange={setFilter('usage')}
          size="s"
        />
        <Button type="submit" variant="outlined" color="secondary">
          Search
        </Button>
        {isFiltered && (
          <Link href={LIST_PATH} text="Show all datasets" size="s" />
        )}
      </form>

      {datasets.length === 0 ? (
        <Typography variant="body2">
          {isFiltered
            ? 'No datasets match this search.'
            : 'No datasets have been saved yet.'}
        </Typography>
      ) : (
        <table className={styles.datasets}>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Name</th>
              <th scope="col">Rows</th>
              <th scope="col">Dataset picker</th>
              <th scope="col">Files</th>
              <th scope="col">Named by levels</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {datasets.map(dataset => (
              <tr key={dataset.id}>
                <td>{dataset.id}</td>
                <td>{dataset.name}</td>
                <td>{dataset.rowCount}</td>
                <td>{dataset.isToy ? 'Hidden' : 'Shown'}</td>
                <td>
                  <div className={styles.files}>
                    <Link href={dataset.path} text="CSV" size="s" />
                    <Link
                      href={dataset.metadataPath}
                      text="Metadata"
                      size="s"
                    />
                  </div>
                </td>
                <td>
                  {dataset.levels.length === 0 ? (
                    'None'
                  ) : (
                    <ul className={styles.levels}>
                      {dataset.levels.map(level => (
                        <li key={level.editPath}>
                          <Link
                            href={level.editPath}
                            text={level.name}
                            size="s"
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td>
                  <div className={styles.actions}>
                    <Button
                      variant="outlined"
                      color="secondary"
                      size="small"
                      href={`${LIST_PATH}/${dataset.id}/edit`}
                      aria-label={`Edit ${dataset.name}`}
                    >
                      Edit
                    </Button>
                    <Tooltip title={dataset.deletionBlocker}>
                      <span>
                        <Button
                          variant="outlined"
                          color="error"
                          size="small"
                          disabled={dataset.deletionBlocker !== null}
                          onClick={() => setDatasetToDelete(dataset)}
                          aria-label={`Delete ${dataset.name}`}
                        >
                          Delete
                        </Button>
                      </span>
                    </Tooltip>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {datasetToDelete && (
        <form method="post" action={`${LIST_PATH}/${datasetToDelete.id}`}>
          <input type="hidden" name="_method" value="delete" />
          <RailsAuthenticityToken />
          <Dialog
            destructive
            title={`Delete ${datasetToDelete.name}?`}
            description={
              datasetToDelete.isToy
                ? FILES_REMOVED
                : `${FILES_REMOVED} ${PICKER_WARNING}`
            }
            primaryButtonProps={{type: 'submit', children: 'Delete'}}
            secondaryButtonProps={{
              children: 'Cancel',
              onClick: closeDeleteDialog,
            }}
            onClose={closeDeleteDialog}
          />
        </form>
      )}
    </div>
  );
};

export default DatasetList;
