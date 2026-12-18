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

// The manifest entry of a dataset that a levelbuilder saved. The paths are URLs.
export interface SavedDataset {
  id: string;
  name: string;
  isToy?: boolean;
  path: string;
  metadataPath: string;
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

function columnsFromRows(rows: DataRow[]): ColumnDraft[] {
  const types = inferColumnTypes(rows);
  return Object.keys(rows[0]).map(id => ({
    id,
    type: types[id] as ColumnType,
    description: '',
  }));
}

export function draftFromCsv(fileName: string, rows: DataRow[]): DatasetDraft {
  const id = idFromFileName(fileName);
  const columns = columnsFromRows(rows);
  const firstColumn = columns[0].id;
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
    defaultIdColumn: hasUniqueValues(rows, firstColumn)
      ? firstColumn
      : undefined,
    columns,
  };
  return {...draft, defaultLabelColumn: labelChoices(draft, rows).at(-1)};
}

function withoutInvalidLabel(
  draft: DatasetDraft,
  rows: DataRow[]
): DatasetDraft {
  const label = draft.defaultLabelColumn;
  return label && !labelChoices(draft, rows).includes(label)
    ? {...draft, defaultLabelColumn: undefined}
    : draft;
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
  return withoutInvalidLabel(changed, rows);
}

export function renameDraftColumn(
  draft: DatasetDraft,
  from: string,
  to: string
): DatasetDraft {
  const renamed = (column?: string) =>
    column === from ? to : column === to ? undefined : column;
  return {
    ...draft,
    defaultLabelColumn: renamed(draft.defaultLabelColumn),
    defaultIdColumn: renamed(draft.defaultIdColumn),
    columns: draft.columns
      .filter(column => column.id !== to)
      .map(column => (column.id === from ? {...column, id: to} : column)),
  };
}

// Takes what the form changed in the shown draft, keeping the chosen type and
// roles where the form left them as shown.
export function withFormChanges(
  chosen: DatasetDraft,
  shown: DatasetDraft,
  changed: DatasetDraft
): DatasetDraft {
  const unlessChanged = <T>(value: T, shownValue: T, chosenValue: T) =>
    value === shownValue ? chosenValue : value;
  const shownColumns = new Map(
    shown.columns.map(column => [column.id, column])
  );
  const chosenColumns = new Map(
    chosen.columns.map(column => [column.id, column])
  );
  return {
    ...changed,
    defaultIdColumn: unlessChanged(
      changed.defaultIdColumn,
      shown.defaultIdColumn,
      chosen.defaultIdColumn
    ),
    defaultLabelColumn: unlessChanged(
      changed.defaultLabelColumn,
      shown.defaultLabelColumn,
      chosen.defaultLabelColumn
    ),
    columns: changed.columns.map(column => {
      const chosenColumn = chosenColumns.get(column.id);
      return chosenColumn
        ? {
            ...column,
            type: unlessChanged(
              column.type,
              shownColumns.get(column.id)!.type,
              chosenColumn.type
            ),
          }
        : column;
    }),
  };
}

export function withRows(draft: DatasetDraft, rows: DataRow[]): DatasetDraft {
  const oldColumns = new Map(draft.columns.map(column => [column.id, column]));
  const columns = columnsFromRows(rows).map(column => {
    const old = oldColumns.get(column.id);
    if (!old) {
      return column;
    }
    return column.type === 'categorical' ? {...old, type: column.type} : old;
  });
  const idColumn = draft.defaultIdColumn;
  const isIdColumnUsable =
    !!idColumn && idColumn in rows[0] && hasUniqueValues(rows, idColumn);
  return withoutInvalidLabel(
    {
      ...draft,
      rowCount: rows.length,
      columns,
      defaultIdColumn: isIdColumnUsable ? idColumn : undefined,
    },
    rows
  );
}

export function draftFromSaved(
  dataset: SavedDataset,
  {card, defaultLabelColumn, defaultIdColumn, fields}: Metadata,
  rows: DataRow[]
): DatasetDraft {
  const draft: DatasetDraft = {
    id: dataset.id,
    name: dataset.name,
    isToy: !!dataset.isToy,
    rowCount: rows.length,
    description: card.description ?? '',
    source: card.source ?? '',
    lastUpdated: card.lastUpdated ?? '',
    createdBy: card.context?.createdBy ?? '',
    potentialUses: card.context?.potentialUses ?? '',
    potentialMisuses: card.context?.potentialMisuses ?? '',
    defaultLabelColumn,
    defaultIdColumn,
    columns: (fields ?? []).map(
      ({id = '', type = 'categorical', description = ''}) => ({
        id,
        type,
        description,
      })
    ),
  };
  return withRows(draft, rows);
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
