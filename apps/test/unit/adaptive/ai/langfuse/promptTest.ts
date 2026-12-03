import {
  PromptTemplateError,
  compilePrompt,
  fetchPromptTemplate as fetchPromptTemplateType,
} from '@cdo/apps/adaptive/ai/langfuse/prompt';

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

describe('compilePrompt', () => {
  it('inserts variables', () => {
    expect(compilePrompt('Hi {{name}}, {{ name }}.', {name: 'Ada'})).toBe(
      'Hi Ada, Ada.'
    );
  });

  it('keeps a section when its value is non-empty, and an inverted one when it is empty', () => {
    const template =
      'A[[#x]] has x={{x}}[[/x]][[^x]] has no x[[/x]]. B[[^y]] has no y[[/y]].';

    expect(compilePrompt(template, {x: '1', y: 'yes'})).toBe('A has x=1. B.');
    expect(compilePrompt(template, {x: '', y: ''})).toBe(
      'A has no x. B has no y.'
    );
  });

  it('nests sections with different names', () => {
    const template = '[[#a]]a[[#b]]b[[/b]][[/a]]';

    expect(compilePrompt(template, {a: '1', b: '1'})).toBe('ab');
    expect(compilePrompt(template, {a: '1', b: ''})).toBe('a');
    expect(compilePrompt(template, {a: '', b: '1'})).toBe('');
  });

  it('removes lines holding only a section tag, newline and all', () => {
    const template = 'top\n\n  [[#x]]  \nx is {{x}}\n\n[[/x]]\nbottom';

    expect(compilePrompt(template, {x: '1'})).toBe('top\n\nx is 1\n\nbottom');
    expect(compilePrompt(template, {x: ''})).toBe('top\n\nbottom');
  });

  it('leaves an empty line where an inline section is empty', () => {
    expect(compilePrompt('a\n[[#x]]- x[[/x]]\nb', {x: ''})).toBe('a\n\nb');
  });

  it('removes a standalone tag on the last line, with no newline after it', () => {
    expect(compilePrompt('a\n[[#x]]\nb\n[[/x]]', {x: '1'})).toBe('a\nb\n');
  });

  it('never reads tags inside a value', () => {
    expect(compilePrompt('{{code}}', {code: '[[#x]]{{y}}[[/x]]'})).toBe(
      '[[#x]]{{y}}[[/x]]'
    );
  });

  it.each([
    ['an unknown tag', '{{>partial}}'],
    ['a triple mustache', '{{{x}}}'],
    ['a section in braces, which Langfuse rejects', '{{#x}}a{{/x}}'],
    ['a name Langfuse rejects', '{{x1}}'],
    ['a bracket tag that is not a section', '[[x]]'],
    ['an unclosed section', '[[#x]]a'],
    ['a stray close', 'a[[/x]]'],
    ['a mismatched close', '[[#x]][[#y]][[/x]][[/y]]'],
    ['a section nested in itself', '[[#x]][[^x]][[/x]][[/x]]'],
    ['a missing variable', '{{nope}}'],
    ['a missing section value', '[[#nope]]a[[/nope]]'],
  ])('throws on %s', (_, template) => {
    expect(() => compilePrompt(template, {x: '1', y: '1'})).toThrow(
      PromptTemplateError
    );
  });
});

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

  it('fetches the template for the level once per page', async () => {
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
