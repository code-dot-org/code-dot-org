import {SAVE_REQUEST_TIMEOUT_MS} from '@cdo/apps/lab2/constants';
import {update} from '@cdo/apps/lab2/projects/sourcesApi';
import {ProjectSources} from '@cdo/apps/lab2/types';
import {TIMEOUT_ERROR_NAME} from '@cdo/apps/util/fetchWithTimeout';
import {isNetworkError} from '@cdo/apps/util/HttpClient';

describe('sourcesApi update', () => {
  const sources: ProjectSources = {source: 'code'};

  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('puts the sources as JSON', async () => {
    const response = {ok: true} as Response;
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementation(() => Promise.resolve(response));
    await expect(update('chan', sources)).resolves.toBe(response);
    expect(fetchMock).toHaveBeenCalledWith(
      '/v3/sources/chan/main.json',
      expect.objectContaining({method: 'PUT', body: JSON.stringify(sources)})
    );
  });

  it('throws a failed response as a NetworkError', async () => {
    const response = {
      ok: false,
      status: 409,
      statusText: 'Conflict',
    } as Response;
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(() => Promise.resolve(response));
    const error = await update('chan', sources).catch(e => e);
    expect(isNetworkError(error)).toBe(true);
    expect(error.message).toBe('409 Conflict');
    expect(error.response).toBe(response);
  });

  it('gives up on a save that gets no response', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(
      (_input?: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError'))
          );
        })
    );
    const outcome = expect(update('chan', sources)).rejects.toMatchObject({
      name: TIMEOUT_ERROR_NAME,
    });
    jest.advanceTimersByTime(SAVE_REQUEST_TIMEOUT_MS);
    await outcome;
  });
});
