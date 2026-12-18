import {
  fetchWithTimeout,
  TIMEOUT_ERROR_NAME,
} from '@cdo/apps/util/fetchWithTimeout';

// A fetch that answers only when the test says so, and rejects as the
// browser does when its signal is aborted.
function controlledFetch() {
  let answer: (response: Response) => void = () => undefined;
  const fetchMock = jest.fn(
    (_input?: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        answer = resolve;
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('The operation was aborted.', 'AbortError'))
        );
      })
  );
  jest.spyOn(global, 'fetch').mockImplementation(fetchMock);
  return {fetchMock, answer: (response: Response) => answer(response)};
}

describe('fetchWithTimeout', () => {
  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('resolves with the response and clears the timer', async () => {
    const {fetchMock, answer} = controlledFetch();
    const request = fetchWithTimeout('/save', {method: 'PUT'}, 1000);
    const response = {ok: true} as Response;
    answer(response);
    await expect(request).resolves.toBe(response);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({method: 'PUT'});
    expect(jest.getTimerCount()).toBe(0);
  });

  it('aborts the request and rejects with a timeout error when no response comes', async () => {
    const {fetchMock} = controlledFetch();
    const request = fetchWithTimeout('/save', undefined, 1000);
    const outcome = expect(request).rejects.toMatchObject({
      name: TIMEOUT_ERROR_NAME,
      message: 'No response within 1 seconds',
    });
    jest.advanceTimersByTime(999);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
    jest.advanceTimersByTime(1);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await outcome;
  });

  it('rejects with the original error when the failure is not a timeout', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(() =>
        Promise.reject(new TypeError('Failed to fetch'))
      );
    await expect(fetchWithTimeout('/save', undefined, 1000)).rejects.toThrow(
      'Failed to fetch'
    );
    expect(jest.getTimerCount()).toBe(0);
  });
});
