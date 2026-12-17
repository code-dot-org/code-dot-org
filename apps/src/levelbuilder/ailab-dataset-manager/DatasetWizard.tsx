import Alert from '@code-dot-org/component-library/alert';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {Button, Typography} from '@mui/material';
import React, {useCallback, useEffect, useId, useRef, useState} from 'react';

import {
  type CsvResult,
  type DataRow,
  type DatasetError,
  MIN_CSV_COLUMNS,
  MIN_CSV_ROWS,
  parseCsvFile,
  parseCsvText,
} from '@cdo/apps/ailab/engine';

import ColumnFields from './ColumnFields';
import CsvEditor, {type RenamedColumn} from './CsvEditor';
import {csvFromTable, type CsvTable, readCsvTable} from './csvTable';
import {fetchSavedDataset} from './datasetApi';
import DatasetDetailsFields, {
  type ExistingDataset,
} from './DatasetDetailsFields';
import {
  type DatasetDraft,
  draftFromCsv,
  draftFromSaved,
  renameDraftColumn,
  type SavedDataset,
  withFormChanges,
  withRows,
} from './datasetDraft';
import MetadataPreview from './MetadataPreview';
import SaveDataset from './SaveDataset';

import styles from './dataset-wizard.module.scss';

interface DatasetWizardProps {
  existingDatasets: ExistingDataset[];
  maxCsvBytes: number;
  savedDataset?: SavedDataset;
  isBundled?: boolean;
  legacyLevelNames?: string[];
}

interface Upload {
  file: File;
  table: CsvTable;
  rows: DataRow[];
  removedRowsCount: number;
  draft: DatasetDraft;
  // The settings the levelbuilder chose. CSV edits adjust a copy to the rows,
  // so undoing an edit brings back the column settings it cleared.
  chosenDraft: DatasetDraft;
  editError?: DatasetError;
}

type CsvReadError = DatasetError | 'duplicateColumns';

const PARSE_ERRORS: Record<CsvReadError, string> = {
  tooFewRows: `The CSV needs at least ${MIN_CSV_ROWS} rows with no empty cells.`,
  tooFewColumns: `The CSV needs at least ${MIN_CSV_COLUMNS} columns.`,
  duplicateColumns: 'Each column in the CSV needs a different name.',
  loadFailed: 'The wizard could not read this file.',
};

const BYTES_PER_MB = 2 ** 20;

const rowsText = (count: number) => (count === 1 ? '1 row' : `${count} rows`);

type CsvRead =
  | (Extract<CsvResult, {ok: true}> & {table: CsvTable})
  | {ok: false; reason: CsvReadError};

async function readCsv(file: File): Promise<CsvRead> {
  const [table, csv] = await Promise.all([
    readCsvTable(file),
    parseCsvFile(file),
  ]);
  if (!table) {
    return {ok: false, reason: 'loadFailed'};
  }
  if (new Set(table.columns).size < table.columns.length) {
    return {ok: false, reason: 'duplicateColumns'};
  }
  return csv.ok ? {...csv, table} : csv;
}

async function readSavedDataset(dataset: SavedDataset): Promise<Upload> {
  const {file, metadata} = await fetchSavedDataset(dataset);
  const csv = await readCsv(file);
  if (!csv.ok) {
    throw new Error(csv.reason);
  }
  const draft = draftFromSaved(dataset, metadata, csv.rows);
  return {
    file,
    table: csv.table,
    rows: csv.rows,
    removedRowsCount: csv.removedRowsCount,
    draft,
    chosenDraft: draft,
  };
}

const renameKey = (row: DataRow, from: string, to: string): DataRow =>
  Object.fromEntries(
    Object.entries(row)
      .filter(([key]) => key !== to)
      .map(([key, value]) => [key === from ? to : key, value])
  );

// An invalid edit keeps the old rows, so they take the new name too.
const withRenamedColumn = (upload: Upload, {from, to}: RenamedColumn) => ({
  ...upload,
  rows: upload.rows.map(row => renameKey(row, from, to)),
  draft: renameDraftColumn(upload.draft, from, to),
  chosenDraft: renameDraftColumn(upload.chosenDraft, from, to),
});

function editedUpload(upload: Upload, table: CsvTable): Upload {
  const text = csvFromTable(table);
  const file = new File([text], upload.file.name, {type: 'text/csv'});
  const csv = parseCsvText(text);
  if (!csv.ok) {
    return {...upload, file, table, editError: csv.reason};
  }
  return {
    file,
    table,
    rows: csv.rows,
    removedRowsCount: csv.removedRowsCount,
    draft: withRows(upload.chosenDraft, csv.rows),
    chosenDraft: upload.chosenDraft,
  };
}

const WizardSection: React.FunctionComponent<{
  title: string;
  children: React.ReactNode;
}> = ({title, children}) => (
  <section className={styles.section}>
    <Typography component="h2" variant="h5">
      {title}
    </Typography>
    {children}
  </section>
);

const BackToListLink: React.FunctionComponent = () => (
  <Button
    variant="text"
    color="secondary"
    size="small"
    href="/ailab_datasets"
    startIcon={<FontAwesomeV6Icon iconName="arrow-left" />}
    className={styles.backLink}
  >
    Back to AI Lab Datasets
  </Button>
);

const SteadyWidthLabel: React.FunctionComponent<{
  label: string;
  alternateLabel: string;
  isAlternate: boolean;
}> = ({label, alternateLabel, isAlternate}) => (
  <span className={styles.steadyWidthLabel}>
    <span
      className={isAlternate ? styles.hiddenLabel : undefined}
      aria-hidden={isAlternate}
    >
      {label}
    </span>
    <span
      className={isAlternate ? undefined : styles.hiddenLabel}
      aria-hidden={!isAlternate}
    >
      {alternateLabel}
    </span>
  </span>
);

const DatasetWizard: React.FunctionComponent<DatasetWizardProps> = ({
  existingDatasets,
  maxCsvBytes,
  savedDataset,
  isBundled = false,
  legacyLevelNames = [],
}) => {
  const [datasets, setDatasets] = useState(existingDatasets);
  const [upload, setUpload] = useState<Upload>();
  const [uploadError, setUploadError] = useState<string>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [savingMakesCopy, setSavingMakesCopy] = useState(isBundled);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorId = useId();

  useEffect(() => {
    if (savedDataset) {
      readSavedDataset(savedDataset).then(setUpload, () => setLoadFailed(true));
    }
  }, [savedDataset]);

  const readFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files![0];
    // Lets the same file be chosen again after it changes on disk.
    event.target.value = '';
    if (file.size > maxCsvBytes) {
      setUploadError(
        `The CSV must be ${maxCsvBytes / BYTES_PER_MB} MB or less.`
      );
      return;
    }
    const csv = await readCsv(file);
    if (!csv.ok) {
      setUploadError(PARSE_ERRORS[csv.reason]);
      return;
    }
    setUploadError(undefined);
    setUpload(current => {
      const draft = savedDataset
        ? withRows(current!.draft, csv.rows)
        : draftFromCsv(file.name, csv.rows);
      return {
        file,
        table: csv.table,
        rows: csv.rows,
        removedRowsCount: csv.removedRowsCount,
        draft,
        chosenDraft: draft,
      };
    });
  };

  const setDraft = (draft: DatasetDraft) =>
    setUpload({
      ...upload!,
      draft,
      chosenDraft: withFormChanges(upload!.chosenDraft, upload!.draft, draft),
    });

  const editTable = useCallback(
    (table: CsvTable, renamedColumn?: RenamedColumn) =>
      setUpload(current =>
        editedUpload(
          renamedColumn ? withRenamedColumn(current!, renamedColumn) : current!,
          table
        )
      ),
    []
  );

  const addSavedDataset = ({id, name}: DatasetDraft) => {
    setDatasets(known => [
      ...known.filter(dataset => dataset.id !== id),
      {id, name: name.trim()},
    ]);
    setSavingMakesCopy(false);
  };
  const otherDatasets = datasets.filter(({id}) => id !== savedDataset?.id);
  const isOpeningSavedDataset = !!savedDataset && !upload;
  const saveEffect = savingMakesCopy
    ? 'Saving makes a saved copy of this bundled dataset, which lab2 levels use in its place.'
    : 'Saving replaces the files of this dataset.';

  return (
    <div className={styles.wizard}>
      <header className={styles.header}>
        <BackToListLink />
        <Typography component="h1" variant="h3">
          {savedDataset ? `Edit ${savedDataset.name}` : 'AI Lab dataset wizard'}
        </Typography>
        <Typography variant="body2">
          {savedDataset
            ? `Change the values or upload a corrected CSV, then save. ${saveEffect}`
            : 'Upload a CSV. The wizard fills in what it can work out from the file. Check and change the values, then save the dataset.'}
        </Typography>
        {legacyLevelNames.length > 0 && (
          <Alert
            type="warning"
            size="s"
            isImmediateImportance={false}
            text={`Legacy levels keep the bundled version of this dataset: ${legacyLevelNames.join(
              ', '
            )}.`}
            className={styles.alert}
          />
        )}
      </header>

      <WizardSection title="1. Upload a CSV">
        {isOpeningSavedDataset &&
          (loadFailed ? (
            <Alert
              type="danger"
              size="s"
              text="The wizard could not load this dataset. Reload the page to try again."
              className={styles.alert}
            />
          ) : (
            <Typography variant="body3">Loading the dataset...</Typography>
          ))}
        {!isOpeningSavedDataset && (
          <div className={styles.upload}>
            <Button
              variant="outlined"
              color="secondary"
              onClick={() => fileInputRef.current!.click()}
            >
              <SteadyWidthLabel
                label="Upload a CSV"
                alternateLabel="Upload a different CSV"
                isAlternate={!!upload}
              />
            </Button>
            {upload && (
              <Button
                variant="outlined"
                color="secondary"
                aria-expanded={isEditorOpen}
                aria-controls={editorId}
                onClick={() => setIsEditorOpen(!isEditorOpen)}
              >
                <SteadyWidthLabel
                  label="Edit CSV"
                  alternateLabel="Close CSV editor"
                  isAlternate={isEditorOpen}
                />
              </Button>
            )}
            {upload && (
              <Typography variant="body3" className={styles.fileNote}>
                {upload.file.name}.{' '}
                {savedDataset
                  ? 'A new upload keeps the details, and the settings of the columns it still has.'
                  : 'A new upload replaces all values in the form.'}
              </Typography>
            )}
            <input
              ref={fileInputRef}
              className={styles.fileInput}
              type="file"
              accept=".csv,text/csv"
              onChange={readFile}
            />
          </div>
        )}
        {uploadError && (
          <Alert
            type="danger"
            size="s"
            text={
              upload
                ? `${uploadError} The form still shows ${upload.file.name}.`
                : uploadError
            }
            className={styles.alert}
          />
        )}
        {upload?.editError && (
          <Alert
            type="danger"
            size="s"
            text={`${
              PARSE_ERRORS[upload.editError]
            } Fix the CSV to save the dataset.`}
            className={styles.alert}
          />
        )}
        {upload && !upload.editError && upload.removedRowsCount > 0 && (
          <Alert
            type="warning"
            size="s"
            isImmediateImportance={false}
            text={`AI Lab drops ${rowsText(
              upload.removedRowsCount
            )} with empty cells. The row count leaves them out.`}
            className={styles.alert}
          />
        )}
        {upload && isEditorOpen && (
          <CsvEditor id={editorId} table={upload.table} onChange={editTable} />
        )}
      </WizardSection>

      {upload && (
        <>
          <WizardSection title="2. Dataset details">
            <DatasetDetailsFields
              draft={upload.draft}
              rows={upload.rows}
              existingDatasets={otherDatasets}
              isIdLocked={!!savedDataset}
              onChange={setDraft}
            />
          </WizardSection>
          <WizardSection title="3. Columns">
            <ColumnFields
              draft={upload.draft}
              rows={upload.rows}
              onChange={setDraft}
            />
          </WizardSection>
          <WizardSection title="4. Review and save">
            <MetadataPreview draft={upload.draft} />
            <SaveDataset
              csv={upload.file}
              draft={upload.draft}
              isCsvValid={!upload.editError}
              onSaved={addSavedDataset}
            />
          </WizardSection>
        </>
      )}
      <BackToListLink />
    </div>
  );
};

export default DatasetWizard;
