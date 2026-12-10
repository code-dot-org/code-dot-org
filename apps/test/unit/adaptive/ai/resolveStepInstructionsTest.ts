import {isAdaptiveAiAvailable} from '@cdo/apps/adaptive/ai/access';
import {generate, moderateOutput} from '@cdo/apps/adaptive/ai/generate';
import {
  INSTRUCTIONS_PROMPT_FALLBACK,
  buildInstructionsPrompt,
} from '@cdo/apps/adaptive/ai/instructionsPrompt';
import {fetchPromptTemplate} from '@cdo/apps/adaptive/ai/langfuse/prompt';
import {resolveStepInstructions} from '@cdo/apps/adaptive/ai/resolveStepInstructions';
import {sendAiStaticFallbackUsed} from '@cdo/apps/adaptive/metricsHelpers';
import {generateInputsHash} from '@cdo/apps/adaptive/progress/model';
import {Checkpoint, LevelStep, Pathway} from '@cdo/apps/adaptive/types';
import {AichatContext} from '@cdo/apps/aichat/types';
import {hashString} from '@cdo/apps/utils';
import {AiChatClientTypes} from '@cdo/generated-scripts/sharedConstants';

jest.mock('@cdo/apps/adaptive/ai/access', () => ({
  isAdaptiveAiAvailable: jest.fn(() => true),
}));
jest.mock('@cdo/apps/adaptive/ai/generate', () => ({
  generate: jest.fn(),
  moderateOutput: jest.fn(async () => 'ok'),
}));
jest.mock('@cdo/apps/adaptive/ai/langfuse/prompt', () => ({
  ...jest.requireActual('@cdo/apps/adaptive/ai/langfuse/prompt'),
  fetchPromptTemplate: jest.fn(),
}));
jest.mock('@cdo/apps/adaptive/metricsHelpers', () => ({
  ...jest.requireActual('@cdo/apps/adaptive/metricsHelpers'),
  sendAiStaticFallbackUsed: jest.fn(),
}));
const mockLogWarning = jest.fn();
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => ({logWarning: mockLogWarning}),
    }),
  },
}));
const mockAvailable = isAdaptiveAiAvailable as jest.Mock;
const mockGenerate = generate as jest.Mock;
const mockModerateOutput = moderateOutput as jest.Mock;
const mockFetchTemplate = fetchPromptTemplate as jest.Mock;
const fallbackHash = hashString(INSTRUCTIONS_PROMPT_FALLBACK);
const langfuseTemplate = {
  text: 'Write for {{step_title}}.',
  name: 'adaptive/step-instructions',
  version: 2,
};

const step: LevelStep = {
  id: 'build',
  title: 'Build',
  kind: 'level',
  level: 'project-level',
  project: true,
  instructionsPrompt: 'Make it personal.',
};
const checkpoint: Checkpoint = {
  id: 'basics',
  title: 'Basics',
  description: 'First steps.',
  steps: [step],
};
const pathway: Pathway = {
  formatVersion: 4,
  id: 'p',
  title: 'Build a website',
  objective: 'Make a site.',
  project: {templateLevel: 'tmpl', description: 'A site.'},
  skills: {},
  checkpoints: [checkpoint],
};
const context: AichatContext = {
  clientType: AiChatClientTypes.ADAPTIVE,
  currentLevelId: 1,
  scriptId: null,
  channelId: undefined,
};
const sources = {source: {folders: {}, files: {}}};
const projectInfo = {name: 'Cat Corner', description: 'Cats.'};
// The cache is keyed by the full prompt; the project has no files, so its
// source code summary is empty.
const inputsHash = generateInputsHash(
  buildInstructionsPrompt({
    pathway,
    checkpoint,
    step,
    project: {...projectInfo, sourceCode: ''},
    fallback: 'Authored.',
  }).prompt
);

const resolve = (
  overrides: Partial<Parameters<typeof resolveStepInstructions>[0]> = {}
) => {
  const saveGeneratedInstructions = jest.fn();
  const result = resolveStepInstructions({
    pathway,
    checkpoint,
    step,
    projectInfo,
    sources,
    authoredInstructions: 'Authored.',
    generatedInstructions: undefined,
    saveGeneratedInstructions,
    aichatContext: context,
    ...overrides,
  });
  return {result, saveGeneratedInstructions};
};

describe('resolveStepInstructions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAvailable.mockReturnValue(true);
    mockFetchTemplate.mockResolvedValue(undefined);
  });

  it('returns the authored text for a step without a prompt, without generating', async () => {
    const {result} = resolve({
      step: {...step, instructionsPrompt: undefined},
    });

    expect(await result).toBe('Authored.');
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('returns the authored text, and counts the fallback, while the shell makes no AI calls', async () => {
    mockAvailable.mockReturnValue(false);
    expect(await resolve().result).toBe('Authored.');
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(sendAiStaticFallbackUsed).toHaveBeenCalledWith(
      'instructions',
      'aiUnavailable',
      checkpoint,
      step
    );
  });

  it('returns the authored text while the project is still loading', async () => {
    const {result} = resolve({sources: undefined});

    expect(await result).toBe('Authored.');
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it("shows a viewed student's saved instructions, stale or not, without generating", async () => {
    const {result, saveGeneratedInstructions} = resolve({
      isReadonly: true,
      generatedInstructions: {instructions: 'Theirs.', inputsHash: 'old'},
    });

    expect(await result).toBe('Theirs.');
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(saveGeneratedInstructions).not.toHaveBeenCalled();
  });

  it('shows the authored text to a teacher viewing a student with none saved, without generating', async () => {
    const {result} = resolve({isReadonly: true});

    expect(await result).toBe('Authored.');
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('returns cached instructions whose hash matches, without generating', async () => {
    const {result} = resolve({
      generatedInstructions: {instructions: 'Cached.', inputsHash},
    });

    expect(await result).toBe('Cached.');
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('generates, caches with the inputs hash and trace id, and returns the result when the cache is stale', async () => {
    mockGenerate.mockResolvedValue({
      output: {instructions: 'Fresh.'},
      traceId: 'trace-1',
    });
    const {result, saveGeneratedInstructions} = resolve({
      generatedInstructions: {instructions: 'Old.', inputsHash: 'deadbeef'},
    });

    expect(await result).toBe('Fresh.');
    expect(saveGeneratedInstructions).toHaveBeenCalledWith('build', {
      instructions: 'Fresh.',
      inputsHash,
      traceId: 'trace-1',
      templateHash: fallbackHash,
    });
  });

  it('names the trace and passes the step ids and inputs hash as its metadata', async () => {
    mockGenerate.mockResolvedValue({});
    const {result} = resolve();
    await result;

    const options = mockGenerate.mock.calls[0][0];
    expect(options).toMatchObject({
      model: 'gemini-3.1-flash-lite',
      trace: {
        name: 'adaptive-instructions',
        metadata: {
          pathwayId: 'p',
          checkpointId: 'basics',
          stepId: 'build',
          inputsHash,
        },
      },
    });
    expect(options.trace.metadata).not.toHaveProperty('promptVersion');
    expect(options.langfusePrompt).toBeUndefined();
  });

  it("asks for the template as the shell's level", async () => {
    mockGenerate.mockResolvedValue({});
    await resolve().result;

    expect(mockFetchTemplate).toHaveBeenCalledWith('step-instructions', 1);
  });

  it('shows the authored text and generates nothing when the shell has no level', async () => {
    const {result} = resolve({
      aichatContext: {...context, currentLevelId: null},
    });

    expect(await result).toBe('Authored.');
    expect(mockFetchTemplate).not.toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('compiles the Langfuse template, links the trace to its version, and saves its hash', async () => {
    mockFetchTemplate.mockResolvedValue(langfuseTemplate);
    mockGenerate.mockResolvedValue({
      output: {instructions: 'Fresh.'},
      traceId: 'trace-1',
    });
    const {result, saveGeneratedInstructions} = resolve();

    expect(await result).toBe('Fresh.');
    expect(mockGenerate.mock.calls[0][0]).toMatchObject({
      prompt: 'Write for Build.',
      langfusePrompt: {name: 'adaptive/step-instructions', version: 2},
    });
    expect(saveGeneratedInstructions).toHaveBeenCalledWith('build', {
      instructions: 'Fresh.',
      inputsHash: generateInputsHash('Write for Build.'),
      traceId: 'trace-1',
      templateHash: hashString(langfuseTemplate.text),
    });
  });

  it('regenerates instructions saved from an older template while Langfuse is up', async () => {
    mockFetchTemplate.mockResolvedValue(langfuseTemplate);
    mockGenerate.mockResolvedValue({output: {instructions: 'Fresh.'}});
    const {result} = resolve({
      generatedInstructions: {
        instructions: 'Old.',
        inputsHash: 'stale',
        templateHash: 'older',
      },
    });

    expect(await result).toBe('Fresh.');
  });

  it('keeps instructions saved from a Langfuse template while only the fallback is at hand', async () => {
    const {result, saveGeneratedInstructions} = resolve({
      generatedInstructions: {
        instructions: 'From Langfuse.',
        inputsHash: 'other',
        templateHash: hashString(langfuseTemplate.text),
      },
    });

    expect(await result).toBe('From Langfuse.');
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(saveGeneratedInstructions).not.toHaveBeenCalled();
  });

  it('regenerates on the fallback when the project, not the template, changed', async () => {
    mockGenerate.mockResolvedValue({output: {instructions: 'Fresh.'}});

    for (const templateHash of [fallbackHash, undefined]) {
      const {result} = resolve({
        generatedInstructions: {
          instructions: 'Old.',
          inputsHash: 'stale',
          templateHash,
        },
      });
      expect(await result).toBe('Fresh.');
    }
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });

  it('fetches no template for a viewed student or while the shell makes no AI calls', async () => {
    await resolve({isReadonly: true}).result;
    mockAvailable.mockReturnValue(false);
    await resolve().result;

    expect(mockFetchTemplate).not.toHaveBeenCalled();
  });

  it('moderates the generated text before showing it, and returns the authored text, caching nothing, when it does not clear', async () => {
    mockGenerate.mockResolvedValue({
      output: {instructions: 'Rude.'},
      traceId: 'trace-1',
    });
    mockModerateOutput.mockResolvedValueOnce('flagged');
    const {result, saveGeneratedInstructions} = resolve();

    expect(await result).toBe('Authored.');
    expect(mockModerateOutput).toHaveBeenCalledWith('Rude.', context);
    expect(saveGeneratedInstructions).not.toHaveBeenCalled();
    expect(mockLogWarning).toHaveBeenCalledWith(
      expect.objectContaining({
        moderation: 'flagged',
        stepId: 'build',
        traceId: 'trace-1',
      })
    );
  });

  it('returns the authored text and caches nothing when generation yields nothing', async () => {
    mockGenerate.mockResolvedValue({traceId: 'trace-1'});
    const {result, saveGeneratedInstructions} = resolve();

    expect(await result).toBe('Authored.');
    expect(saveGeneratedInstructions).not.toHaveBeenCalled();
  });
});
