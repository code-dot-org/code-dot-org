import type {Metadata} from '@cdo/apps/ailab/engine';
import HttpClient, {isNetworkError} from '@cdo/apps/util/HttpClient';

import {
  buildMetadata,
  type DatasetDraft,
  type SavedDataset,
} from './datasetDraft';

export async function fetchSavedDataset(
  dataset: SavedDataset
): Promise<{file: File; metadata: Metadata}> {
  const [csvResponse, {value: metadata}] = await Promise.all([
    HttpClient.get(dataset.path),
    HttpClient.fetchJson<Metadata>(dataset.metadataPath),
  ]);
  const file = new File([await csvResponse.blob()], `${dataset.id}.csv`, {
    type: 'text/csv',
  });
  return {file, metadata};
}

// Resolves to the problems that stopped the save; an empty list means it saved.
export async function saveDataset(
  csv: File,
  draft: DatasetDraft
): Promise<string[]> {
  const body = new FormData();
  body.append('id', draft.id);
  body.append('name', draft.name);
  body.append('is_toy', String(draft.isToy));
  body.append('row_count', String(draft.rowCount));
  body.append('metadata', JSON.stringify(buildMetadata(draft)));
  body.append('csv', csv);

  try {
    await HttpClient.post('/ailab_datasets', body, true, {
      Accept: 'application/json',
    });
    return [];
  } catch (error) {
    if (isNetworkError(error) && error.response.status === 422) {
      const {errors} = await error.response.json().catch(() => ({}));
      if (errors) {
        return errors;
      }
    }
    return [(error as Error).message];
  }
}
