import {isAdaptiveAiAvailable} from '@cdo/apps/adaptive/ai/access';
import {
  generate,
  moderateInput,
  moderateOutput,
} from '@cdo/apps/adaptive/ai/generate';
import {generateProject} from '@cdo/apps/adaptive/ai/generateProject';
import {fetchPromptTemplate} from '@cdo/apps/adaptive/ai/langfuse/prompt';
import {PROJECT_PROMPT_FALLBACK} from '@cdo/apps/adaptive/ai/projectPrompt';
import {sendAiStaticFallbackUsed} from '@cdo/apps/adaptive/metricsHelpers';
import {Progress} from '@cdo/apps/adaptive/progress/model';
import {Checkpoint, LevelStep, Pathway} from '@cdo/apps/adaptive/types';
import {AichatContext} from '@cdo/apps/aichat/types';
import {ProjectSources} from '@cdo/apps/lab2/types';
import {hashString} from '@cdo/apps/utils';
import {AiChatClientTypes} from '@cdo/generated-scripts/sharedConstants';

jest.mock('@cdo/apps/adaptive/ai/access', () => ({
  isAdaptiveAiAvailable: jest.fn(() => true),
}));
jest.mock('@cdo/apps/adaptive/ai/generate', () => ({
  generate: jest.fn(),
  moderateInput: jest.fn(async () => 'ok'),
  moderateOutput: jest.fn(async () => 'ok'),
}));
jest.mock('@cdo/apps/adaptive/ai/langfuse/prompt', () => ({
  ...jest.requireActual('@cdo/apps/adaptive/ai/langfuse/prompt'),
  fetchPromptTemplate: jest.fn(),
}));
const mockLogWarning = jest.fn();
jest.mock('@cdo/apps/adaptive/metricsHelpers', () => ({
  ...jest.requireActual('@cdo/apps/adaptive/metricsHelpers'),
  sendAiStaticFallbackUsed: jest.fn(),
}));
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => ({logWarning: mockLogWarning}),
    }),
  },
}));
const mockGenerate = generate as jest.Mock;
const mockAvailable = isAdaptiveAiAvailable as jest.Mock;
const mockModerate = moderateInput as jest.Mock;
const mockModerateOutput = moderateOutput as jest.Mock;
const mockFetchTemplate = fetchPromptTemplate as jest.Mock;

const step: LevelStep = {
  id: 'generated',
  title: 'Your generated site',
  kind: 'level',
  level: 'generated-level',
  project: true,
  projectPrompt: 'A one-page site.',
};
const checkpoint: Checkpoint = {
  id: 'intro',
  title: 'Intro',
  description: 'Start here.',
  steps: [
    {
      id: 'plan',
      title: 'Plan',
      kind: 'questions',
      questions: [
        {
          id: 1,
          type: 'freeResponse',
          text: 'What will you make?',
          plan: 'what',
        },
        {
          id: 2,
          type: 'MultipleChoiceQuestion',
          questionName: 'feel',
          questionTitle: 'How should it feel?',
          choices: [
            {id: 'a', text: 'Calm'},
            {id: 'b', text: 'Bold'},
          ],
          plan: 'feel',
        },
      ],
    },
    step,
  ],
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
const progress: Progress = {
  steps: {plan: {timeSpent: 0, answers: {1: [{answerId: 'x', text: 'Rex'}]}}},
};
const sources: ProjectSources = {
  source: {
    folders: {},
    files: {
      '1': {
        id: '1',
        name: 'index.html',
        contents: '<h1>Hi</h1>',
        folderId: '0',
      },
    },
  },
};
const output = {
  name: 'Rex Rules',
  description: 'A site about Rex.',
  files: [{name: 'index.html', contents: '<h1>Rex</h1>'}],
};

const resolve = (
  overrides: Partial<Parameters<typeof generateProject>[0]> = {}
) =>
  generateProject({
    pathway,
    checkpoint,
    step,
    progress,
    sources,
    aichatContext: context,
    ...overrides,
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockGenerate.mockReset();
  mockAvailable.mockReturnValue(true);
  mockModerate.mockResolvedValue('ok');
  mockModerateOutput.mockResolvedValue('ok');
  mockFetchTemplate.mockResolvedValue(undefined);
});

describe('generateProject', () => {
  it('lays the generated files over the template, with the generated name and description', async () => {
    mockGenerate.mockResolvedValue({output, traceId: 't1'});
    const generated = await resolve();
    expect(generated).toEqual({
      name: 'Rex Rules',
      description: 'A site about Rex.',
      traceId: 't1',
      templateHash: PROJECT_PROMPT_FALLBACK.hash,
      sources: {
        source: {
          folders: {},
          files: {
            '1': {
              id: '1',
              name: 'index.html',
              contents: '<h1>Rex</h1>',
              folderId: '0',
            },
          },
        },
      },
    });
    expect(mockGenerate).toHaveBeenCalledWith(
      expect.objectContaining({
        context,
        model: 'gemini-3.5-flash-lite',
        trace: {
          name: 'adaptive-project',
          metadata: {
            pathwayId: 'p',
            checkpointId: 'intro',
            stepId: 'generated',
          },
        },
        langfusePrompt: undefined,
      })
    );
    expect(mockGenerate.mock.calls[0][0].prompt).toContain('A: Rex');
    expect(mockFetchTemplate).toHaveBeenCalledWith('project-generation', 1);
  });

  it('builds from the Langfuse template and links its version', async () => {
    const text = 'Build {{step_prompt}} for {{student_answers}}';
    mockFetchTemplate.mockResolvedValue({
      text,
      name: 'adaptive/project-generation',
      version: 2,
    });
    mockGenerate.mockResolvedValue({output, traceId: 't1'});

    const generated = await resolve();

    expect(generated?.templateHash).toBe(hashString(text));
    expect(mockGenerate).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: 'Build A one-page site. for Q: What will you make?\nA: Rex',
        langfusePrompt: {name: 'adaptive/project-generation', version: 2},
      })
    );
  });

  it('asks nothing and counts the fallback without a level', async () => {
    expect(
      await resolve({aichatContext: {...context, currentLevelId: null}})
    ).toBeUndefined();
    expect(mockFetchTemplate).not.toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(sendAiStaticFallbackUsed).toHaveBeenCalledWith(
      'project',
      'aiUnavailable',
      checkpoint,
      step
    );
  });

  it('is nothing without a generated prompt, answers or text files', async () => {
    expect(
      await resolve({step: {...step, projectPrompt: undefined}})
    ).toBeUndefined();
    expect(await resolve({progress: {steps: {}}})).toBeUndefined();
    expect(await resolve({sources: {source: ''}})).toBeUndefined();
    expect(mockFetchTemplate).not.toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('is nothing when adaptive AI is off or the call failed', async () => {
    mockGenerate.mockResolvedValue({});
    expect(await resolve()).toBeUndefined();
    mockGenerate.mockResolvedValue({traceId: 't1'});
    expect(await resolve()).toBeUndefined();
  });

  it('asks nothing, not even moderation, and counts the fallback while the shell makes no AI calls', async () => {
    mockAvailable.mockReturnValue(false);
    expect(await resolve()).toBeUndefined();
    expect(mockModerate).not.toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(sendAiStaticFallbackUsed).toHaveBeenCalledWith(
      'project',
      'aiUnavailable',
      checkpoint,
      step
    );
  });

  it('moderates what the student typed, not what they picked, before the call', async () => {
    mockGenerate.mockResolvedValue({output, traceId: 't1'});
    await resolve({
      progress: {
        steps: {
          plan: {
            timeSpent: 0,
            answers: {1: [{answerId: 'x', text: 'Rex'}], 2: [{answerId: 'b'}]},
          },
        },
      },
    });
    expect(mockModerate).toHaveBeenCalledWith('Rex', context);
    expect(mockGenerate.mock.calls[0][0].prompt).toContain('A: Bold');
    expect(mockLogWarning).not.toHaveBeenCalled();
  });

  it('asks for the project without moderation when every answer was picked', async () => {
    mockGenerate.mockResolvedValue({output, traceId: 't1'});
    await resolve({
      progress: {
        steps: {plan: {timeSpent: 0, answers: {2: [{answerId: 'a'}]}}},
      },
    });
    expect(mockModerate).not.toHaveBeenCalled();
    expect(mockGenerate).toHaveBeenCalled();
  });

  it.each(['flagged', 'error'])(
    'never asks for the project, and logs it, when moderation is %s',
    async moderation => {
      mockModerate.mockResolvedValue(moderation);
      expect(await resolve()).toBeUndefined();
      expect(mockGenerate).not.toHaveBeenCalled();
      expect(mockLogWarning).toHaveBeenCalledWith(
        expect.objectContaining({
          moderation,
          pathwayId: 'p',
          stepId: 'generated',
        })
      );
    }
  );

  it('moderates the generated name, description and files as the student will see them', async () => {
    mockGenerate.mockResolvedValue({output, traceId: 't1'});
    await resolve();
    expect(mockModerateOutput).toHaveBeenCalledWith(
      'Rex Rules\n\nA site about Rex.\n\n<h1>Rex</h1>',
      context
    );
  });

  it.each(['flagged', 'error'])(
    'keeps the template, and logs it, when the generated site is %s by moderation',
    async moderation => {
      mockGenerate.mockResolvedValue({output, traceId: 't1'});
      mockModerateOutput.mockResolvedValue(moderation);
      expect(await resolve()).toBeUndefined();
      expect(mockLogWarning).toHaveBeenCalledWith(
        expect.objectContaining({
          moderation,
          stepId: 'generated',
          traceId: 't1',
        })
      );
    }
  );

  it('is nothing when no generated file matched the template', async () => {
    mockGenerate.mockResolvedValue({
      output: {...output, files: [{name: 'other.html', contents: ''}]},
      traceId: 't1',
    });
    expect(await resolve()).toBeUndefined();
  });
});
