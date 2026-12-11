import Alert from '@code-dot-org/component-library/alert';
import {Button, Typography} from '@mui/material';
import React, {useRef, useState} from 'react';

import {
  type DataRow,
  type DatasetError,
  MIN_CSV_COLUMNS,
  MIN_CSV_ROWS,
  parseCsvFile,
} from '@cdo/apps/ailab/engine';

import ColumnFields from './ColumnFields';
import DatasetDetailsFields, {
  type ExistingDataset,
} from './DatasetDetailsFields';
import {type DatasetDraft, draftFromCsv} from './datasetDraft';
import MetadataPreview from './MetadataPreview';
import SaveDataset from './SaveDataset';

import styles from './dataset-wizard.module.scss';

interface DatasetWizardProps {
  existingDatasets: ExistingDataset[];
  maxCsvBytes: number;
}

interface Upload {
  file: File;
  rows: DataRow[];
  removedRowsCount: number;
  draft: DatasetDraft;
}

const PARSE_ERRORS: Record<DatasetError, string> = {
  tooFewRows: `The CSV needs at least ${MIN_CSV_ROWS} rows with no empty cells.`,
  tooFewColumns: `The CSV needs at least ${MIN_CSV_COLUMNS} columns.`,
  loadFailed: 'The wizard could not read this file.',
};

const BYTES_PER_MB = 2 ** 20;

const rowsText = (count: number) => (count === 1 ? '1 row' : `${count} rows`);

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

const DatasetWizard: React.FunctionComponent<DatasetWizardProps> = ({
  existingDatasets,
  maxCsvBytes,
}) => {
  const [datasets, setDatasets] = useState(existingDatasets);
  const [upload, setUpload] = useState<Upload>();
  const [uploadError, setUploadError] = useState<string>();
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    const csv = await parseCsvFile(file);
    if (!csv.ok) {
      setUploadError(PARSE_ERRORS[csv.reason]);
      return;
    }
    setUploadError(undefined);
    setUpload({
      file,
      rows: csv.rows,
      removedRowsCount: csv.removedRowsCount,
      draft: draftFromCsv(file.name, csv.rows),
    });
  };

  const setDraft = (draft: DatasetDraft) => setUpload({...upload!, draft});

  const addSavedDataset = ({id, name}: DatasetDraft) =>
    setDatasets(known => [
      ...known.filter(dataset => dataset.id !== id),
      {id, name: name.trim()},
    ]);

  return (
    <div className={styles.wizard}>
      <header className={styles.header}>
        <Typography component="h1" variant="h3">
          AI Lab dataset wizard
        </Typography>
        <Typography variant="body2">
          Upload a CSV. The wizard fills in what it can work out from the file.
          Check and change the values, then save the dataset.
        </Typography>
      </header>

      <WizardSection title="1. Upload a CSV">
        <div className={styles.upload}>
          <Button
            variant="outlined"
            color="secondary"
            onClick={() => fileInputRef.current!.click()}
          >
            {upload ? 'Upload a different CSV' : 'Upload a CSV'}
          </Button>
          {upload && (
            <Typography variant="body3">
              {upload.file.name}. A new upload replaces all values in the form.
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
        {upload && upload.removedRowsCount > 0 && (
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
      </WizardSection>

      {upload && (
        <>
          <WizardSection title="2. Dataset details">
            <DatasetDetailsFields
              draft={upload.draft}
              rows={upload.rows}
              existingDatasets={datasets}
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
              onSaved={addSavedDataset}
            />
          </WizardSection>
        </>
      )}
    </div>
  );
};

export default DatasetWizard;
