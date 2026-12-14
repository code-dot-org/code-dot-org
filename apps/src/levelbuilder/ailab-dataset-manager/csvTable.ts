import Papa from 'papaparse';

// A CSV's rows cut or padded to the header's width, including the rows AI Lab
// drops for empty cells.
export interface CsvTable {
  columns: string[];
  rows: string[][];
}

export const readCsvTable = (file: File): Promise<CsvTable | undefined> =>
  new Promise(resolve =>
    Papa.parse<string[]>(file as unknown as string, {
      skipEmptyLines: true,
      complete: ({data: [columns = [], ...rows]}) =>
        resolve({
          columns,
          rows: rows.map(row => columns.map((_, index) => row[index] ?? '')),
        }),
      error: () => resolve(undefined),
    })
  );

export const csvFromTable = ({columns, rows}: CsvTable): string =>
  Papa.unparse({fields: columns, data: rows});

const replaceAt = <T>(items: T[], index: number, item: T): T[] =>
  items.map((current, currentIndex) =>
    currentIndex === index ? item : current
  );

const removeAt = <T>(items: T[], index: number): T[] =>
  items.filter((_, currentIndex) => currentIndex !== index);

export const setCell = (
  table: CsvTable,
  rowIndex: number,
  columnIndex: number,
  value: string
): CsvTable => ({
  ...table,
  rows: table.rows.map((row, index) =>
    index === rowIndex ? replaceAt(row, columnIndex, value) : row
  ),
});

export const addRow = (table: CsvTable): CsvTable => ({
  ...table,
  rows: [...table.rows, table.columns.map(() => '')],
});

export const deleteRow = (table: CsvTable, rowIndex: number): CsvTable => ({
  ...table,
  rows: removeAt(table.rows, rowIndex),
});

export const addColumn = (table: CsvTable): CsvTable => {
  let number = table.columns.length + 1;
  while (table.columns.includes(`Column ${number}`)) {
    number++;
  }
  return {
    columns: [...table.columns, `Column ${number}`],
    rows: table.rows.map(row => [...row, '']),
  };
};

export const renameColumn = (
  table: CsvTable,
  columnIndex: number,
  name: string
): CsvTable => ({
  ...table,
  columns: replaceAt(table.columns, columnIndex, name.trim()),
});

export const deleteColumn = (
  table: CsvTable,
  columnIndex: number
): CsvTable => ({
  columns: removeAt(table.columns, columnIndex),
  rows: table.rows.map(row => removeAt(row, columnIndex)),
});

export function columnNameError(
  table: CsvTable,
  columnIndex: number,
  name: string
): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'A column name cannot be blank.';
  }
  const isTaken = table.columns.some(
    (column, index) => index !== columnIndex && column === trimmed
  );
  return isTaken ? `Another column is named "${trimmed}".` : undefined;
}
