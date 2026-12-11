import {Typography} from '@mui/material';
import React from 'react';

import {buildMetadata, type DatasetDraft} from './datasetDraft';

import styles from './metadata-preview.module.scss';

interface MetadataPreviewProps {
  draft: DatasetDraft;
}

const MetadataPreview: React.FunctionComponent<MetadataPreviewProps> = ({
  draft,
}) => (
  <div className={styles.preview}>
    <Typography component="h3" variant="h6">
      Metadata file
    </Typography>
    <pre className={styles.json}>
      {JSON.stringify(buildMetadata(draft), null, 2)}
    </pre>
  </div>
);

export default MetadataPreview;
