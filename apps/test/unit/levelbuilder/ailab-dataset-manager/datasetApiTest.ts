import {
  fetchSavedDataset,
  saveDataset,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetApi';
import {draftFromCsv} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetDraft';
import HttpClient, {NetworkError} from '@cdo/apps/util/HttpClient';

jest.mock('@cdo/apps/util/HttpClient', () => {
  const actual = jest.requireActual('@cdo/apps/util/HttpClient');
  return {
    __esModule: true,
    ...actual,
    default: {
      ...actual.default,
      get: jest.fn(),
      fetchJson: jest.fn(),
      post: jest.fn(),
    },
  };
});

const DRAFT = draftFromCsv('fitness.csv', [
  {ID: 'A1', Steps: '4000', 'Day Type': 'Rest Day'},
  {ID: 'A2', Steps: '9000', 'Day Type': 'Active Day'},
]);

const CSV = new File(['ID,Steps,Day Type'], 'fitness.csv');

// jsdom has no File#text.
const readText = (file: File) =>
  new Promise<string>(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(file);
  });

const failWith = (status: number, json: () => Promise<object>) =>
  jest
    .mocked(HttpClient.post)
    .mockRejectedValue(
      new NetworkError(`${status}`, {status, json} as Response)
    );

describe('fetchSavedDataset', () => {
  it('fetches the CSV and the metadata from their URLs', async () => {
    const metadata = {name: 'fitness', card: {}};
    jest
      .mocked(HttpClient.get)
      .mockResolvedValue(new Response('ID,Steps\nA1,4000\n'));
    jest
      .mocked(HttpClient.fetchJson)
      .mockResolvedValue({value: metadata, response: {} as Response});

    const saved = await fetchSavedDataset({
      id: 'fitness',
      name: 'Fitness',
      path: '/ailab_datasets/fitness/csv?v=1',
      metadataPath: '/ailab_datasets/fitness/metadata?v=1',
    });

    expect(HttpClient.get).toHaveBeenCalledWith(
      '/ailab_datasets/fitness/csv?v=1'
    );
    expect(HttpClient.fetchJson).toHaveBeenCalledWith(
      '/ailab_datasets/fitness/metadata?v=1'
    );
    expect(saved.metadata).toBe(metadata);
    expect(saved.csv.name).toBe('fitness.csv');
    expect(await readText(saved.csv)).toBe('ID,Steps\nA1,4000\n');
  });
});

describe('saveDataset', () => {
  it('posts the CSV and the draft as JSON with the CSRF token', async () => {
    jest.mocked(HttpClient.post).mockResolvedValue({} as Response);

    expect(await saveDataset(CSV, DRAFT)).toEqual([]);

    const [url, body, useAuthenticityToken, headers] = jest.mocked(
      HttpClient.post
    ).mock.calls[0];
    expect(url).toBe('/ailab_datasets');
    expect(useAuthenticityToken).toBe(true);
    expect(headers).toEqual({Accept: 'application/json'});
    const form = body as FormData;
    expect(form.get('id')).toBe('fitness');
    expect(form.get('name')).toBe('Fitness');
    expect(form.get('is_toy')).toBe('true');
    expect(form.get('row_count')).toBe('2');
    expect(form.get('csv')).toBe(CSV);
    expect(JSON.parse(form.get('metadata') as string)).toMatchObject({
      name: 'fitness',
      defaultLabelColumn: 'Day Type',
      defaultIdColumn: 'ID',
    });
  });

  it('returns the problems the server found', async () => {
    failWith(422, async () => ({errors: ['Name: must not be blank']}));

    expect(await saveDataset(CSV, DRAFT)).toEqual(['Name: must not be blank']);
  });

  it('returns the error message for a 422 that is not JSON', async () => {
    failWith(422, () => Promise.reject(new SyntaxError('Unexpected token <')));

    expect(await saveDataset(CSV, DRAFT)).toEqual(['422']);
  });

  it('returns the error message for other failures', async () => {
    failWith(403, async () => ({}));

    expect(await saveDataset(CSV, DRAFT)).toEqual(['403']);
  });
});
