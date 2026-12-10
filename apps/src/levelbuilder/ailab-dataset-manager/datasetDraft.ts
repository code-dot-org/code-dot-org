import {
  type DataRow,
  getUniqueOptions,
  inferColumnTypes,
  type Metadata,
  selectableColumns,
} from '@cdo/apps/ailab/engine';

export type ColumnType = 'categorical' | 'numerical';

export interface ColumnDraft {
  id: string;
  type: ColumnType;
  description: string;
}

export interface DatasetDraft {
  id: string;
  name: string;
  isToy: boolean;
  rowCount: number;
  description: string;
  source: string;
  lastUpdated: string;
  createdBy: string;
  potentialUses: string;
  potentialMisuses: string;
  defaultLabelColumn?: string;
  defaultIdColumn?: string;
  columns: ColumnDraft[];
}

const VALID_ID = /^[A-Za-z0-9_-]+$/;
const MANIFEST_NAME = 'manifest';

export function idError(id: string): string | undefined {
  if (id === '') {
    return 'Enter an ID.';
  }
  if (!VALID_ID.test(id)) {
    return 'Use only letters, numbers, hyphens and underscores.';
  }
  if (id.toLowerCase() === MANIFEST_NAME) {
    return 'The list of datasets uses this name. Choose another ID.';
  }
}

export const isValidId = (id: string): boolean => idError(id) === undefined;

export const isReadyToSave = (draft: DatasetDraft): boolean =>
  isValidId(draft.id) && draft.name.trim() !== '';

const idFromFileName = (fileName: string): string =>
  fileName
    .replace(/\.csv$/i, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');

const nameFromId = (id: string): string =>
  id
    .split(/[_-]+/)
    .filter(word => word !== '')
    .map(word => word[0].toUpperCase() + word.slice(1))
    .join(' ');

export const hasUniqueValues = (rows: DataRow[], column: string): boolean =>
  getUniqueOptions(rows, column).length === rows.length;

const blankAsUndefined = (text: string): string | undefined =>
  text.trim() === '' ? undefined : text.trim();

export function labelChoices(
  draft: Pick<DatasetDraft, 'columns' | 'defaultIdColumn'>,
  rows: DataRow[]
): string[] {
  const types = Object.fromEntries(
    draft.columns.map(column => [column.id, column.type])
  );
  return selectableColumns(rows, types).filter(
    column => column !== draft.defaultIdColumn
  );
}

export function draftFromCsv(fileName: string, rows: DataRow[]): DatasetDraft {
  const id = idFromFileName(fileName);
  const columnIds = Object.keys(rows[0]);
  const types = inferColumnTypes(rows);
  const draft: DatasetDraft = {
    id,
    name: nameFromId(id),
    isToy: true,
    rowCount: rows.length,
    description: '',
    source: '',
    lastUpdated: String(new Date().getFullYear()),
    createdBy: '',
    potentialUses: '',
    potentialMisuses: '',
    defaultIdColumn: hasUniqueValues(rows, columnIds[0])
      ? columnIds[0]
      : undefined,
    columns: columnIds.map(column => ({
      id: column,
      type: types[column] as ColumnType,
      description: '',
    })),
  };
  return {...draft, defaultLabelColumn: labelChoices(draft, rows).at(-1)};
}

export function setColumnType(
  draft: DatasetDraft,
  rows: DataRow[],
  columnId: string,
  type: ColumnType
): DatasetDraft {
  const changed = {
    ...draft,
    columns: draft.columns.map(column =>
      column.id === columnId ? {...column, type} : column
    ),
  };
  const label = changed.defaultLabelColumn;
  return label && !labelChoices(changed, rows).includes(label)
    ? {...changed, defaultLabelColumn: undefined}
    : changed;
}

export function buildMetadata(draft: DatasetDraft): Metadata {
  return {
    name: draft.id,
    card: {
      description: blankAsUndefined(draft.description),
      source: blankAsUndefined(draft.source),
      lastUpdated: blankAsUndefined(draft.lastUpdated),
      context: {
        createdBy: blankAsUndefined(draft.createdBy),
        potentialUses: blankAsUndefined(draft.potentialUses),
        potentialMisuses: blankAsUndefined(draft.potentialMisuses),
      },
    },
    defaultLabelColumn: draft.defaultLabelColumn,
    defaultIdColumn: draft.defaultIdColumn,
    fields: draft.columns.map(column => ({
      type: column.type,
      id: column.id,
      description: blankAsUndefined(column.description),
    })),
  };
}
