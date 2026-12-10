import {fetchPromptTemplate as fetchPromptTemplateType} from '@cdo/apps/adaptive/ai/langfuse/prompt';

// Outside the factory, so modules reloaded by isolateModules share it.
const mockGet = jest.fn();
jest.mock('@cdo/apps/util/HttpClient', () => ({
  __esModule: true,
  default: {get: (...args: unknown[]) => mockGet(...args)},
}));
const mockLogError = jest.fn();
const mockIncrementCounter = jest.fn();
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => ({
        logError: mockLogError,
        incrementCounter: mockIncrementCounter,
      }),
    }),
  },
}));

describe('fetchPromptTemplate', () => {
  let fetchPromptTemplate: typeof fetchPromptTemplateType;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.isolateModules(() => {
      fetchPromptTemplate =
        require('@cdo/apps/adaptive/ai/langfuse/prompt').fetchPromptTemplate;
    });
  });

  const respond = (status: number, body?: unknown) =>
    mockGet.mockResolvedValue({status, json: async () => body});

  it('fetches the template once per page', async () => {
    respond(200, {prompt: 'p', name: 'adaptive/step-instructions', version: 3});

    const first = await fetchPromptTemplate('step-instructions', 7);
    const second = await fetchPromptTemplate('step-instructions', 7);

    expect(first).toEqual({
      text: 'p',
      name: 'adaptive/step-instructions',
      version: 3,
    });
    expect(second).toBe(first);
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledWith(
      '/adaptive/prompts/step-instructions?levelId=7'
    );
  });

  it('reuses the first request for another level', async () => {
    respond(204);

    const first = fetchPromptTemplate('step-instructions', 7);
    const second = fetchPromptTemplate('step-instructions', 8);

    expect(second).toBe(first);
    await second;
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledWith(
      '/adaptive/prompts/step-instructions?levelId=7'
    );
  });

  it('gives nothing, and counts the fallback, when Rails has no template', async () => {
    respond(204);

    expect(await fetchPromptTemplate('step-instructions', 7)).toBeUndefined();
    expect(mockIncrementCounter).toHaveBeenCalledWith('Adaptive.PromptFetch', [
      {name: 'Outcome', value: 'fallback'},
    ]);
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it('gives nothing, and reports it, on a failed request or an unexpected body', async () => {
    mockGet.mockRejectedValue(
      Object.assign(new Error('403'), {response: {status: 403}})
    );
    expect(await fetchPromptTemplate('step-instructions', 7)).toBeUndefined();
    expect(mockIncrementCounter).toHaveBeenCalledWith('Adaptive.PromptFetch', [
      {name: 'Outcome', value: 'error'},
      {name: 'Status', value: '403'},
    ]);

    jest.isolateModules(() => {
      fetchPromptTemplate =
        require('@cdo/apps/adaptive/ai/langfuse/prompt').fetchPromptTemplate;
    });
    respond(200, {prompt: ['chat'], name: 'n', version: 1});
    expect(await fetchPromptTemplate('step-instructions', 7)).toBeUndefined();
    expect(mockLogError).toHaveBeenCalledTimes(2);
  });

  it('gives up after four seconds', async () => {
    jest.useFakeTimers();
    try {
      mockGet.mockReturnValue(new Promise(() => {}));
      const result = fetchPromptTemplate('step-instructions', 7);
      jest.advanceTimersByTime(4_000);

      expect(await result).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
