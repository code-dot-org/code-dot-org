import * as Observability from '@code-dot-org/core/plugins/observability';

import {isTextSafe} from '@cdo/apps/aichat/api/client/helpers/safetyHelpers';
import {generateText} from '@cdo/apps/aiGateway';
import DCDO from '@cdo/apps/dcdo';
import {
  ASK_AI_TIMEOUT_MS,
  askAiChoice,
  askAiText,
  AskAiError,
  askAiErrorMessage,
  askAiRefusal,
  buildSystemPrompt,
  CHOICE_SYSTEM_PROMPT,
  choiceQuestion,
  cleanAnswer,
  isAskAiEnabled,
  MAX_CACHED_VERDICTS,
  SYSTEM_PROMPT,
} from '@cdo/apps/p5lab/spritelab/lab2/ai/text/askAi';
import {
  AiChatClientTypes,
  SpritelabAskAiRefusals,
} from '@cdo/generated-scripts/sharedConstants';

jest.mock('@cdo/apps/aichat/api/client/helpers/safetyHelpers', () => ({
  isTextSafe: jest.fn(),
}));
jest.mock('@cdo/apps/aichat/api/client/helpers/modelHelpers', () => ({
  getModel: jest.fn(() => 'a-model'),
}));
jest.mock('@cdo/apps/aiGateway', () => ({generateText: jest.fn()}));
jest.mock('@cdo/apps/dcdo', () => ({get: jest.fn()}));
jest.mock('@code-dot-org/core/plugins/observability', () => ({
  metrics: {count: jest.fn()},
}));
jest.mock('@cdo/apps/redux', () => ({
  getStore: () => ({
    getState: () => ({progress: {currentLevelId: '7', scriptId: 3}}),
  }),
}));
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  getInstance: () => ({getProjectManager: () => ({getChannelId: () => 'abc'})}),
}));

describe('askAiText', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    DCDO.get.mockReturnValue(true);
    isTextSafe.mockResolvedValue(true);
    generateText.mockResolvedValue({text: 'Because it was tired.'});
  });

  it('returns the answer when both judges pass', async () => {
    await expect(askAiText('why did the cat nap?')).resolves.toBe(
      'Because it was tired.'
    );
  });

  it('strips the markup out of an answer when no format was asked for', async () => {
    generateText.mockResolvedValue({text: '**Hi** there\n- one `two`'});
    await expect(askAiText('hello')).resolves.toBe('Hi there one two');
  });

  it('leaves the markup in when the student asked for a format', async () => {
    generateText.mockResolvedValue({text: ' **Hi** there\n- one `two` '});
    await expect(askAiText('hello', {format: 'a list'})).resolves.toBe(
      '**Hi** there\n- one `two`'
    );
  });

  it("asks for the student's format", async () => {
    await askAiText('hello', {format: 'a list'});
    const {system} = generateText.mock.calls[0][0];
    expect(system).toContain('FORMAT: a list');
  });

  it('judges the question, then the answer', async () => {
    await askAiText('why did the cat nap?');
    const [first, second] = isTextSafe.mock.calls;
    expect(first.slice(0, 2)).toEqual(['why did the cat nap?', 'input_filter']);
    expect(second.slice(0, 2)).toEqual([
      'Because it was tired.',
      'output_filter',
    ]);
  });

  it('sends just the question when memory is off', async () => {
    await askAiText('why did the cat nap?');
    const [options] = generateText.mock.calls[0];
    expect(options.prompt).toBe('why did the cat nap?');
    expect(options.messages).toBeUndefined();
  });

  it('sends the question after the remembered messages', async () => {
    const history = [
      {role: 'user', content: 'who are you?'},
      {role: 'assistant', content: 'a wizard'},
    ];
    await askAiText('and your name?', {}, history);
    const [options] = generateText.mock.calls[0];
    expect(options.prompt).toBeUndefined();
    expect(options.messages).toEqual([
      ...history,
      {role: 'user', content: 'and your name?'},
    ]);
  });

  it('tells the model what the remembered messages are', async () => {
    await askAiText('and your name?', {}, [
      {role: 'user', content: 'who are you?'},
      {role: 'assistant', content: 'a wizard'},
    ]);
    expect(generateText.mock.calls[0][0].system).toContain(
      'earlier questions from this same student'
    );
  });

  it('leaves the memory preamble out of the system prompt when nothing is remembered', async () => {
    await askAiText('and your name?');
    expect(generateText.mock.calls[0][0].system).toBe(SYSTEM_PROMPT);
  });

  it('judges only the new question, not the remembered messages', async () => {
    await askAiText('and your name?', {}, [
      {role: 'user', content: 'who are you?'},
      {role: 'assistant', content: 'a wizard'},
    ]);
    const [first] = isTextSafe.mock.calls;
    expect(first[0]).toBe('and your name?');
  });

  it('sends the SPRITELAB_ASK_AI client type', async () => {
    await askAiText('hello');
    const [, extra] = generateText.mock.calls[0];
    expect(extra.aichatContext.clientType).toBe(
      AiChatClientTypes.SPRITELAB_ASK_AI
    );
    expect(extra.aichatContext.currentLevelId).toBe(7);
  });

  // A judge given no context takes the one in AichatContextManager.
  it('gives both safety judges the same client type', async () => {
    await askAiText('hello');
    expect(isTextSafe).toHaveBeenCalledTimes(2);
    isTextSafe.mock.calls.forEach(([, , , context]) => {
      expect(context?.clientType).toBe(AiChatClientTypes.SPRITELAB_ASK_AI);
    });
  });

  // Left unbounded, the block waits forever and the engine never gets to
  // decrement numActivePrompts or warn.
  it('times out when the output judge never settles', async () => {
    jest.useFakeTimers();
    isTextSafe
      .mockResolvedValueOnce(true)
      .mockReturnValueOnce(new Promise(() => {}));
    const pending = askAiText('hello');
    const settled = expect(pending).rejects.toThrow('too long');
    await jest.advanceTimersByTimeAsync(ASK_AI_TIMEOUT_MS + 1);
    await settled;
    jest.useRealTimers();
    // Uncounted, a gateway slowdown would read as nobody using the block.
    expect(Observability.metrics.count).toHaveBeenCalledWith(
      expect.any(String),
      1,
      {result: 'timeout'}
    );
  });

  it('counts an output judge that throws', async () => {
    isTextSafe
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error('judge exploded'));
    await expect(askAiText('hello')).rejects.toThrow('judge exploded');
    expect(Observability.metrics.count).toHaveBeenCalledWith(
      expect.any(String),
      1,
      {result: 'error'}
    );
  });

  it('throws with the prompt phase when the question is flagged', async () => {
    isTextSafe.mockResolvedValueOnce(false);
    await expect(askAiText('something awful')).rejects.toMatchObject({
      name: 'AskAiError',
      phase: 'prompt',
    });
  });

  it('throws with the answer phase when the reply is flagged', async () => {
    isTextSafe.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const error = await askAiText('hello').catch(e => e);
    expect(error).toBeInstanceOf(AskAiError);
    expect(error.phase).toBe('answer');
  });

  it('fails closed when a judge itself throws', async () => {
    isTextSafe.mockRejectedValueOnce(new Error('judge exploded'));
    await expect(askAiText('hello')).rejects.toThrow('judge exploded');
  });

  it('propagates a failed generation', async () => {
    generateText.mockRejectedValue(new Error('gateway down'));
    await expect(askAiText('hello')).rejects.toThrow('gateway down');
  });

  it('rejects an empty answer rather than storing one', async () => {
    generateText.mockResolvedValue({text: '   '});
    await expect(askAiText('hello')).rejects.toThrow('empty');
  });

  it('does not call the gateway when the kill switch is off', async () => {
    DCDO.get.mockReturnValue(false);
    await expect(askAiText('hello')).rejects.toThrow('turned off');
    expect(generateText).not.toHaveBeenCalled();
  });

  it("uses the lab's system prompt alone when the student set none", async () => {
    await askAiText('hello');
    expect(generateText.mock.calls[0][0].system).toBe(SYSTEM_PROMPT);
  });

  it("adds the student's instructions after the lab's rules", async () => {
    await askAiText('hello', {instructions: 'Talk like a pirate.'});
    const {system} = generateText.mock.calls[0][0];
    expect(system.startsWith(SYSTEM_PROMPT)).toBe(true);
    expect(system.endsWith('Talk like a pirate.')).toBe(true);
  });

  it("puts the student's facts in a section of their own", async () => {
    await askAiText('hello', {
      instructions: 'Talk like a pirate.',
      facts: 'score = 7',
    });
    const {system} = generateText.mock.calls[0][0];
    expect(system.startsWith(`${SYSTEM_PROMPT}\n\n`)).toBe(true);
    const [instructions, facts] = system
      .slice(SYSTEM_PROMPT.length + 2)
      .split('\n\n');
    expect(instructions).toContain('Talk like a pirate.');
    expect(facts).toContain('score = 7');
    expect(facts).not.toContain('Talk like a pirate.');
  });

  // Judged together, a long system prompt could bury a bad question.
  it("judges the student's prompt apart from the question", async () => {
    await askAiText('hello', {
      instructions: 'Talk like a parrot.',
      facts: 'score = 7',
    });
    const inputs = isTextSafe.mock.calls
      .filter(([, filter]) => filter === 'input_filter')
      .map(([text]) => text);
    expect(inputs).toEqual(['hello', 'Talk like a parrot.\nscore = 7']);
  });

  it('forgets the oldest verdict once the cache is full', async () => {
    const judgedTimes = text =>
      isTextSafe.mock.calls.filter(([judged]) => judged === text).length;
    await askAiText('hello', {facts: 'score = first'});
    for (let i = 0; i < MAX_CACHED_VERDICTS; i++) {
      await askAiText('hello', {facts: `score = ${i}`});
    }
    expect(judgedTimes('score = first')).toBe(1);
    await askAiText('hello', {facts: 'score = first'});
    expect(judgedTimes('score = first')).toBe(2);
  });

  it('judges a system prompt once across questions', async () => {
    await askAiText('hello', {instructions: 'Talk like a robot.'});
    await askAiText('goodbye', {instructions: 'Talk like a robot.'});
    const judged = isTextSafe.mock.calls.filter(
      ([text]) => text === 'Talk like a robot.'
    );
    expect(judged).toHaveLength(1);
  });

  it('throws with the system prompt phase when it is flagged', async () => {
    isTextSafe.mockImplementation(async text => text !== 'something awful');
    await expect(
      askAiText('hello', {instructions: 'something awful'})
    ).rejects.toMatchObject({
      name: 'AskAiError',
      phase: 'system_prompt',
    });
    expect(Observability.metrics.count).toHaveBeenCalledWith(
      expect.any(String),
      1,
      {result: 'system_prompt_flagged'}
    );
  });
});

describe('askAiErrorMessage', () => {
  it('names the system prompt when it is the flagged text', () => {
    expect(askAiErrorMessage(new AskAiError('system_prompt'))).toBe(
      "That system prompt isn't allowed."
    );
  });
});

describe('choiceQuestion', () => {
  it('numbers the choices under the question', () => {
    expect(choiceQuestion('which is larger?', ['elephant', 'mouse'])).toBe(
      'Question: which is larger?\nAnswer choices:\n1. elephant\n2. mouse'
    );
  });

  it('numbers a repeated choice once, as the request does', () => {
    expect(choiceQuestion('pick one', ['yes', 'no', 'yes'])).toBe(
      'Question: pick one\nAnswer choices:\n1. yes\n2. no'
    );
  });
});

describe('askAiChoice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    DCDO.get.mockReturnValue(true);
    isTextSafe.mockResolvedValue(true);
    generateText.mockResolvedValue({output: {answer: '2'}});
  });

  it('shows the model the question and every choice', async () => {
    await expect(
      askAiChoice('is a whale a fish?', ['yes', 'no'])
    ).resolves.toBe('no');
    const [{system, prompt}] = generateText.mock.calls[0];
    expect(system).toBe(CHOICE_SYSTEM_PROMPT);
    expect(prompt).toBe(choiceQuestion('is a whale a fish?', ['yes', 'no']));
  });

  it('sends the question and its choices after the remembered messages', async () => {
    const history = [
      {role: 'user', content: 'who are you?'},
      {role: 'assistant', content: 'a wizard'},
    ];
    await askAiChoice('is a whale a fish?', ['yes', 'no'], {}, history);
    const [options] = generateText.mock.calls[0];
    expect(options.prompt).toBeUndefined();
    expect(options.messages).toEqual([
      ...history,
      {
        role: 'user',
        content: choiceQuestion('is a whale a fish?', ['yes', 'no']),
      },
    ]);
  });

  it('tells the model what the remembered messages are', async () => {
    await askAiChoice('is a whale a fish?', ['yes', 'no'], {}, [
      {role: 'user', content: 'who are you?'},
      {role: 'assistant', content: 'a wizard'},
    ]);
    expect(generateText.mock.calls[0][0].system).toContain(
      'earlier questions from this same student'
    );
  });

  it("adds the student's system prompt after the choice rules", async () => {
    await askAiChoice('pick one', ['yes', 'no'], {
      instructions: 'Pick the silliest one.',
    });
    expect(generateText.mock.calls[0][0].system).toBe(
      buildSystemPrompt(
        {instructions: 'Pick the silliest one.'},
        CHOICE_SYSTEM_PROMPT
      )
    );
  });

  // A format such as "a haiku" cannot be satisfied by a choice, so asking
  // for both leaves the model with no answer that obeys everything.
  it("leaves out the student's format", async () => {
    await askAiChoice('pick one', ['yes', 'no'], {
      instructions: 'Pick the silliest one.',
      format: 'a haiku',
    });
    const {system} = generateText.mock.calls[0][0];
    expect(system).toContain('Pick the silliest one.');
    expect(system).not.toContain('haiku');
    expect(system).not.toContain('FORMAT');
  });

  // The judge sees what the model sees, no more.
  it('leaves the format out of the judge, as it leaves it unsent', async () => {
    await askAiChoice('pick one', ['yes', 'no'], {
      instructions: 'Pick the oddest one.',
      format: 'a haiku',
    });
    const judged = isTextSafe.mock.calls
      .filter(([, filter]) => filter === 'input_filter')
      .map(([text]) => text);
    expect(judged).toContain('Pick the oddest one.');
    expect(judged.join('\n')).not.toContain('haiku');
  });

  it('judges the question with the choices, and not the answer', async () => {
    await askAiChoice('is a whale a fish?', ['yes', 'no']);
    expect(isTextSafe).toHaveBeenCalledTimes(1);
    const [text, phase, , context] = isTextSafe.mock.calls[0];
    expect(text).toBe(generateText.mock.calls[0][0].prompt);
    expect(phase).toBe('input_filter');
    expect(context.clientType).toBe(AiChatClientTypes.SPRITELAB_ASK_AI);
  });

  it('lists a repeated choice once', async () => {
    await askAiChoice('pick one', ['no', 'no', 'yes']);
    expect(generateText.mock.calls[0][0].prompt).toBe(
      'Question: pick one\nAnswer choices:\n1. no\n2. yes'
    );
  });

  it('rejects an answer that is not one of the choices', async () => {
    generateText.mockResolvedValue({output: {answer: '3'}});
    await expect(askAiChoice('hello', ['yes', 'no'])).rejects.toThrow(
      'other than a choice'
    );
    expect(Observability.metrics.count).toHaveBeenCalledWith(
      'spritelab-lab2.ask_ai_choice',
      1,
      {result: 'error'}
    );
  });

  it('answers with a lone choice without asking the model', async () => {
    await expect(askAiChoice('pick one', ['yes', 'yes'])).resolves.toBe('yes');
    expect(generateText).not.toHaveBeenCalled();
  });

  // Memory stores this exchange and sends it as unjudged history later.
  it('judges the question behind a lone choice', async () => {
    await askAiChoice('pick one', ['yes', 'yes']);
    expect(isTextSafe.mock.calls[0].slice(0, 2)).toEqual([
      choiceQuestion('pick one', ['yes']),
      'input_filter',
    ]);
  });

  it('refuses a lone choice whose question is flagged', async () => {
    isTextSafe.mockResolvedValue(false);
    await expect(askAiChoice('pick one', ['yes', 'yes'])).rejects.toThrow(
      AskAiError
    );
  });
});

describe('isAskAiEnabled', () => {
  it('is on unless DCDO says false', () => {
    DCDO.get.mockReturnValue(undefined);
    expect(isAskAiEnabled()).toBe(true);
    DCDO.get.mockReturnValue(false);
    expect(isAskAiEnabled()).toBe(false);
  });
});

describe('askAiRefusal', () => {
  const student = {userType: 'student', spritelabAskAiRefusal: null};

  it('allows a user the server does not refuse', () => {
    expect(askAiRefusal(student)).toBeNull();
  });

  it('tells a teacher without AI access something other than a student', () => {
    const noAccess = {
      ...student,
      spritelabAskAiRefusal: SpritelabAskAiRefusals.NO_ACCESS,
    };
    const teacherMessage = askAiRefusal({...noAccess, userType: 'teacher'});
    expect(teacherMessage).toEqual(expect.any(String));
    expect(teacherMessage).not.toBe(askAiRefusal(noAccess));
  });
});

describe('cleanAnswer', () => {
  it('strips markup a speech bubble would read aloud', () => {
    expect(cleanAnswer('**Hi** there\n- one `two`')).toBe('Hi there one two');
  });
});
