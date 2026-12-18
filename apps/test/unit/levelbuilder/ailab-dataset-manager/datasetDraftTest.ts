import type {Metadata} from '@cdo/apps/ailab/engine';
import {
  buildMetadata,
  draftFromCsv,
  draftFromSaved,
  idError,
  isReadyToSave,
  isValidId,
  labelChoices,
  renameDraftColumn,
  setColumnType,
  withFormChanges,
  withRows,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetDraft';

const FITNESS_ROWS = [
  {ID: 'A1', Steps: '4000', Activity: 'Walk', 'Day Type': 'Rest Day'},
  {ID: 'A2', Steps: '9000', Activity: 'Run', 'Day Type': 'Active Day'},
  {ID: 'A3', Steps: '4000', Activity: 'Walk', 'Day Type': 'Rest Day'},
];

// 51 different values is 1 more than a categorical label can have.
const MANY_VALUE_ROWS = Array.from({length: 51}, (_, index) => ({
  Size: index % 2 === 0 ? 'Small' : 'Large',
  Score: String(index),
}));

describe('draftFromCsv', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-03-01'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('fills the dataset details from the file name and the rows', () => {
    expect(draftFromCsv('lesson10_fitness-app (v2).CSV', FITNESS_ROWS)).toEqual(
      {
        id: 'lesson10_fitness-app_v2',
        name: 'Lesson10 Fitness App V2',
        isToy: true,
        rowCount: 3,
        description: '',
        source: '',
        lastUpdated: '2026',
        createdBy: '',
        potentialUses: '',
        potentialMisuses: '',
        defaultIdColumn: 'ID',
        defaultLabelColumn: 'Day Type',
        columns: [
          {id: 'ID', type: 'categorical', description: ''},
          {id: 'Steps', type: 'numerical', description: ''},
          {id: 'Activity', type: 'categorical', description: ''},
          {id: 'Day Type', type: 'categorical', description: ''},
        ],
      }
    );
  });

  it('sets no ID column when the first column has repeated values', () => {
    const rows = FITNESS_ROWS.map(({ID, ...rest}) => rest);
    expect(draftFromCsv('fitness.csv', rows).defaultIdColumn).toBeUndefined();
  });

  it('never offers the ID column as the label', () => {
    const rows = FITNESS_ROWS.map(({ID}) => ({ID, Code: ID}));
    const draft = draftFromCsv('codes.csv', rows);
    expect(draft.defaultIdColumn).toBe('ID');
    expect(draft.defaultLabelColumn).toBe('Code');
    expect(labelChoices(draft, rows)).toEqual(['Code']);
  });

  it('skips a categorical column with too many values for the label', () => {
    const rows = MANY_VALUE_ROWS.map(({Size, Score}) => ({
      Size,
      Name: `Player ${Score}`,
    }));
    expect(draftFromCsv('players.csv', rows).defaultLabelColumn).toBe('Size');
  });
});

describe('setColumnType', () => {
  it('clears a label that the new type makes unusable', () => {
    const draft = draftFromCsv('scores.csv', MANY_VALUE_ROWS);
    expect(draft.defaultLabelColumn).toBe('Score');

    const changed = setColumnType(
      draft,
      MANY_VALUE_ROWS,
      'Score',
      'categorical'
    );
    expect(changed.columns[1].type).toBe('categorical');
    expect(changed.defaultLabelColumn).toBeUndefined();
  });

  it('keeps a label that is still usable', () => {
    const draft = draftFromCsv('fitness.csv', FITNESS_ROWS);
    const changed = setColumnType(draft, FITNESS_ROWS, 'Steps', 'categorical');
    expect(changed.columns[1].type).toBe('categorical');
    expect(changed.defaultLabelColumn).toBe('Day Type');
  });
});

const SAVED_FITNESS = {
  id: 'fitness',
  name: 'Fitness App',
  path: '/ailab_datasets/fitness/csv?v=1',
  metadataPath: '/ailab_datasets/fitness/metadata?v=1',
};

const FITNESS_METADATA: Metadata = {
  name: 'fitness',
  card: {
    description: 'Days from a fitness app.',
    lastUpdated: '2025',
    context: {createdBy: 'A class'},
  },
  defaultLabelColumn: 'Activity',
  defaultIdColumn: 'ID',
  fields: [
    {id: 'ID', type: 'categorical'},
    {id: 'Steps', type: 'numerical', description: 'Steps counted.'},
    {id: 'Activity', type: 'categorical', description: 'What they did.'},
    {id: 'Day Type', type: 'categorical'},
  ],
};

const savedDraft = () =>
  draftFromSaved(SAVED_FITNESS, FITNESS_METADATA, FITNESS_ROWS);

describe('draftFromSaved', () => {
  it('fills the draft from the manifest entry, the metadata and the rows', () => {
    expect(savedDraft()).toEqual({
      id: 'fitness',
      name: 'Fitness App',
      isToy: false,
      rowCount: 3,
      description: 'Days from a fitness app.',
      source: '',
      lastUpdated: '2025',
      createdBy: 'A class',
      potentialUses: '',
      potentialMisuses: '',
      defaultLabelColumn: 'Activity',
      defaultIdColumn: 'ID',
      columns: [
        {id: 'ID', type: 'categorical', description: ''},
        {id: 'Steps', type: 'numerical', description: 'Steps counted.'},
        {id: 'Activity', type: 'categorical', description: 'What they did.'},
        {id: 'Day Type', type: 'categorical', description: ''},
      ],
    });
  });

  it('takes the columns from the rows when the metadata has null fields', () => {
    const metadata = {...FITNESS_METADATA, fields: null} as unknown as Metadata;

    expect(
      draftFromSaved(SAVED_FITNESS, metadata, FITNESS_ROWS).columns
    ).toEqual([
      {id: 'ID', type: 'categorical', description: ''},
      {id: 'Steps', type: 'numerical', description: ''},
      {id: 'Activity', type: 'categorical', description: ''},
      {id: 'Day Type', type: 'categorical', description: ''},
    ]);
  });
});

describe('withRows', () => {
  it('keeps the details and the settings of the columns the CSV still has', () => {
    const rows = FITNESS_ROWS.map(({ID, Steps, Activity}) => ({
      Activity,
      ID,
      Steps,
      Minutes: '30',
    }));
    const draft = withRows({...savedDraft(), name: 'Renamed'}, rows);

    expect(draft).toMatchObject({
      name: 'Renamed',
      description: 'Days from a fitness app.',
      rowCount: 3,
      defaultLabelColumn: 'Activity',
      defaultIdColumn: 'ID',
    });
    expect(draft.columns).toEqual([
      {id: 'Activity', type: 'categorical', description: 'What they did.'},
      {id: 'ID', type: 'categorical', description: ''},
      {id: 'Steps', type: 'numerical', description: 'Steps counted.'},
      {id: 'Minutes', type: 'numerical', description: ''},
    ]);
  });

  it('makes a numerical column that now has text categorical', () => {
    const rows = FITNESS_ROWS.map(row => ({...row, Steps: 'many'}));
    expect(withRows(savedDraft(), rows).columns[1]).toEqual({
      id: 'Steps',
      type: 'categorical',
      description: 'Steps counted.',
    });
  });

  it('keeps a categorical column that now has only numbers categorical', () => {
    const rows = FITNESS_ROWS.map(row => ({...row, Activity: '1'}));
    expect(withRows(savedDraft(), rows).columns[2].type).toBe('categorical');
  });

  it('clears a label or ID column that the CSV no longer has', () => {
    const rows = FITNESS_ROWS.map(({Steps, 'Day Type': dayType}) => ({
      Steps,
      'Day Type': dayType,
    }));
    const draft = withRows(savedDraft(), rows);

    expect(draft.defaultLabelColumn).toBeUndefined();
    expect(draft.defaultIdColumn).toBeUndefined();
  });

  it('clears an ID column whose values now repeat', () => {
    const rows = FITNESS_ROWS.map(row => ({...row, ID: 'A1'}));
    expect(withRows(savedDraft(), rows).defaultIdColumn).toBeUndefined();
  });

  it('clears a label column that now has too many values', () => {
    const draft = {
      ...draftFromCsv('scores.csv', MANY_VALUE_ROWS),
      defaultLabelColumn: 'Size',
    };
    const rows = MANY_VALUE_ROWS.map(({Score}) => ({
      Size: `Size ${Score}`,
      Score,
    }));

    expect(withRows(draft, rows).defaultLabelColumn).toBeUndefined();
  });
});

describe('renameDraftColumn', () => {
  it('drops the settings and the role of a column that had the new name', () => {
    const draft = renameDraftColumn(savedDraft(), 'Steps', 'ID');

    expect(draft.defaultIdColumn).toBeUndefined();
    expect(draft.columns).toEqual([
      {id: 'ID', type: 'numerical', description: 'Steps counted.'},
      {id: 'Activity', type: 'categorical', description: 'What they did.'},
      {id: 'Day Type', type: 'categorical', description: ''},
    ]);
  });
});

describe('withFormChanges', () => {
  it('takes what the form changed and keeps the chosen settings it left alone', () => {
    const chosen = savedDraft();
    const shown = withRows(
      chosen,
      FITNESS_ROWS.map(row => ({...row, ID: 'A1', Steps: 'many'}))
    );

    const draft = withFormChanges(chosen, shown, {
      ...shown,
      name: 'Walks',
      defaultLabelColumn: 'Day Type',
    });

    expect(draft).toMatchObject({
      name: 'Walks',
      defaultIdColumn: 'ID',
      defaultLabelColumn: 'Day Type',
    });
    expect(draft.columns[1].type).toBe('numerical');
  });
});

describe('buildMetadata', () => {
  it('uses the ID as the name and leaves out blank text', () => {
    const draft = draftFromCsv('fitness.csv', FITNESS_ROWS);
    draft.name = 'Fitness App';
    draft.description = ' Days from a fitness app. ';
    draft.lastUpdated = '2026';
    draft.potentialUses = 'Predict the day type.';
    draft.columns[1].description = 'Steps that the phone counted.';

    expect(JSON.parse(JSON.stringify(buildMetadata(draft)))).toEqual({
      name: 'fitness',
      card: {
        description: 'Days from a fitness app.',
        lastUpdated: '2026',
        context: {potentialUses: 'Predict the day type.'},
      },
      defaultLabelColumn: 'Day Type',
      defaultIdColumn: 'ID',
      fields: [
        {type: 'categorical', id: 'ID'},
        {
          type: 'numerical',
          id: 'Steps',
          description: 'Steps that the phone counted.',
        },
        {type: 'categorical', id: 'Activity'},
        {type: 'categorical', id: 'Day Type'},
      ],
    });
  });
});

describe('isValidId', () => {
  it.each(['SC1-L06-playlist-a-base', 'lesson10_fitness_app'])(
    'accepts %s',
    id => expect(isValidId(id)).toBe(true)
  );

  it.each(['', 'fitness app', 'fitness.csv', 'café', '../fitness', 'Manifest'])(
    'rejects "%s"',
    id => expect(isValidId(id)).toBe(false)
  );
});

describe('idError', () => {
  it.each([
    ['', 'Enter an ID.'],
    ['fitness app', 'Use only letters, numbers, hyphens and underscores.'],
    ['Manifest', 'The list of datasets uses this name. Choose another ID.'],
  ])('explains why "%s" is not valid', (id, error) =>
    expect(idError(id)).toBe(error)
  );
});

describe('isReadyToSave', () => {
  const draft = draftFromCsv('fitness.csv', FITNESS_ROWS);

  it('accepts a draft with a valid ID and a name', () => {
    expect(isReadyToSave(draft)).toBe(true);
  });

  it('rejects a draft with an ID that is not valid', () => {
    expect(isReadyToSave({...draft, id: 'fitness app'})).toBe(false);
  });

  it('rejects a draft with a blank name', () => {
    expect(isReadyToSave({...draft, name: ' '})).toBe(false);
  });
});
