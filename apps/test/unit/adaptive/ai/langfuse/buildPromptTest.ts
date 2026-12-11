import {
  buildPrompt,
  fallbackTemplate,
} from '@cdo/apps/adaptive/ai/langfuse/buildPrompt';
import {hashString} from '@cdo/apps/utils';

const mockLogError = jest.fn();
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => ({logError: mockLogError}),
    }),
  },
}));

const fallback = fallbackTemplate('Fallback for {{name}}.\n');
const variables = {name: 'Rex'};

describe('fallbackTemplate', () => {
  it('drops trailing whitespace and hashes what is left', () => {
    expect(fallbackTemplate('Hello {{name}}.\n\n  ')).toEqual({
      text: 'Hello {{name}}.',
      hash: hashString('Hello {{name}}.'),
    });
  });
});

describe('buildPrompt', () => {
  beforeEach(() => jest.clearAllMocks());

  it('compiles a Langfuse template, hashes it as served, and links its version', () => {
    const text = 'From Langfuse for {{name}}.\n';
    expect(
      buildPrompt(variables, {text, name: 'adaptive/x', version: 2}, fallback)
    ).toEqual({
      prompt: 'From Langfuse for Rex.',
      templateHash: hashString(text),
      langfusePrompt: {name: 'adaptive/x', version: 2},
    });
  });

  it('uses the fallback, unlinked, without a template', () => {
    expect(buildPrompt(variables, undefined, fallback)).toEqual({
      prompt: 'Fallback for Rex.',
      templateHash: fallback.hash,
    });
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it('uses the fallback, and reports it, when the template does not compile', () => {
    expect(
      buildPrompt(
        variables,
        {text: '[[#name]]never closed', name: 'adaptive/x', version: 3},
        fallback
      )
    ).toEqual({prompt: 'Fallback for Rex.', templateHash: fallback.hash});
    expect(mockLogError).toHaveBeenCalledWith(
      'Adaptive prompt template did not compile',
      expect.any(Error),
      expect.objectContaining({prompt: 'adaptive/x', version: 3})
    );
  });
});
