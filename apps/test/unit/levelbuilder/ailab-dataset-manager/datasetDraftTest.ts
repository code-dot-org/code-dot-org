import {
  buildMetadata,
  draftFromCsv,
  idError,
  isReadyToSave,
  isValidId,
  labelChoices,
  setColumnType,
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
