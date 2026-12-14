import Alert from '@code-dot-org/component-library/alert';
import {Button} from '@mui/material';
import React, {useState} from 'react';

import {saveDataset} from './datasetApi';
import {type DatasetDraft, isReadyToSave} from './datasetDraft';

import styles from './save-dataset.module.scss';

interface SaveDatasetProps {
  csv: File;
  draft: DatasetDraft;
  onSaved: (draft: DatasetDraft) => void;
}

interface SaveResult {
  draft: DatasetDraft;
  problems: string[];
}

const SaveDataset: React.FunctionComponent<SaveDatasetProps> = ({
  csv,
  draft,
  onSaved,
}) => {
  const [isSaving, setIsSaving] = useState(false);
  const [result, setResult] = useState<SaveResult>();
  const problems = result?.draft === draft ? result.problems : undefined;

  const save = async () => {
    setIsSaving(true);
    const saveProblems = await saveDataset(csv, draft);
    setResult({draft, problems: saveProblems});
    setIsSaving(false);
    if (saveProblems.length === 0) {
      onSaved(draft);
    }
  };

  return (
    <div className={styles.save}>
      <Button
        variant="contained"
        onClick={save}
        disabled={isSaving || !isReadyToSave(draft)}
      >
        Save dataset
      </Button>
      {problems?.length === 0 && (
        <Alert
          type="success"
          size="s"
          isImmediateImportance={false}
          text="The dataset is saved. You can select it in an AI Lab level."
        />
      )}
      {problems && problems.length > 0 && (
        <Alert
          type="danger"
          size="s"
          text={`The dataset is not saved. ${problems.join('; ')}`}
        />
      )}
    </div>
  );
};

export default SaveDataset;
