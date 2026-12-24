import {Dialog} from '@code-dot-org/component-library/dialog';
import {MuiSimpleDropdown as SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import Link from '@code-dot-org/component-library/link';
import {MuiTextField} from '@code-dot-org/component-library/textField';
import {Button, Tooltip, Typography} from '@mui/material';
import React, {useId, useRef, useState} from 'react';

import RailsAuthenticityToken from '@cdo/apps/lib/util/RailsAuthenticityToken';
import useElementSize from '@cdo/apps/util/hooks/useElementSize';

import type {SavedDataset} from './datasetDraft';
import LevelLinks, {type NamingLevel} from './LevelLinks';

import styles from './dataset-list.module.scss';

// A saved copy is a saved dataset that replaces the bundled dataset with its ID.
type DatasetSource = 'bundled' | 'saved' | 'saved_copy';

export interface ListedDataset extends SavedDataset {
  source: DatasetSource;
  rowCount: number;
  levels: NamingLevel[];
  deletionBlocker: string | null;
}

interface DatasetListProps {
  datasets: ListedDataset[];
}

const LIST_PATH = '/ailab_datasets';

const NO_FILTERS = {q: '', source: '', picker: '', usage: ''};
type DatasetFilters = typeof NO_FILTERS;

const SOURCE_LABELS: Record<DatasetSource, string> = {
  bundled: 'Bundled',
  saved: 'Saved',
  saved_copy: 'Saved, replaces bundled',
};

const SOURCE_ITEMS = [
  {value: '', text: 'All'},
  {value: 'bundled', text: 'Bundled'},
  {value: 'saved', text: 'Saved'},
];

const PICKER_ITEMS = [
  {value: '', text: 'All'},
  {value: 'shown', text: 'Shown'},
  {value: 'hidden', text: 'Hidden'},
];

const USAGE_ITEMS = [
  {value: '', text: 'All'},
  {value: 'used', text: 'Named'},
  {value: 'lab2', text: 'Named by lab2 levels'},
  {value: 'legacy', text: 'Named by legacy levels'},
  {value: 'unused', text: 'Not named'},
];

const FILES_REMOVED = 'This removes its CSV and metadata files.';
const PICKER_WARNING =
  'Student projects that chose it in the dataset picker may be lost.';
const LEVELS_GO_BACK = 'Levels go back to the bundled dataset.';
const COPY_PICKER_WARNING =
  'Student projects that chose it in the dataset picker lose any columns only this copy has, and their training.';

function matchesFilters(
  dataset: ListedDataset,
  {q, source, picker, usage}: DatasetFilters
) {
  const query = q.trim().toLowerCase();
  const searched = [
    dataset.id,
    dataset.name,
    ...dataset.levels.map(level => level.name),
  ];
  const isBundled = dataset.source === 'bundled';
  const isNamed = dataset.levels.length > 0;
  return (
    searched.some(text => text.toLowerCase().includes(query)) &&
    (source !== 'bundled' || isBundled) &&
    (source !== 'saved' || !isBundled) &&
    (picker !== 'shown' || !dataset.isToy) &&
    (picker !== 'hidden' || dataset.isToy) &&
    (usage !== 'used' || isNamed) &&
    (usage !== 'lab2' || dataset.levels.some(level => !level.isLegacy)) &&
    (usage !== 'legacy' || dataset.levels.some(level => level.isLegacy)) &&
    (usage !== 'unused' || !isNamed)
  );
}

function deleteDialogText(dataset: ListedDataset) {
  if (dataset.source === 'saved_copy') {
    return {
      title: `Delete the saved copy of ${dataset.name}?`,
      description: dataset.isToy
        ? LEVELS_GO_BACK
        : `${LEVELS_GO_BACK} ${COPY_PICKER_WARNING}`,
    };
  }
  return {
    title: `Delete ${dataset.name}?`,
    description: dataset.isToy
      ? FILES_REMOVED
      : `${FILES_REMOVED} ${PICKER_WARNING}`,
  };
}

const DatasetList: React.FunctionComponent<DatasetListProps> = ({datasets}) => {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [datasetToDelete, setDatasetToDelete] = useState<ListedDataset>();
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteFormId = useId();
  const filtersRef = useRef<HTMLDivElement>(null);
  const [, filtersHeight] = useElementSize(filtersRef);

  const matchingDatasets = datasets.filter(dataset =>
    matchesFilters(dataset, filters)
  );
  const isFiltered = Object.values(filters).some(value => value.trim() !== '');
  const setFilter =
    (name: keyof DatasetFilters) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setFilters({...filters, [name]: event.target.value});
  const closeDeleteDialog = () => setDatasetToDelete(undefined);

  return (
    <div
      className={styles.list}
      // The table header sticks below the filters, whose height changes as they wrap.
      style={{'--filters-height': `${filtersHeight}px`} as React.CSSProperties}
    >
      <header className={styles.header}>
        <Typography component="h1" variant="h3">
          AI Lab Datasets
        </Typography>
        <Link
          href={`${LIST_PATH}/new`}
          text="Add a dataset with the Dataset Wizard"
        />
        <Typography variant="body2">
          Bundled datasets come with AI Lab and can't be deleted. Editing one
          saves a copy, which lab2 levels use in its place.
        </Typography>
        <Typography variant="body2">
          A saved dataset can't be deleted while a level names it.
        </Typography>
      </header>

      <div ref={filtersRef} className={styles.filters}>
        <MuiTextField
          label="Search by dataset ID, dataset name or level name"
          name="q"
          value={filters.q}
          onChange={setFilter('q')}
          size="s"
          className={styles.search}
        />
        <SimpleDropdown
          labelText="Source"
          name="source"
          items={SOURCE_ITEMS}
          selectedValue={filters.source}
          onChange={setFilter('source')}
          size="s"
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
        {isFiltered && (
          <Button
            variant="text"
            color="secondary"
            onClick={() => setFilters(NO_FILTERS)}
          >
            Show all datasets
          </Button>
        )}
      </div>

      {matchingDatasets.length === 0 ? (
        <Typography variant="body2">No datasets match this search.</Typography>
      ) : (
        <table className={styles.datasets}>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Name</th>
              <th scope="col">Source</th>
              <th scope="col">Rows</th>
              <th scope="col">Dataset picker</th>
              <th scope="col">Files</th>
              <th scope="col">Named by levels</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {matchingDatasets.map(dataset => (
              <tr key={dataset.id}>
                <td>{dataset.id}</td>
                <td>{dataset.name}</td>
                <td>{SOURCE_LABELS[dataset.source]}</td>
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
                  <LevelLinks levels={dataset.levels} />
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
                    {dataset.source !== 'bundled' && (
                      <Tooltip title={dataset.deletionBlocker}>
                        <span>
                          <Button
                            variant="outlined"
                            color="error"
                            size="small"
                            disabled={dataset.deletionBlocker !== null}
                            onClick={() => setDatasetToDelete(dataset)}
                            aria-label={
                              dataset.source === 'saved_copy'
                                ? `Delete saved copy of ${dataset.name}`
                                : `Delete ${dataset.name}`
                            }
                          >
                            {dataset.source === 'saved_copy'
                              ? 'Delete saved copy'
                              : 'Delete'}
                          </Button>
                        </span>
                      </Tooltip>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {datasetToDelete && (
        <form
          id={deleteFormId}
          method="post"
          action={`${LIST_PATH}/${datasetToDelete.id}`}
          onSubmit={() => setIsDeleting(true)}
        >
          <input type="hidden" name="_method" value="delete" />
          <RailsAuthenticityToken />
          <Dialog
            destructive
            {...deleteDialogText(datasetToDelete)}
            primaryButtonProps={{
              type: 'submit',
              // The dialog renders on document.body, outside the form; this ties the button back to it.
              form: deleteFormId,
              children: 'Delete',
              disabled: isDeleting,
            }}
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
