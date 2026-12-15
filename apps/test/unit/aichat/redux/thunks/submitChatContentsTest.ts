import {configureStore} from '@reduxjs/toolkit';

import {postAichatCompletionMessage} from '@cdo/apps/aichat/aichatApi';
import AichatContextManager from '@cdo/apps/aichat/aichatContextManager';
import {performClientApiChatCompletion} from '@cdo/apps/aichat/api/performClientApiChatCompletion';
import shouldUseAiGateway from '@cdo/apps/aichat/api/shouldUseAiGateway';
import {
  addEventToChatEventsCurrent,
  aichatReducer,
} from '@cdo/apps/aichat/redux/slice';
import {sendAnalytics} from '@cdo/apps/aichat/redux/thunks/sendAnalytics';
import {submitChatContents} from '@cdo/apps/aichat/redux/thunks/submitChatContents';
import {
  AichatContext,
  CompletedChatMessage,
  ModelParameters,
} from '@cdo/apps/aichat/types';
import {Role} from '@cdo/apps/aiComponentLibrary/chatMessage/types';
import {sendProgressReport} from '@cdo/apps/code-studio/progressRedux';
import {NetworkError} from '@cdo/apps/util/HttpClient';
import {
  AiChatClientTypes,
  AiChatModelIds,
  AiChatRateLimitReasons,
  AiInteractionStatus as Status,
} from '@cdo/generated-scripts/sharedConstants';

const mockMetricsReporter = {
  incrementCounter: jest.fn(),
  reportLoadTime: jest.fn(),
  logError: jest.fn(),
};

jest.mock('@cdo/apps/aichat/aichatApi', () => ({
  postAichatCompletionMessage: jest.fn(),
}));

jest.mock('@cdo/apps/aichat/api/performClientApiChatCompletion', () => ({
  performClientApiChatCompletion: jest.fn(),
}));

jest.mock('@cdo/apps/aichat/api/shouldUseAiGateway', () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));

jest.mock('@cdo/apps/aichat/helpers/logChatEvent', () => ({
  logChatEvent: jest.fn(),
}));

jest.mock('@cdo/apps/code-studio/progressRedux', () => ({
  sendProgressReport: jest.fn(() => ({type: 'progress/report'})),
}));

jest.mock('@cdo/apps/aichat/redux/thunks/sendAnalytics', () => ({
  sendAnalytics: jest.fn(() => ({type: 'analytics/send'})),
}));

jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => mockMetricsReporter,
    }),
  },
}));

jest.mock('@cdo/apps/utils', () => ({
  createUuid: jest.fn(() => 'test-update-id'),
}));

const mockPostAichatCompletionMessage =
  postAichatCompletionMessage as jest.MockedFunction<
    typeof postAichatCompletionMessage
  >;
const mockPerformClientApiChatCompletion =
  performClientApiChatCompletion as jest.MockedFunction<
    typeof performClientApiChatCompletion
  >;
const mockShouldUseAiGateway = shouldUseAiGateway as jest.Mock;
const mockSendProgressReport = sendProgressReport as jest.Mock;
const mockSendAnalytics = sendAnalytics as jest.Mock;

const modelParameters: ModelParameters = {
  selectedModelId: AiChatModelIds.GEMINI_2_5_FLASH,
  temperature: 0.5,
  retrievalContexts: [],
  systemPrompt: 'system prompt',
};

// The workspace sets this on mount. Its level differs from the page's level
// in the store below, as it does inside an adaptive step.
const aichatContext: AichatContext = {
  clientType: AiChatClientTypes.AI_TUTOR,
  currentLevelId: 7,
  scriptId: 2,
  channelId: 'channel-id',
};

const makeStore = () =>
  configureStore({
    reducer: {
      aichat: aichatReducer,
      progress: (
        state = {currentLevelId: '1', scriptId: 2, viewAsUserId: null}
      ) => state,
      lab: (state = {channel: {id: 'channel-id'}, levelProperties: {}}) =>
        state,
    },
  });

const makeMessages = (
  assistant: Pick<CompletedChatMessage, 'chatMessageText' | 'status'>
): CompletedChatMessage[] => [
  {
    role: Role.USER,
    chatMessageText: 'Hello',
    status: Status.OK,
    timestamp: 1,
    requestId: 42,
    updateId: 'test-update-id',
  },
  {
    role: Role.ASSISTANT,
    timestamp: 2,
    requestId: 42,
    ...assistant,
  },
];

describe('submitChatContents', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockShouldUseAiGateway.mockReturnValue(false);
    mockSendProgressReport.mockReturnValue({type: 'progress/report'});
    mockSendAnalytics.mockReturnValue({type: 'analytics/send'});
    AichatContextManager.setContext(aichatContext);
  });

  it('sends the context the workspace set, not one rebuilt from the page', async () => {
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({chatMessageText: 'ok', status: Status.OK})
    );

    await makeStore().dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
      })
    );

    expect(mockPostAichatCompletionMessage.mock.calls[0][3]).toEqual(
      aichatContext
    );
  });

  it('hands the gateway the level prompt and asset folder it was given', async () => {
    mockShouldUseAiGateway.mockReturnValue(true);
    mockPerformClientApiChatCompletion.mockResolvedValue(
      makeMessages({chatMessageText: 'ok', status: Status.OK})
    );

    await makeStore().dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
        levelName: 'step-level',
        levelSystemPrompt: 'Answer as a web tutor.',
      })
    );

    const [, , , context, buildAssetUrl, levelSystemPrompt] =
      mockPerformClientApiChatCompletion.mock.calls[0];
    expect(context).toEqual(aichatContext);
    expect(levelSystemPrompt).toBe('Answer as a web tutor.');
    expect(
      buildAssetUrl({source: 'level', filename: 'cat.png'} as never)
    ).toContain('step-level');
  });

  it('saves the model response verbatim, without reshaping it', async () => {
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({
        chatMessageText: '{"answer":"formatted"}',
        status: Status.OK,
      })
    );
    const store = makeStore();

    const result = await store.dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
      })
    );

    expect(submitChatContents.fulfilled.match(result)).toBe(true);
    expect(store.getState().aichat.chatEventsCurrent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: Role.ASSISTANT,
          status: Status.OK,
          chatMessageText: '{"answer":"formatted"}',
        }),
      ])
    );
  });

  it('sends prior schema turns to the model as the reader saw them', async () => {
    // Sending a stored schema response back verbatim re-injects code the
    // student has already accepted or rejected, and the model answers from it
    // instead of from the current project.
    const store = makeStore();
    store.dispatch(
      addEventToChatEventsCurrent({
        role: Role.ASSISTANT,
        status: Status.OK,
        timestamp: 1,
        requestId: 41,
        chatMessageText: JSON.stringify({
          answerType: 'CODE',
          code: '<html><body>stale suggestion</body></html>',
          explanation: 'I updated index.html',
        }),
      })
    );
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({chatMessageText: 'ok', status: Status.OK})
    );

    await store.dispatch(
      submitChatContents({
        text: 'what is in my html tag?',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
        formatSchemaResponseForDisplay: response =>
          (response as {explanation: string}).explanation,
      })
    );

    const history = mockPostAichatCompletionMessage.mock.calls[0][1];
    const priorTurn = history.find(
      (message: CompletedChatMessage) => message.requestId === 41
    );
    expect(priorTurn?.chatMessageText).toBe('I updated index.html');
    expect(JSON.stringify(history)).not.toContain('stale suggestion');
  });

  it('leaves history alone when the lab has no display formatter', async () => {
    const store = makeStore();
    store.dispatch(
      addEventToChatEventsCurrent({
        role: Role.ASSISTANT,
        status: Status.OK,
        timestamp: 1,
        requestId: 41,
        chatMessageText: 'plain prose reply',
      })
    );
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({chatMessageText: 'ok', status: Status.OK})
    );

    await store.dispatch(
      submitChatContents({
        text: 'follow up',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
      })
    );

    const history = mockPostAichatCompletionMessage.mock.calls[0][1];
    const priorTurn = history.find(
      (message: CompletedChatMessage) => message.requestId === 41
    );
    expect(priorTurn?.chatMessageText).toBe('plain prose reply');
  });

  it('saves assistant error messages unchanged', async () => {
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({
        chatMessageText: 'Error: service account missing',
        status: Status.ERROR,
      })
    );
    const store = makeStore();

    const result = await store.dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
      })
    );

    expect(submitChatContents.fulfilled.match(result)).toBe(true);
    expect(store.getState().aichat.chatEventsCurrent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: Role.ASSISTANT,
          status: Status.ERROR,
          chatMessageText: 'Error: service account missing',
        }),
      ])
    );
  });

  it('tells the student when they have hit the daily limit', async () => {
    mockPostAichatCompletionMessage.mockRejectedValue(
      new NetworkError(
        '429',
        new Response(
          JSON.stringify({reason: AiChatRateLimitReasons.DAILY_LIMIT}),
          {status: 429}
        )
      )
    );
    const store = makeStore();

    await store.dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
      })
    );

    expect(store.getState().aichat.chatEventsCurrent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          notificationType: 'error',
          text: expect.stringContaining("today's message limit"),
        }),
      ])
    );
  });

  it('shows the per-minute message for a 429 without a reason', async () => {
    mockPostAichatCompletionMessage.mockRejectedValue(
      new NetworkError('429', new Response(null, {status: 429}))
    );
    const store = makeStore();

    await store.dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
      })
    );

    expect(store.getState().aichat.chatEventsCurrent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          notificationType: 'error',
          text: expect.stringContaining('in the last minute'),
        }),
      ])
    );
  });

  it('hands a structured response to onSchemaResponse once, parsed', async () => {
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({
        chatMessageText: '{"answer":{"explanation":"do this"}}',
        status: Status.OK,
      })
    );
    const onSchemaResponse = jest.fn();
    const store = makeStore();

    await store.dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
        onSchemaResponse,
      })
    );

    expect(onSchemaResponse).toHaveBeenCalledTimes(1);
    expect(onSchemaResponse).toHaveBeenCalledWith({
      answer: {explanation: 'do this'},
    });
  });

  it('does not notify onSchemaResponse for a non-schema response', async () => {
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({chatMessageText: 'just prose', status: Status.OK})
    );
    const onSchemaResponse = jest.fn();
    const store = makeStore();

    await store.dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
        onSchemaResponse,
      })
    );

    expect(onSchemaResponse).not.toHaveBeenCalled();
  });

  it('does not notify onSchemaResponse for an errored response', async () => {
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({
        chatMessageText: '{"answer":"nope"}',
        status: Status.ERROR,
      })
    );
    const onSchemaResponse = jest.fn();
    const store = makeStore();

    await store.dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
        onSchemaResponse,
      })
    );

    expect(onSchemaResponse).not.toHaveBeenCalled();
  });

  // A lab that throws while loading the model's code must not fail the send:
  // the response is already saved and on screen by then.
  it('still fulfills when onSchemaResponse throws', async () => {
    mockPostAichatCompletionMessage.mockResolvedValue(
      makeMessages({chatMessageText: '{"answer":"x"}', status: Status.OK})
    );
    const store = makeStore();

    const result = await store.dispatch(
      submitChatContents({
        text: 'Hello',
        modelParameters,
        clientType: AiChatClientTypes.AI_TUTOR,
        onSchemaResponse: () => {
          throw new Error('lab blew up');
        },
      })
    );

    expect(submitChatContents.fulfilled.match(result)).toBe(true);
    expect(store.getState().aichat.chatEventsCurrent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({chatMessageText: '{"answer":"x"}'}),
      ])
    );
  });
});
