import {act, renderHook} from '@testing-library/react-hooks';

import {
  EMPTY_PROGRESS,
  isComplete,
  latestValidation,
  Progress,
  questionIndexToResume,
  stepIdToResume,
  StepAnswers,
  StepProgress,
  stepsCompleteShare,
  totalTimeSpent,
  useProgress,
  continueUnlockReason,
  skippedAttempts,
  validationAllowsContinue,
  studentWorkSteps,
  visibleSteps,
  workAttempts,
} from '@cdo/apps/adaptive/progress';
import {ProgressStore} from '@cdo/apps/adaptive/progress/progressStore';
import {usePathwayStatus} from '@cdo/apps/adaptive/progress/usePathwayStatus';
import {computeEvidence} from '@cdo/apps/adaptive/routing/evidence';
import {routeStatusMap} from '@cdo/apps/adaptive/routing/route';
import {
  Checkpoint,
  MultipleChoiceDiagnosticQuestion,
  Pathway,
  QuestionsStep,
  Step,
} from '@cdo/apps/adaptive/types';
import {TestResults} from '@cdo/apps/constants';

const mockLogError = jest.fn();
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => ({
        logError: mockLogError,
        incrementCounter: jest.fn(),
      }),
    }),
  },
}));

const panels = (id: string): Step => ({
  id,
  title: id,
  kind: 'panels',
  panels: [{key: `${id}-1`, imageUrl: 'x.png', text: id}],
});

const checkpoint = (
  id: string,
  requires?: string[],
  steps: Step[] = [panels(`${id}-step`)]
): Checkpoint => ({id, title: id, description: id, requires, steps});

// Marks each checkpoint's single step complete or started.
const progressOf = (completed: string[], started: string[]): Progress => ({
  steps: {
    ...Object.fromEntries(
      started.map(id => [`${id}-step`, {status: 'started', timeSpent: 0}])
    ),
    ...Object.fromEntries(
      completed.map(id => [`${id}-step`, {status: 'complete', timeSpent: 0}])
    ),
  },
});

const pathway = {
  checkpoints: [
    checkpoint('intro'),
    checkpoint('a', ['intro']),
    checkpoint('b', ['intro', 'a']),
  ],
} as Pathway;

const statusMapOf = (p: Pathway, progress: Progress) =>
  routeStatusMap(p, progress, computeEvidence(p, progress));

describe('routeStatusMap without evidence', () => {
  const status = (index: number, progress: Progress) =>
    statusMapOf(pathway, progress)[pathway.checkpoints[index].id];

  it('is available with no requires, locked until requires are complete', () => {
    const progress = progressOf([], []);
    expect(status(0, progress)).toBe('available');
    expect(status(1, progress)).toBe('locked');
  });

  it('needs every required checkpoint, not just one', () => {
    const progress = progressOf(['intro'], []);
    expect(status(1, progress)).toBe('available');
    expect(status(2, progress)).toBe('locked');
  });

  it('reports in progress once started and complete over everything else', () => {
    const progress = progressOf(['intro'], ['a', 'intro']);
    expect(status(1, progress)).toBe('inProgress');
    expect(status(0, progress)).toBe('complete');
  });

  it('is started by any step and complete only with its last step', () => {
    const level: Step = {id: 'try', title: 'Try', kind: 'level', level: 'x'};
    const multi = checkpoint('multi', undefined, [panels('one'), level]);
    const twoStep = {checkpoints: [multi]} as Pathway;
    const statusOf = (steps: Progress['steps']) =>
      statusMapOf(twoStep, {steps}).multi;

    expect(statusOf({one: {status: 'complete', timeSpent: 3}})).toBe(
      'inProgress'
    );
    expect(statusOf({try: {status: 'complete', timeSpent: 3}})).toBe(
      'complete'
    );
  });

  it('is not started by a step that holds only generated instructions', () => {
    const generatedInstructions = {instructions: 'Hi', inputsHash: 'ab'};
    const progress = {
      steps: {'intro-step': {timeSpent: 0, generatedInstructions}},
    };
    expect(statusMapOf(pathway, progress).intro).toBe('available');
  });
});

describe('totalTimeSpent', () => {
  it('sums the time on every step', () => {
    expect(totalTimeSpent(EMPTY_PROGRESS)).toBe(0);
    expect(
      totalTimeSpent({
        steps: {
          a: {timeSpent: 90, status: 'complete'},
          b: {timeSpent: 30, status: 'started'},
        },
      })
    ).toBe(120);
  });
});

describe('stepIdToResume', () => {
  const level: Step = {id: 'try', title: 'Try', kind: 'level', level: 'x'};
  const multi = checkpoint('multi', undefined, [
    panels('one'),
    panels('two'),
    level,
  ]);

  const resume = (steps: Progress['steps']) => stepIdToResume(multi, {steps});

  it('returns the first step when none are complete', () => {
    expect(resume({})).toBe('one');
    expect(resume({one: {status: 'started', timeSpent: 0}})).toBe('one');
  });

  it('returns the first incomplete step', () => {
    expect(resume({one: {status: 'complete', timeSpent: 1}})).toBe('two');
    expect(
      resume({
        one: {status: 'complete', timeSpent: 1},
        two: {status: 'complete', timeSpent: 2},
      })
    ).toBe('try');
  });

  it('returns undefined when all steps are complete', () => {
    expect(
      resume({
        one: {status: 'complete', timeSpent: 1},
        two: {status: 'complete', timeSpent: 2},
        try: {status: 'complete', timeSpent: 3},
      })
    ).toBeUndefined();
  });

  it('returns a started step as the next step to complete', () => {
    expect(
      resume({
        one: {status: 'complete', timeSpent: 1},
        two: {status: 'started', timeSpent: 0},
      })
    ).toBe('two');
  });
});

describe('questionIndexToResume', () => {
  const choice = (
    id: number,
    correctChoiceId?: string
  ): MultipleChoiceDiagnosticQuestion => ({
    id,
    type: 'MultipleChoiceQuestion',
    questionName: `q${id}`,
    questionTitle: `Question ${id}`,
    choices: [
      {id: 'a', text: 'A'},
      {id: 'b', text: 'B'},
    ],
    correctChoiceId,
  });
  const questionsStep = (
    questions: QuestionsStep['questions']
  ): QuestionsStep => ({
    id: 'quiz',
    title: 'Quiz',
    kind: 'questions',
    questions,
  });
  const fourQuestions = questionsStep([
    choice(1),
    choice(2, 'a'),
    {id: 3, type: 'freeResponse', text: 'Why?'},
    choice(4),
  ]);
  const resume = (
    answers: StepAnswers,
    status: StepProgress['status'] = 'started',
    step = fourQuestions
  ) => questionIndexToResume(step, {status, timeSpent: 0, answers});

  it('starts at the first question with no progress', () => {
    expect(questionIndexToResume(fourQuestions, undefined)).toBe(0);
    expect(resume({})).toBe(0);
  });

  it('resumes at the first question with no answer', () => {
    expect(
      resume({
        1: [{answerId: 'b'}],
        2: [{answerId: 'a', isCorrect: true}],
      })
    ).toBe(2);
  });

  it('stays on a graded question whose latest answer is wrong', () => {
    expect(
      resume({
        1: [{answerId: 'a'}],
        2: [
          {answerId: 'a', isCorrect: true},
          {answerId: 'b', isCorrect: false},
        ],
      })
    ).toBe(1);
  });

  it('passes a graded question once its latest answer is right', () => {
    expect(
      resume({
        1: [{answerId: 'a'}],
        2: [
          {answerId: 'b', isCorrect: false},
          {answerId: 'a', isCorrect: true},
        ],
      })
    ).toBe(2);
  });

  it('stays on the last question when all are answered but the step is not complete', () => {
    expect(
      resume({
        1: [{answerId: 'a'}],
        2: [{answerId: 'a', isCorrect: true}],
        3: [{answerId: '', text: 'Because'}],
        4: [{answerId: 'b'}],
      })
    ).toBe(3);
  });

  it('starts a complete step over at the first question', () => {
    expect(resume({1: [{answerId: 'a'}]}, 'complete')).toBe(0);
  });

  it('follows the current questions when they have changed', () => {
    const changed = questionsStep([choice(5), choice(1), choice(4)]);
    expect(
      resume({1: [{answerId: 'a'}], 9: [{answerId: 'a'}]}, 'started', changed)
    ).toBe(0);
    expect(
      resume({5: [{answerId: 'a'}], 1: [{answerId: 'a'}]}, 'started', changed)
    ).toBe(2);
  });
});

describe('validationAllowsContinue', () => {
  const attempt = (pass: boolean) => ({
    at: '2026-01-01T00:00:00Z',
    pass,
    evidenceLevel: 0,
    reason: '',
  });
  const entry = (...passes: boolean[]) => ({
    timeSpent: 0,
    validationHistory: passes.map(attempt),
  });

  it('holds before any check', () => {
    expect(validationAllowsContinue(undefined)).toBe(false);
    expect(validationAllowsContinue({timeSpent: 0})).toBe(false);
  });

  it('opens once any check passes, even if a later one fails', () => {
    expect(validationAllowsContinue(entry(false, true))).toBe(true);
    expect(validationAllowsContinue(entry(true, false))).toBe(true);
  });

  it('holds after fewer than three failed checks', () => {
    expect(validationAllowsContinue(entry(false, false))).toBe(false);
  });

  it('opens after three failed checks', () => {
    expect(validationAllowsContinue(entry(false, false, false))).toBe(true);
  });

  it('opens on a chat entry, naming its pass reason', () => {
    const chat = {
      at: '2026-01-01T00:00:00Z',
      pass: true,
      evidenceLevel: 0,
      reason: '',
      skipReason: 'limitReached' as const,
      replies: 8,
    };
    expect(
      continueUnlockReason({timeSpent: 0, validationHistory: [chat]})
    ).toBe('limitReached');
    expect(
      continueUnlockReason({
        timeSpent: 0,
        validationHistory: [
          {...chat, skipReason: 'effortDemonstrated', replies: 4},
        ],
      })
    ).toBe('effortDemonstrated');
  });

  it('counts only work toward the three failures, and names work before chat', () => {
    const chat = {
      at: '',
      pass: true,
      evidenceLevel: 0,
      reason: '',
      skipReason: 'limitReached' as const,
      replies: 8,
    };
    const failedTwice = entry(false, false);
    expect(continueUnlockReason(undefined)).toBeUndefined();
    expect(continueUnlockReason(failedTwice)).toBeUndefined();
    expect(
      continueUnlockReason({
        ...entry(true),
        validationHistory: [chat, ...entry(true).validationHistory],
      })
    ).toBe('validationPassed');
    expect(
      continueUnlockReason({
        ...entry(false, false, false),
        validationHistory: [
          ...entry(false, false, false).validationHistory,
          chat,
        ],
      })
    ).toBe('failedValidations');
  });
});

describe('workAttempts, skippedAttempts and latestValidation', () => {
  const work = {at: '1', pass: false, evidenceLevel: 1, reason: 'Not quite!'};
  const old = {at: '0', pass: false, evidenceLevel: 0, reason: 'Old.'};
  const chat = {
    at: '2',
    pass: true,
    evidenceLevel: 0,
    reason: 'Go on.',
    skipReason: 'limitReached' as const,
    replies: 8,
  };
  const entry = {timeSpent: 0, validationHistory: [old, work, chat]};

  it('reads an entry with no pass reason as work, and keeps the kinds apart', () => {
    expect(workAttempts(entry)).toEqual([old, work]);
    expect(skippedAttempts(entry)).toEqual([chat]);
    expect(workAttempts(undefined)).toEqual([]);
  });

  it('takes the latest check of work, never a chat check', () => {
    expect(latestValidation(entry)).toBe(work);
    expect(
      latestValidation({timeSpent: 0, validationHistory: [chat]})
    ).toBeUndefined();
  });
});

describe('studentWorkSteps', () => {
  const level = (id: string) =>
    ({id, title: id, kind: 'level', level: id} as Step);
  const video = (id: string) =>
    ({id, title: id, kind: 'video', videoKey: id} as unknown as Step);
  const ids = (cp: Checkpoint) =>
    studentWorkSteps(cp, EMPTY_PROGRESS).map(s => s.id);

  it('drops panels and videos, keeping the steps with student work', () => {
    const cp = checkpoint('mixed', undefined, [
      panels('read'),
      video('watch'),
      level('try'),
    ]);
    expect(ids(cp)).toEqual(['try']);
  });

  it('keeps every step of a checkpoint with no student work', () => {
    const cp = checkpoint('reading', undefined, [panels('a'), panels('b')]);
    expect(ids(cp)).toEqual(['a', 'b']);
  });
});

describe('visibleSteps', () => {
  const ask: Step = {
    id: 'ask',
    title: 'Ask',
    kind: 'questions',
    questions: [
      {
        id: 1,
        type: 'MultipleChoiceQuestion',
        questionName: 'ask',
        questionTitle: 'Which?',
        choices: [
          {id: 'a', text: 'A'},
          {id: 'b', text: 'B'},
        ],
        allowOther: {},
      },
    ],
  };
  const branch = (id: string, choiceId: string): Step => ({
    ...panels(id),
    showIf: {stepId: 'ask', questionId: 1, choiceId},
  });
  const cp = checkpoint('branchy', undefined, [
    ask,
    branch('if-a', 'a'),
    branch('if-b', 'b'),
    branch('if-other', 'other'),
    panels('after'),
  ]);
  const answered = (...answers: {answerId: string; text?: string}[]) => ({
    steps: {ask: {timeSpent: 0, answers: {1: answers}}},
  });
  const ids = (progress: Progress) => visibleSteps(cp, progress).map(s => s.id);

  it('hides every branch until its question is answered', () => {
    expect(ids(EMPTY_PROGRESS)).toEqual(['ask', 'after']);
  });

  it('shows the branch of the latest answer, typed answers included', () => {
    expect(ids(answered({answerId: 'a'}))).toEqual(['ask', 'if-a', 'after']);
    expect(ids(answered({answerId: 'a'}, {answerId: 'b'}))).toEqual([
      'ask',
      'if-b',
      'after',
    ]);
    expect(ids(answered({answerId: 'other', text: 'C'}))).toEqual([
      'ask',
      'if-other',
      'after',
    ]);
  });

  it('resumes and completes over visible steps only', () => {
    const done = {status: 'complete' as const, timeSpent: 1};
    expect(
      stepIdToResume(cp, {
        steps: {
          ...answered({answerId: 'b'}).steps,
          ask: {...done, answers: {1: [{answerId: 'b'}]}},
        },
      })
    ).toBe('if-b');
    const last = checkpoint('tail', undefined, [ask, branch('if-a', 'a')]);
    expect(isComplete(last, {steps: {ask: done}})).toBe(true);
    expect(
      isComplete(last, {
        steps: {ask: {...done, answers: {1: [{answerId: 'a'}]}}},
      })
    ).toBe(false);
  });
});

describe('routeStatusMap from progress', () => {
  it('skips a demonstrated skippable checkpoint and un-skips it once started', () => {
    const routed = {
      checkpoints: [
        checkpoint('intro', undefined, [
          {
            id: 'check',
            title: 'Check',
            kind: 'questions',
            questions: [
              {
                id: 1,
                type: 'MultipleChoiceQuestion',
                questionName: 'q1',
                questionTitle: 'Q1',
                choices: [
                  {id: 'a', text: 'A'},
                  {id: 'b', text: 'B'},
                ],
                measures: {skillId: 'build', evidenceLevels: {a: 0, b: 1}},
              },
            ],
          } as unknown as Step,
        ]),
        {...checkpoint('a', ['intro']), skillIds: ['build'], skippable: true},
        checkpoint('b', ['a']),
      ],
    } as unknown as Pathway;
    const answered: Progress = {
      steps: {
        check: {
          status: 'complete',
          timeSpent: 1,
          answers: {1: [{answerId: 'b'}]},
        },
      },
    };
    expect(statusMapOf(routed, answered)).toEqual({
      intro: 'complete',
      a: 'skipped',
      b: 'available',
    });
    const reopened: Progress = {
      steps: {...answered.steps, 'a-step': {status: 'started', timeSpent: 0}},
    };
    expect(statusMapOf(routed, reopened).a).toBe('inProgress');
  });

  it("skips a demonstrated skippable checkpoint once a project step's check shows the skill", () => {
    const routed = {
      checkpoints: [
        checkpoint('intro', undefined, [
          {
            id: 'build-page',
            title: 'Build',
            kind: 'level',
            level: 'x',
            project: true,
            validation: {
              condition: 'Adds a heading.',
              measures: {skillId: 'build'},
            },
          } as unknown as Step,
        ]),
        {
          ...checkpoint('a', ['intro']),
          skillIds: ['build'],
          skippable: true,
          targetEvidenceLevels: {build: 2},
        },
      ],
    } as unknown as Pathway;
    const checkedAt2: Progress = {
      steps: {
        'build-page': {
          status: 'complete',
          timeSpent: 1,
          validationHistory: [
            {
              at: '2026-10-22T10:00:00Z',
              pass: true,
              evidenceLevel: 2,
              reason: 'Done.',
            },
          ],
        },
      },
    };
    expect(statusMapOf(routed, checkedAt2).a).toBe('skipped');
  });

  it('maps every checkpoint id to its status', () => {
    expect(statusMapOf(pathway, progressOf(['intro', 'a'], []))).toEqual({
      intro: 'complete',
      a: 'complete',
      b: 'available',
    });
  });
});

describe('useProgress', () => {
  const sandbox: Step = {
    id: 'try',
    title: 'Try',
    kind: 'level',
    level: 'sandbox',
    levelProperties: {id: 42, appName: 'weblab2'},
  } as Step;
  const project: Step = {...sandbox, id: 'project'} as Step;
  const quiz: Step = {
    id: 'quiz',
    title: 'Quiz',
    kind: 'questions',
    questions: [],
  } as unknown as Step;
  const read = panels('read');
  const hookPathway = {
    checkpoints: [
      checkpoint('intro', undefined, [read, sandbox]),
      checkpoint('basics', ['intro'], [quiz]),
    ],
  } as Pathway;
  const key = {scriptId: 3, levelId: 5};

  const fakeStore = (loaded: Progress = EMPTY_PROGRESS) => {
    const store = {
      load: jest.fn().mockResolvedValue(loaded),
      saveStep: jest.fn().mockResolvedValue(undefined),
      saveInstructions: jest.fn().mockResolvedValue(undefined),
      saveValidation: jest.fn().mockResolvedValue(undefined),
    };
    return store as typeof store & ProgressStore;
  };

  const renderProgress = async (
    store: ProgressStore,
    reportLevelStep = jest.fn().mockResolvedValue(undefined)
  ) => {
    const hook = renderHook(() =>
      useProgress(hookPathway, key, {store, reportLevelStep})
    );
    await hook.waitForNextUpdate();
    return {...hook, reportLevelStep};
  };

  beforeEach(() => mockLogError.mockReset());

  it('loads from the store before reporting statuses', async () => {
    const store = fakeStore(progressOf([], []));
    store.load.mockResolvedValue({
      steps: {try: {status: 'complete', timeSpent: 9}},
    });
    const {result, waitForNextUpdate} = renderHook(() =>
      useProgress(hookPathway, key, {store})
    );
    expect(result.current.isLoading).toBe(true);
    await waitForNextUpdate();
    expect(result.current.statusMap).toEqual({
      intro: 'complete',
      basics: 'available',
    });
    expect(store.load).toHaveBeenCalledWith(key, undefined);
  });

  it('shows no progress and logs when the load fails', async () => {
    const store = fakeStore();
    store.load.mockRejectedValue(new Error('down'));
    const {result} = await renderProgress(store);
    expect(result.current.progress).toEqual(EMPTY_PROGRESS);
    expect(mockLogError).toHaveBeenCalled();
  });

  it('saves non-level steps to the store and updates state at once', async () => {
    const store = fakeStore();
    const {result, reportLevelStep} = await renderProgress(store);

    act(() => result.current.startStep(read));
    expect(result.current.statusMap.intro).toBe('inProgress');
    act(() => result.current.completeStep(read, 1500));

    expect(store.saveStep.mock.calls).toEqual([
      [key, 'read', {started: true}],
      [key, 'read', {completed: true, timeSinceLastSave: 1500}],
    ]);
    expect(result.current.progress?.steps.read).toEqual({
      status: 'complete',
      timeSpent: 2,
    });
    expect(reportLevelStep).not.toHaveBeenCalled();
  });

  it('reports level steps on their level', async () => {
    const store = fakeStore();
    const {result, reportLevelStep} = await renderProgress(store);

    act(() => result.current.startStep(sandbox));
    act(() => result.current.leaveStep(sandbox, 2000));
    act(() => result.current.completeStep(sandbox, 500));

    expect(reportLevelStep.mock.calls).toEqual([
      [42, 'weblab2', TestResults.LEVEL_STARTED, 0],
      [42, 'weblab2', TestResults.LEVEL_STARTED, 2000],
      [42, 'weblab2', TestResults.ALL_PASS, 500],
    ]);
    expect(store.saveStep).not.toHaveBeenCalled();
    expect(result.current.statusMap.intro).toBe('complete');
    expect(result.current.progress?.steps.try.timeSpent).toBe(3);
  });

  it("keeps the project screen's time on its level, never a start or a pass", async () => {
    const store = fakeStore();
    const {result, reportLevelStep} = await renderProgress(store);

    act(() => result.current.startStep(project));
    act(() => result.current.leaveStep(project, 2000));
    act(() => result.current.completeStep(project, 500));

    expect(reportLevelStep.mock.calls).toEqual([
      [42, 'weblab2', TestResults.LEVEL_STARTED, 2000],
      [42, 'weblab2', TestResults.LEVEL_STARTED, 500],
    ]);
    expect(store.saveStep).not.toHaveBeenCalled();
    expect(result.current.progress?.steps.project).toEqual({
      status: 'started',
      timeSpent: 3,
    });
  });

  it('logs a failed level report', async () => {
    const {result, reportLevelStep} = await renderProgress(fakeStore());
    reportLevelStep.mockRejectedValue(new Error('403'));

    await act(async () => result.current.completeStep(sandbox, 0));

    expect(mockLogError).toHaveBeenCalled();
  });

  it('keeps answers per question and marks the step submitted', async () => {
    const store = fakeStore();
    const {result} = await renderProgress(store);
    const wrong = {answerId: 'a', isCorrect: false};
    const right = {answerId: 'b', isCorrect: true};

    act(() => {
      result.current.saveAnswers(quiz, 1, [wrong], 1000);
      result.current.saveAnswers(quiz, 2, [right], 0);
    });
    act(() => result.current.saveAnswers(quiz, 1, [wrong, right], 0));

    expect(result.current.progress?.steps.quiz).toEqual({
      status: 'started',
      submitted: true,
      timeSpent: 1,
      answers: {1: [wrong, right], 2: [right]},
    });
    expect(store.saveStep).toHaveBeenLastCalledWith(key, 'quiz', {
      answers: {questionId: 1, list: [wrong, right]},
      timeSinceLastSave: 0,
    });
  });

  it('saves generated instructions with the step without starting it', async () => {
    const store = fakeStore();
    const {result} = await renderProgress(store);
    const generatedInstructions = {instructions: 'Hi', inputsHash: 'ab'};

    act(() =>
      result.current.saveGeneratedInstructions('try', generatedInstructions)
    );

    expect(result.current.progress?.steps.try.generatedInstructions).toEqual(
      generatedInstructions
    );
    expect(result.current.statusMap.intro).toBe('available');
    expect(store.saveInstructions).toHaveBeenCalledWith(
      key,
      'try',
      generatedInstructions
    );
  });

  it('appends a validation attempt, dated, without starting the step', async () => {
    const store = fakeStore();
    const {result, reportLevelStep} = await renderProgress(store);
    const attempt = {pass: false, evidenceLevel: 1, reason: 'Not yet.'};

    act(() => result.current.recordValidation(sandbox, attempt));
    act(() =>
      result.current.recordValidation(sandbox, {...attempt, pass: true})
    );

    const history = result.current.progress?.steps.try.validationHistory;
    expect(history).toHaveLength(2);
    expect(history?.[0]).toMatchObject(attempt);
    expect(latestValidation(result.current.progress?.steps.try)?.pass).toBe(
      true
    );
    expect(typeof history?.[1].at).toBe('string');
    expect(result.current.statusMap.intro).toBe('available');
    expect(store.saveValidation).toHaveBeenLastCalledWith(key, 'try', {
      ...attempt,
      pass: true,
    });
    expect(reportLevelStep).not.toHaveBeenCalled();
  });

  it("loads a viewed student's progress and leaves it as loaded, on the page and the server", async () => {
    const store = fakeStore();
    const reportLevelStep = jest.fn().mockResolvedValue(undefined);
    const {result, waitForNextUpdate} = renderHook(() =>
      useProgress(hookPathway, key, {store, reportLevelStep, viewAsUserId: 77})
    );
    await waitForNextUpdate();
    expect(store.load).toHaveBeenCalledWith(key, 77);
    expect(result.current.isViewingStudent).toBe(true);
    expect(result.current.isReadonly).toBe(true);
    const loaded = result.current.progress;
    const statusMap = result.current.statusMap;

    act(() => {
      result.current.startStep(read);
      result.current.completeStep(read, 1000);
      result.current.startStep(sandbox);
      result.current.completeStep(sandbox, 1000);
      result.current.saveAnswers(quiz, 1, [{answerId: 'a'}], 0);
      result.current.saveGeneratedInstructions('try', {
        instructions: 'Hi',
        inputsHash: 'ab',
      });
      result.current.recordValidation(sandbox, {
        pass: true,
        evidenceLevel: 1,
        reason: 'Yes.',
      });
    });

    expect(result.current.progress).toBe(loaded);
    expect(result.current.statusMap).toEqual(statusMap);
    expect(result.current.statusMap.intro).not.toBe('complete');
    expect(store.saveStep).not.toHaveBeenCalled();
    expect(store.saveInstructions).not.toHaveBeenCalled();
    expect(store.saveValidation).not.toHaveBeenCalled();
    expect(reportLevelStep).not.toHaveBeenCalled();
  });

  it('loads again when the teacher picks another student', async () => {
    const store = fakeStore();
    const {rerender, waitForNextUpdate} = renderHook(
      ({viewAsUserId}: {viewAsUserId: number | null}) =>
        useProgress(hookPathway, key, {store, viewAsUserId}),
      {initialProps: {viewAsUserId: 77}}
    );
    await waitForNextUpdate();
    rerender({viewAsUserId: 78});
    await waitForNextUpdate();

    expect(store.load.mock.calls).toEqual([
      [key, 77],
      [key, 78],
    ]);
  });

  it('restores loaded generated instructions', async () => {
    const generatedInstructions = {instructions: 'Hi', inputsHash: 'ab'};
    const store = fakeStore({
      steps: {project: {timeSpent: 0, generatedInstructions}},
    });
    const {result} = await renderProgress(store);

    expect(
      result.current.progress?.steps.project.generatedInstructions
    ).toEqual(generatedInstructions);
  });
});

describe('usePathwayStatus', () => {
  it('reads undefined progress as empty', () => {
    const {result} = renderHook(() => usePathwayStatus(pathway, undefined));

    expect(result.current.statusMap).toEqual(
      statusMapOf(pathway, EMPTY_PROGRESS)
    );
  });

  it('routes the progress it is given', () => {
    const progress = progressOf(['intro'], ['a']);
    const {result} = renderHook(() => usePathwayStatus(pathway, progress));

    expect(result.current.statusMap).toEqual(statusMapOf(pathway, progress));
  });
});

describe('stepsCompleteShare', () => {
  const checkpoint = {
    id: 'c',
    steps: [
      {id: 'a', kind: 'markdown'},
      {id: 'b', kind: 'markdown'},
      {
        id: 'only-if',
        kind: 'markdown',
        showIf: {stepId: 'a', questionId: 1, choiceId: 'x'},
      },
      {id: 'd', kind: 'markdown'},
    ],
  } as never;

  it('is the complete share of the visible steps', () => {
    expect(stepsCompleteShare(checkpoint, {steps: {}})).toBe(0);
    expect(
      stepsCompleteShare(checkpoint, {
        steps: {a: {timeSpent: 0, status: 'complete'}},
      })
    ).toBeCloseTo(1 / 3);
    expect(
      stepsCompleteShare(checkpoint, {
        steps: {
          a: {timeSpent: 0, status: 'complete'},
          b: {timeSpent: 0, status: 'started'},
          d: {timeSpent: 0, status: 'complete'},
        },
      })
    ).toBeCloseTo(2 / 3);
  });

  it('counts a conditional step once its choice shows it', () => {
    expect(
      stepsCompleteShare(checkpoint, {
        steps: {
          a: {
            timeSpent: 0,
            status: 'complete',
            answers: {1: [{answerId: 'x'}]},
          },
        },
      })
    ).toBeCloseTo(1 / 4);
  });

  it('is 0 for a checkpoint with no visible steps', () => {
    expect(stepsCompleteShare({id: 'e', steps: []} as never, {steps: {}})).toBe(
      0
    );
  });
});
