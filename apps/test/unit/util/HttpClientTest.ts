import {TIMEOUT_ERROR_NAME} from '@cdo/apps/util/fetchWithTimeout';
import HttpClient from '@cdo/apps/util/HttpClient';

describe('HttpClient timeoutMs', () => {
  // A fetch that never answers, and rejects as the browser does when its
  // signal is aborted.
  const silentFetch = () =>
    jest.fn(
      (_input?: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError'))
          );
        })
    );

  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('gives up on a put or post that gets no response in the time given', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(silentFetch());
    const put = expect(
      HttpClient.put('/file', 'body', false, {}, 1000)
    ).rejects.toMatchObject({name: TIMEOUT_ERROR_NAME});
    const post = expect(
      HttpClient.post('/channel', 'body', false, {}, 1000)
    ).rejects.toMatchObject({name: TIMEOUT_ERROR_NAME});
    await jest.advanceTimersByTimeAsync(1000);
    await put;
    await post;
  });

  it('sets no time limit when none is given', async () => {
    const fetchMock = silentFetch();
    jest.spyOn(global, 'fetch').mockImplementation(fetchMock);
    void HttpClient.put('/file', 'body');
    await jest.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(fetchMock.mock.calls[0][1]?.signal).toBeUndefined();
  });
});
