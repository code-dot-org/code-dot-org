import {saveDataset} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetApi';
import {draftFromCsv} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetDraft';
import HttpClient, {NetworkError} from '@cdo/apps/util/HttpClient';

jest.mock('@cdo/apps/util/HttpClient', () => {
  const actual = jest.requireActual('@cdo/apps/util/HttpClient');
  return {
    __esModule: true,
    ...actual,
    default: {...actual.default, post: jest.fn()},
  };
});

const DRAFT = draftFromCsv('fitness.csv', [
  {ID: 'A1', Steps: '4000', 'Day Type': 'Rest Day'},
  {ID: 'A2', Steps: '9000', 'Day Type': 'Active Day'},
]);

const CSV = new File(['ID,Steps,Day Type'], 'fitness.csv');

const failWith = (status: number, json: () => Promise<object>) =>
  jest
    .mocked(HttpClient.post)
    .mockRejectedValue(
      new NetworkError(`${status}`, {status, json} as Response)
    );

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
