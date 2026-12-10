import datasetsManifest from './datasets-manifest.json';
import I18n from './i18n';

export interface Dataset {
  id: string;
  name: string;
  path: string;
  metadataPath: string;
  isToy?: boolean;
  imagePath?: string;
  rowCount: number;
  [key: string]: unknown;
}

// Cached copy of the localized datasets manifest.
let allDatasets: Dataset[] | undefined;

export function getAvailableDatasets(
  specificDatasets?: string[],
  storedDatasets: Dataset[] = []
): Dataset[] {
  const datasets = getDatasets(storedDatasets);
  // Filter datasets by a specified array (in Levelbuilder) or filter out toy datasets.
  const availableDatasets =
    specificDatasets && specificDatasets.length > 1
      ? datasets.filter(dataset => specificDatasets.includes(dataset.id))
      : datasets.filter(dataset => !dataset.isToy);

  // Sort dataset names by alphabetical order.
  return availableDatasets.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Returns the bundled datasets and the datasets that levelbuilders saved. A
 * saved dataset replaces the bundled dataset with its ID, keeping its image.
 */
export function getDatasets(storedDatasets: Dataset[] = []): Dataset[] {
  // Cache the localization since this shouldn't change.
  if (!allDatasets) {
    allDatasets = localizeDatasets(datasetsManifest.datasets);
  }
  const bundledImages = new Map(
    allDatasets.map(dataset => [dataset.id, dataset.imagePath])
  );
  const storedIds = new Set(storedDatasets.map(dataset => dataset.id));
  return [
    ...allDatasets.filter(dataset => !storedIds.has(dataset.id)),
    ...storedDatasets.map(dataset => {
      const imagePath = bundledImages.get(dataset.id);
      return imagePath ? {imagePath, ...dataset} : dataset;
    }),
  ];
}

/**
 * Returns the raw manifest entries without touching I18n. Safe to call
 * before the ailab package has been mounted (e.g. from levelbuilder
 * tooling that inspects the dataset catalogue but never renders the lab).
 */
export function getRawDatasets(): Dataset[] {
  return datasetsManifest.datasets;
}

/**
 * Modifies the given datasets to have localized values.
 * @param datasets {Object[]} Array of information about datasets. Modifies the given objects.
 * @returns {Object[]} The given datasets.
 */
export function localizeDatasets(datasets: Dataset[]): Dataset[] {
  return datasets.map(dataset => {
    dataset.name = getDatasetName(dataset);
    return dataset;
  });
}

/**
 * Returns the localized 'name' for the given dataset.
 * @param dataset
 * @returns {string}
 */
function getDatasetName(dataset: Dataset): string {
  const fallback = dataset.name;
  return (
    I18n.t('name', {scope: ['datasets', dataset.id], default: fallback}) ??
    fallback
  );
}
