import {
  addColumn,
  addRow,
  columnNameError,
  csvFromTable,
  deleteColumn,
  deleteRow,
  readCsvTable,
  renameColumn,
  setCell,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/csvTable';

const TABLE = {
  columns: ['ID', 'Steps'],
  rows: [
    ['A1', '4000'],
    ['A2', '9000'],
  ],
};

describe('readCsvTable', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps rows with empty cells and fills missing cells with blanks', async () => {
    const file = new File(
      ['ID,Steps,Note\nA1,4000\n\nA2,,"Rest, mostly",extra'],
      'a.csv'
    );

    expect(await readCsvTable(file)).toEqual({
      columns: ['ID', 'Steps', 'Note'],
      rows: [
        ['A1', '4000', ''],
        ['A2', '', 'Rest, mostly'],
      ],
    });
  });

  it('resolves to undefined for a file that cannot be read', async () => {
    jest
      .spyOn(FileReader.prototype, 'readAsText')
      .mockImplementation(function (this: FileReader) {
        this.dispatchEvent(new ProgressEvent('error'));
      });

    expect(await readCsvTable(new File(['ID'], 'a.csv'))).toBeUndefined();
  });
});

describe('csvFromTable', () => {
  it('writes the columns and rows, quoting cells that need it', () => {
    expect(
      csvFromTable({
        columns: ['ID', 'Note'],
        rows: [['A1', 'Rest, "mostly"']],
      })
    ).toBe('ID,Note\r\nA1,"Rest, ""mostly"""');
  });
});

describe('table edits', () => {
  it('sets one cell', () => {
    expect(setCell(TABLE, 1, 0, 'B2').rows).toEqual([
      ['A1', '4000'],
      ['B2', '9000'],
    ]);
  });

  it('adds a blank row', () => {
    expect(addRow(TABLE).rows).toEqual([...TABLE.rows, ['', '']]);
  });

  it('deletes a row', () => {
    expect(deleteRow(TABLE, 0).rows).toEqual([['A2', '9000']]);
  });

  it('adds a blank column named so that no other column has its name', () => {
    expect(addColumn({...TABLE, columns: ['ID', 'Column 3']})).toEqual({
      columns: ['ID', 'Column 3', 'Column 4'],
      rows: [
        ['A1', '4000', ''],
        ['A2', '9000', ''],
      ],
    });
  });

  it('renames a column, trimming the name', () => {
    expect(renameColumn(TABLE, 1, ' Step Count ').columns).toEqual([
      'ID',
      'Step Count',
    ]);
  });

  it('deletes a column and its cells', () => {
    expect(deleteColumn(TABLE, 0)).toEqual({
      columns: ['Steps'],
      rows: [['4000'], ['9000']],
    });
  });

  it('leaves the table it was given unchanged', () => {
    const before = JSON.parse(JSON.stringify(TABLE));

    setCell(TABLE, 0, 0, 'B1');
    deleteRow(TABLE, 0);
    renameColumn(TABLE, 0, 'Key');
    deleteColumn(TABLE, 0);

    expect(TABLE).toEqual(before);
  });
});

describe('columnNameError', () => {
  it('rejects a blank name', () => {
    expect(columnNameError(TABLE, 1, ' ')).toBe(
      'A column name cannot be blank.'
    );
  });

  it('rejects the name of another column, ignoring surrounding spaces', () => {
    expect(columnNameError(TABLE, 1, 'ID ')).toBe(
      'Another column is named "ID".'
    );
  });

  it('accepts a new name or the column keeping its own', () => {
    expect(columnNameError(TABLE, 1, 'Step Count')).toBeUndefined();
    expect(columnNameError(TABLE, 1, 'Steps')).toBeUndefined();
  });
});
