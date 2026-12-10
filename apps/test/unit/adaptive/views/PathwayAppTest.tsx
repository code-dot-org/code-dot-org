import {act, cleanup, render, screen} from '@testing-library/react';
import React from 'react';

import {EMPTY_PROGRESS, Progress} from '@cdo/apps/adaptive/progress';
import {Pathway} from '@cdo/apps/adaptive/types';
import PathwayApp from '@cdo/apps/adaptive/views/PathwayApp';
import {dismissedKey} from '@cdo/apps/adaptive/views/useDismissed';
import {LevelProperties} from '@cdo/apps/lab2/types';

jest.mock('@cdo/apps/adaptive/views/MapScreen', () => ({
  __esModule: true,
  default: ({
    onStart,
    focusId,
  }: {
    onStart: (id: string) => void;
    focusId?: string;
  }) => (
    <>
      <button type="button" onClick={() => onStart('intro')}>
        start intro
      </button>
      <button type="button" onClick={() => onStart('multi')}>
        start multi
      </button>
      <span>map screen{focusId ? ` focused on ${focusId}` : ''}</span>
    </>
  ),
}));
jest.mock('@cdo/apps/adaptive/views/AdaptiveHeader', () => ({
  __esModule: true,
  default: ({
    title,
    onFinish,
    finishDisabledReason,
    finishCallout,
  }: {
    title: string;
    onFinish?: () => void;
    finishDisabledReason?: string;
    finishCallout?: {title: string; body: string; onDismiss: () => void};
  }) => (
    <div>
      header: {title}
      {onFinish && (
        <button
          type="button"
          onClick={onFinish}
          disabled={!!finishDisabledReason}
          title={finishDisabledReason}
        >
          I'm finished!
        </button>
      )}
      {finishCallout && (
        <div>
          finish callout: {finishCallout.title}
          <button type="button" onClick={finishCallout.onDismiss}>
            dismiss finish callout
          </button>
        </div>
      )}
    </div>
  ),
}));
jest.mock('@cdo/apps/dcdo', () => ({
  __esModule: true,
  default: {get: (_key: string, fallback: unknown) => mockDcdoGet(fallback)},
}));
const mockDcdoGet = jest.fn((fallback: unknown) => fallback);
jest.mock('@cdo/apps/adaptive/views/AdaptiveTabBar', () => ({
  __esModule: true,
  default: ({
    activeTab,
    onTabChange,
    projectName,
    skills,
    timeSpentSeconds,
  }: {
    activeTab: string;
    onTabChange: (tab: string) => void;
    projectName?: string;
    skills?: unknown[];
    timeSpentSeconds?: number;
  }) => (
    <div>
      tabs: {activeTab}
      {projectName && <span>tab project: {projectName}</span>}
      {skills !== undefined && (
        <span>
          tab stats: {skills.length} skills, {timeSpentSeconds}s
        </span>
      )}
      <button type="button" onClick={() => onTabChange('project')}>
        My project tab
      </button>
      <button type="button" onClick={() => onTabChange('map')}>
        Practice skills tab
      </button>
    </div>
  ),
}));
jest.mock('@cdo/apps/adaptive/views/steps/StepPlayer', () => ({
  __esModule: true,
  // Finishing completes the last step first, as the real player does.
  default: ({
    checkpoint,
    initialStepId,
    onStartStep,
    onCompleteStep,
    onExit,
    onFinish,
    onFinishPathway,
    finishDisabledReason,
    activeTab,
    onTabChange,
    projectName,
  }: {
    checkpoint: {title: string; steps: unknown[]};
    initialStepId?: string;
    onStartStep: (step: unknown) => void;
    onCompleteStep: (step: unknown, timeMs: number) => void;
    onExit: () => void;
    onFinish: () => void;
    onFinishPathway?: () => void;
    finishDisabledReason?: string;
    activeTab?: string;
    onTabChange?: (tab: string) => void;
    projectName?: string;
  }) => (
    <div>
      playing {checkpoint.title}
      {initialStepId ? ` at ${initialStepId}` : ''}
      {activeTab && <span>step-tab: {activeTab}</span>}
      {projectName && <span>step project: {projectName}</span>}
      <button type="button" onClick={onExit}>
        exit
      </button>
      <button type="button" onClick={() => onStartStep(checkpoint.steps[0])}>
        start step
      </button>
      <button
        type="button"
        onClick={() => {
          onCompleteStep(checkpoint.steps[checkpoint.steps.length - 1], 0);
          onFinish();
        }}
      >
        finish
      </button>
      {onFinishPathway && (
        <button
          type="button"
          onClick={onFinishPathway}
          disabled={!!finishDisabledReason}
          title={finishDisabledReason}
        >
          finish pathway
        </button>
      )}
      {onTabChange && (
        <button type="button" onClick={() => onTabChange('map')}>
          step tab: map
        </button>
      )}
    </div>
  ),
}));
jest.mock('@cdo/apps/lab2/views/alerts/teacherViewingStudentProject', () => ({
  __esModule: true,
  default: ({
    getAlertText,
  }: {
    getAlertText: (name: string) => React.ReactElement;
  }) => <div role="alert">{getAlertText('Doug Funnie')}</div>,
}));
jest.mock('@cdo/apps/lab2/views/Loading', () => ({
  __esModule: true,
  default: () => <div>loading</div>,
}));
jest.mock('@cdo/apps/adaptive/views/FinalProjectCallout', () => ({
  __esModule: true,
  default: ({onDismiss}: {onDismiss: () => void}) => (
    <div>
      final project callout
      <button type="button" onClick={onDismiss}>
        dismiss callout
      </button>
    </div>
  ),
}));
const mockSetAiGatewayOptIn = jest.fn();
jest.mock('@cdo/apps/aichat/api/shouldUseAiGateway', () => ({
  setAiGatewayOptIn: (optIn: boolean) => mockSetAiGatewayOptIn(optIn),
}));
const mockAiEnabled = jest.fn(() => false);
const mockAiAvailable = jest.fn(() => false);
jest.mock('@cdo/apps/adaptive/ai/access', () => ({
  isAdaptiveAiEnabled: () => mockAiEnabled(),
  isAdaptiveAiAvailable: () => mockAiAvailable(),
}));
const mockFetchPromptTemplate = jest.fn();
jest.mock('@cdo/apps/adaptive/ai/langfuse/prompt', () => ({
  fetchPromptTemplate: (...args: unknown[]) => mockFetchPromptTemplate(...args),
}));
const mockDispatch = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockUseAppSelector = jest.fn<any, [any]>();
jest.mock('@cdo/apps/util/reduxHooks', () => ({
  ...jest.requireActual('@cdo/apps/util/reduxHooks'),
  useAppDispatch: () => mockDispatch,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  useAppSelector: (sel: any) => mockUseAppSelector(sel),
}));
jest.mock('@cdo/apps/lab2/progress/continueOrFinishLesson', () => ({
  __esModule: true,
  default: () => ({type: 'continueOrFinishLesson'}),
}));
jest.mock('@cdo/apps/code-studio/progressRedux', () => ({
  sendAdaptiveStepReport: jest.fn(),
  sendStartedReportIfNotStarted: (app: string) => ({startedReport: app}),
}));
const mockLoad = jest.fn<Promise<Progress>, []>();
jest.mock('@cdo/apps/adaptive/progress/progressStore', () => ({
  serverProgressStore: {
    load: () => mockLoad(),
    saveStep: jest.fn(),
    saveInstructions: jest.fn(),
  },
  recordProgressOk: jest.fn(),
  recordProgressFailure: jest.fn(),
}));

const step = (id: string) => ({
  id: `${id}-step`,
  title: id,
  kind: 'panels' as const,
  panels: [{key: `${id}-1`, imageUrl: 'x.png', text: id}],
});
const pathway: Pathway = {
  formatVersion: 4,
  id: 'p',
  title: 'Pathway',
  objective: 'Learn.',
  project: {templateLevel: 'tmpl', description: 'A site.'},
  skills: {},
  checkpoints: [
    {
      id: 'intro',
      title: 'Intro',
      description: 'Start here.',
      steps: [step('intro')],
    },
    {
      id: 'next',
      title: 'Next',
      description: 'Then this.',
      requires: ['intro'],
      steps: [step('next')],
    },
    {
      id: 'multi',
      title: 'Multi',
      description: 'Two steps.',
      steps: [step('multi-a'), step('multi-b')],
    },
  ],
};
const finish: Pathway['finish'] = {
  dialog: {title: 'Ready to Wrap Up?', body: 'Sure?'},
  checkpoint: {
    id: 'wrap-up',
    title: 'Wrap up',
    description: 'The end.',
    steps: [step('wrap-up')],
  },
};
const progressKey = {scriptId: 2, levelId: 3};

describe('PathwayApp', () => {
  const originalUrl = window.location.href;

  beforeEach(() => {
    mockDispatch.mockClear();
    mockSetAiGatewayOptIn.mockClear();
    mockDcdoGet.mockReset().mockImplementation(fallback => fallback);
    mockAiEnabled.mockReturnValue(false);
    mockAiAvailable.mockReturnValue(false);
    mockFetchPromptTemplate.mockReset();
    mockLoad.mockResolvedValue(EMPTY_PROGRESS);
    // No channel name; a signed-in student for the callouts' storage keys.
    mockUseAppSelector.mockImplementation(sel =>
      sel({
        lab: {channel: undefined},
        currentUser: {userId: 42},
        progress: {viewAsUserId: null},
      })
    );
    window.history.replaceState({}, '', '/');
    localStorage.clear();
  });

  afterEach(() => {
    window.history.replaceState({}, '', originalUrl);
  });

  const levelProperties = {
    id: 1,
    name: 'adaptive',
    appName: 'adaptive',
  } as unknown as LevelProperties;

  // Progress loads from a promise, so the first render settles after a tick.
  const renderSettled = async (content: Pathway = pathway) => {
    await act(async () => {
      render(
        <PathwayApp
          pathway={content}
          progressKey={progressKey}
          levelProperties={levelProperties}
        />
      );
    });
    await act(async () => {
      await Promise.resolve();
    });
  };

  it('auto-starts the first checkpoint at the first step when there is no progress', async () => {
    await renderSettled();

    expect(screen.getByText('playing Intro at intro-step')).toBeTruthy();
    expect(mockDispatch).toHaveBeenCalledWith({startedReport: 'adaptive'});
  });

  it('auto-starts even when the only entry holds generated instructions', async () => {
    mockLoad.mockResolvedValue({
      steps: {
        'intro-step': {
          timeSpent: 0,
          generatedInstructions: {instructions: 'Hi', inputsHash: 'ab'},
        },
      },
    });

    await renderSettled();

    expect(screen.getByText(/playing Intro/)).toBeTruthy();
  });

  it('routes the tutor through the gateway only while adaptive AI is on', async () => {
    mockAiEnabled.mockReturnValue(true);
    await renderSettled();
    expect(mockSetAiGatewayOptIn).toHaveBeenLastCalledWith(true);

    mockSetAiGatewayOptIn.mockClear();
    mockAiEnabled.mockReturnValue(false);
    await renderSettled();
    expect(mockSetAiGatewayOptIn).toHaveBeenLastCalledWith(false);
  });

  it('fetches the instructions template on mount only while adaptive AI is available', async () => {
    await renderSettled();
    expect(mockFetchPromptTemplate).not.toHaveBeenCalled();

    mockAiAvailable.mockReturnValue(true);
    await renderSettled();
    expect(mockFetchPromptTemplate).toHaveBeenCalledWith(
      'step-instructions',
      3
    );
  });

  it('fetches the project template on mount only for a pathway that builds a project', async () => {
    mockAiAvailable.mockReturnValue(true);
    await renderSettled();
    expect(mockFetchPromptTemplate).not.toHaveBeenCalledWith(
      'project-generation',
      3
    );

    const buildStep = {
      id: 'build',
      title: 'Build',
      kind: 'level' as const,
      level: 'build-level',
      project: true as const,
      projectPrompt: 'A one-page site.',
    };
    await renderSettled({
      ...pathway,
      checkpoints: [
        ...pathway.checkpoints,
        {
          id: 'build',
          title: 'Build',
          description: 'Build it.',
          steps: [buildStep],
        },
      ],
    });
    expect(mockFetchPromptTemplate).toHaveBeenCalledWith(
      'project-generation',
      3
    );
  });

  it('shows the map once anything has been started', async () => {
    mockLoad.mockResolvedValue({
      steps: {'intro-step': {status: 'started', timeSpent: 0}},
    });

    await renderSettled();

    expect(screen.getByText('map screen')).toBeTruthy();
  });

  it('resumes at the first incomplete step when opening an in-progress checkpoint', async () => {
    mockLoad.mockResolvedValue({
      steps: {
        'intro-step': {status: 'complete', timeSpent: 0},
        'multi-a-step': {status: 'complete', timeSpent: 0},
      },
    });

    await renderSettled();

    // Has progress → map shown first.
    expect(screen.getByText('map screen')).toBeTruthy();

    act(() => screen.getByText('start multi').click());

    expect(screen.getByText('playing Multi at multi-b-step')).toBeTruthy();
  });

  describe('URL parameters', () => {
    it('opens a URL-specified checkpoint even when there is existing progress', async () => {
      // intro complete → next is available (not locked).
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'complete', timeSpent: 0}},
      });
      window.history.replaceState({}, '', '?checkpoint=next');

      await renderSettled();

      // No step in URL → stepIdToResume picks the first incomplete step.
      expect(screen.getByText('playing Next at next-step')).toBeTruthy();
    });

    it('passes the URL step id to StepPlayer', async () => {
      window.history.replaceState({}, '', '?checkpoint=intro&step=intro-step');

      await renderSettled();

      expect(screen.getByText('playing Intro at intro-step')).toBeTruthy();
    });

    it('falls back to stepIdToResume when the URL step does not belong to the checkpoint', async () => {
      window.history.replaceState({}, '', '?checkpoint=intro&step=bogus-step');

      await renderSettled();

      // 'bogus-step' is not in intro's steps → stepIdToResume → first incomplete step.
      expect(screen.getByText('playing Intro at intro-step')).toBeTruthy();
    });

    it('falls back to stepIdToResume when a popstate URL step does not belong to the checkpoint', async () => {
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();

      window.history.replaceState({}, '', '?checkpoint=intro&step=bogus-step');
      act(() => window.dispatchEvent(new PopStateEvent('popstate')));

      // 'bogus-step' not in intro → stepIdToResume → 'intro-step' (started, not complete).
      expect(screen.getByText('playing Intro at intro-step')).toBeTruthy();
    });

    it('clears URL params when the user exits a checkpoint back to the map', async () => {
      window.history.replaceState({}, '', '?checkpoint=intro&step=intro-step');

      await renderSettled();
      act(() => screen.getByRole('button', {name: 'exit'}).click());

      expect(window.location.search).toBe('');
    });

    it('clears URL params when the user finishes a checkpoint', async () => {
      window.history.replaceState({}, '', '?checkpoint=intro&step=intro-step');

      await renderSettled();
      act(() => screen.getByRole('button', {name: 'finish'}).click());

      expect(window.location.search).toBe('');
    });

    it('uses progress resume rather than the URL step when a different checkpoint is opened', async () => {
      mockLoad.mockResolvedValue({
        steps: {'multi-a-step': {status: 'complete', timeSpent: 0}},
      });
      // URL targets intro; multi is a different checkpoint with progress.
      window.history.replaceState({}, '', '?checkpoint=intro&step=intro-step');

      await renderSettled();

      // Exit intro back to the map, then open multi.
      act(() => screen.getByRole('button', {name: 'exit'}).click());
      act(() => screen.getByText('start multi').click());

      // multi should resume at multi-b-step (from progress), not intro-step.
      expect(screen.getByText('playing Multi at multi-b-step')).toBeTruthy();
    });

    it('ignores a URL checkpoint that is locked and shows the map', async () => {
      // 'next' requires 'intro' to be complete; with no progress it is locked.
      window.history.replaceState({}, '', '?checkpoint=next&step=next-step');

      await renderSettled();

      expect(screen.getByText('map screen')).toBeTruthy();
      expect(window.location.search).toBe('');
    });

    it('ignores a popstate navigation to a locked checkpoint and stays on the map', async () => {
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();
      expect(screen.getByText('map screen')).toBeTruthy();

      // 'next' requires intro to be complete; started is not complete → locked.
      window.history.replaceState({}, '', '?checkpoint=next&step=next-step');
      act(() => window.dispatchEvent(new PopStateEvent('popstate')));

      expect(screen.getByText('map screen')).toBeTruthy();
      expect(window.location.search).toBe('');
    });

    describe('while a teacher views a student', () => {
      beforeEach(() =>
        mockUseAppSelector.mockImplementation(selector =>
          selector({
            progress: {viewAsUserId: 77},
            lab: {},
            currentUser: {userId: 1},
          })
        )
      );

      it('returns to the map instead of finishing the lesson', async () => {
        mockLoad.mockResolvedValue({
          steps: {'intro-step': {status: 'complete', timeSpent: 0}},
        });
        await renderSettled({...pathway, finish});

        act(() => screen.getByText("I'm finished!").click());
        act(() => screen.getByRole('button', {name: 'Finish'}).click());
        expect(screen.getByText('playing Wrap up')).toBeTruthy();
        act(() => screen.getByText('finish').click());

        expect(screen.getByText('map screen')).toBeTruthy();
        expect(mockDispatch).not.toHaveBeenCalledWith({
          type: 'continueOrFinishLesson',
        });
      });

      it('opens a URL checkpoint the student has not unlocked, with an alert that stays once a step starts', async () => {
        window.history.replaceState({}, '', '?checkpoint=next&step=next-step');

        await renderSettled();

        expect(screen.getByText(/playing Next/)).toBeTruthy();
        expect(screen.getByRole('alert').textContent).toBe(
          'Doug Funnie has not unlocked this checkpoint'
        );
        act(() => screen.getByText('start step').click());
        expect(screen.getByRole('alert')).toBeTruthy();
        expect(mockDispatch).not.toHaveBeenCalledWith({
          startedReport: 'adaptive',
        });
      });

      it('shows no alert on a checkpoint the student has unlocked', async () => {
        window.history.replaceState(
          {},
          '',
          '?checkpoint=intro&step=intro-step'
        );

        await renderSettled();

        expect(screen.getByText(/playing Intro/)).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
      });

      it('sends no started milestone when the teacher opens a checkpoint from the map', async () => {
        mockLoad.mockResolvedValue({
          steps: {'intro-step': {status: 'started', timeSpent: 0}},
        });
        await renderSettled();

        act(() => screen.getByText('start intro').click());

        expect(screen.getByText(/playing Intro/)).toBeTruthy();
        expect(mockDispatch).not.toHaveBeenCalledWith({
          startedReport: 'adaptive',
        });
      });
    });

    it('navigates back to the map when the browser fires popstate with no checkpoint', async () => {
      window.history.replaceState({}, '', '?checkpoint=intro&step=intro-step');
      await renderSettled();
      expect(screen.getByText(/playing Intro/)).toBeTruthy();

      // Simulate browser back to the map (no checkpoint param).
      window.history.replaceState({}, '', '/');
      act(() => window.dispatchEvent(new PopStateEvent('popstate')));

      expect(screen.getByText('map screen')).toBeTruthy();
    });

    it('navigates into a checkpoint when the browser fires popstate with a checkpoint param', async () => {
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();
      expect(screen.getByText('map screen')).toBeTruthy();

      // Simulate browser forward to intro at a specific step.
      window.history.replaceState({}, '', '?checkpoint=intro&step=intro-step');
      act(() => window.dispatchEvent(new PopStateEvent('popstate')));

      expect(screen.getByText('playing Intro at intro-step')).toBeTruthy();
    });
  });

  // A diagnostic whose one survey answer shows build at evidence level 1,
  // enough to skip the first-ring checkpoint, with the one past it open.
  const routing: Pathway = {
    ...pathway,
    skills: {
      build: {id: 'build', title: 'Build', description: 'Build.'},
    },
    checkpoints: [
      {
        id: 'intro',
        title: 'Intro',
        description: 'Start here.',
        routeAfterCompletion: true,
        steps: [
          {
            id: 'intro-check',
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
          },
        ],
      },
      {
        id: 'next',
        title: 'Next',
        description: 'Then this.',
        skillIds: ['build'],
        skippable: true,
        requires: ['intro'],
        steps: [step('next')],
      },
      {
        id: 'after',
        title: 'After',
        description: 'And this.',
        requires: ['next'],
        steps: [step('after')],
      },
    ],
  };

  it('shows the map focused past a skipped checkpoint when a routing checkpoint finishes', async () => {
    // Answers but no status, so the intro auto-opens and its finish routes.
    mockLoad.mockResolvedValue({
      steps: {
        'intro-check': {timeSpent: 1, answers: {1: [{answerId: 'b'}]}},
      },
    });
    await act(async () => {
      render(
        <PathwayApp
          pathway={routing}
          progressKey={progressKey}
          levelProperties={levelProperties}
        />
      );
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/playing Intro/)).toBeTruthy();

    await act(async () => {
      screen.getByText('finish').click();
    });

    expect(screen.getByText('map screen focused on after')).toBeTruthy();
  });

  it('returns to the map unfocused after a checkpoint that does not route', async () => {
    await act(async () => {
      render(
        <PathwayApp
          pathway={pathway}
          progressKey={progressKey}
          levelProperties={levelProperties}
        />
      );
    });
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      screen.getByText('finish').click();
    });

    expect(screen.getByText('map screen')).toBeTruthy();
  });

  it("finishes the level at once from I'm finished when the pathway has no finish block", async () => {
    mockLoad.mockResolvedValue({
      steps: {'intro-step': {status: 'started', timeSpent: 0}},
    });
    await renderSettled();
    expect(screen.getByText('header: Skill Map: Pathway')).toBeTruthy();

    act(() => screen.getByText("I'm finished!").click());

    expect(screen.queryByText('Ready to Wrap Up?')).toBeNull();
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'continueOrFinishLesson',
    });
  });

  it('asks through the finish dialog first, and keeps working on request', async () => {
    mockLoad.mockResolvedValue({
      steps: {'intro-step': {status: 'started', timeSpent: 0}},
    });
    await renderSettled({...pathway, finish});

    act(() => screen.getByText("I'm finished!").click());
    expect(screen.getByText('Ready to Wrap Up?')).toBeTruthy();

    act(() => screen.getByRole('button', {name: 'Keep Working'}).click());
    expect(screen.queryByText('Ready to Wrap Up?')).toBeNull();
    expect(screen.getByText('map screen')).toBeTruthy();
    expect(mockDispatch).not.toHaveBeenCalledWith({
      type: 'continueOrFinishLesson',
    });
  });

  it('plays the finish checkpoint after the dialog, then finishes the level the Lab2 way', async () => {
    mockLoad.mockResolvedValue({
      steps: {'intro-step': {status: 'started', timeSpent: 0}},
    });
    await renderSettled({...pathway, finish});

    act(() => screen.getByText("I'm finished!").click());
    act(() => screen.getByRole('button', {name: 'Finish'}).click());
    expect(screen.getByText('playing Wrap up')).toBeTruthy();
    expect(screen.queryByText('finish pathway')).toBeNull();
    expect(mockDispatch).not.toHaveBeenCalledWith({
      type: 'continueOrFinishLesson',
    });

    act(() => screen.getByText('finish').click());
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'continueOrFinishLesson',
    });
  });

  it('goes straight into the finish checkpoint when there is no dialog, from a checkpoint too', async () => {
    await renderSettled({...pathway, finish: {checkpoint: finish.checkpoint}});
    expect(screen.getByText(/playing Intro/)).toBeTruthy();

    act(() => screen.getByText('finish pathway').click());

    expect(screen.queryByText('Ready to Wrap Up?')).toBeNull();
    expect(screen.getByText('playing Wrap up')).toBeTruthy();
  });

  it('finishes the level after the dialog alone when there is no finish checkpoint', async () => {
    mockLoad.mockResolvedValue({
      steps: {'intro-step': {status: 'started', timeSpent: 0}},
    });
    await renderSettled({...pathway, finish: {dialog: finish.dialog}});

    act(() => screen.getByText("I'm finished!").click());
    act(() => screen.getByRole('button', {name: 'Finish'}).click());

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'continueOrFinishLesson',
    });
  });

  it('opens the finish checkpoint named in the URL', async () => {
    window.history.replaceState({}, '', '/?checkpoint=wrap-up');
    await renderSettled({...pathway, finish});
    expect(screen.getByText(/playing Wrap up/)).toBeTruthy();
  });

  describe('tab bar', () => {
    it('shows the tab bar in map view with the map tab active', async () => {
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();

      expect(screen.getByText('tabs: map')).toBeTruthy();
    });

    it('opens the project when the My project tab is clicked in map view', async () => {
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();
      mockDispatch.mockClear();

      act(() => screen.getByRole('button', {name: 'My project tab'}).click());

      expect(screen.getByText('playing My Project')).toBeTruthy();
      expect(mockDispatch).toHaveBeenCalledWith({startedReport: 'adaptive'});
    });

    it('opens the project when the URL names it', async () => {
      window.history.replaceState({}, '', '?checkpoint=project&step=project');

      await renderSettled();

      expect(screen.getByText('playing My Project')).toBeTruthy();
    });

    it('stays on the project when the teacher picks another student', async () => {
      let viewAsUserId = 77;
      mockUseAppSelector.mockImplementation(selector =>
        selector({progress: {viewAsUserId}, lab: {}, currentUser: {userId: 1}})
      );
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      // A new element each time, so the rerender reaches PathwayApp.
      const app = () => (
        <PathwayApp
          pathway={pathway}
          progressKey={progressKey}
          levelProperties={levelProperties}
        />
      );
      let rerender: (ui: React.ReactElement) => void = () => {};
      await act(async () => {
        rerender = render(app()).rerender;
      });
      act(() => screen.getByRole('button', {name: 'My project tab'}).click());
      // The real player writes the project into the URL.
      window.history.replaceState({}, '', '?checkpoint=project&step=project');

      viewAsUserId = 78;
      await act(async () => rerender(app()));
      await act(async () => {
        await Promise.resolve();
      });

      expect(mockLoad).toHaveBeenCalledTimes(2);
      expect(screen.getByText('playing My Project')).toBeTruthy();
    });

    it('passes the project tab as active to StepPlayer in project view', async () => {
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();
      act(() => screen.getByRole('button', {name: 'My project tab'}).click());

      expect(screen.getByText('step-tab: project')).toBeTruthy();
    });

    it('returns to the map when the Practice skills tab is clicked in project view', async () => {
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();
      act(() => screen.getByRole('button', {name: 'My project tab'}).click());
      expect(screen.getByText('playing My Project')).toBeTruthy();

      act(() => screen.getByRole('button', {name: 'step tab: map'}).click());

      expect(screen.getByText('tabs: map')).toBeTruthy();
    });

    it('does not show the tab bar while playing a checkpoint step', async () => {
      await renderSettled();

      // Auto-started into a checkpoint step, not the map.
      expect(screen.getByText(/playing Intro/)).toBeTruthy();
      expect(screen.queryByText(/tabs:/)).toBeNull();
    });

    it('passes the channel name to the tab bar as projectName', async () => {
      mockUseAppSelector.mockReturnValue('Cool Website');
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();

      expect(screen.getByText('tab project: Cool Website')).toBeTruthy();
    });

    it('passes the channel name through StepPlayer to the tab bar in project view', async () => {
      mockUseAppSelector.mockReturnValue('Cool Website');
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();
      act(() => screen.getByRole('button', {name: 'My project tab'}).click());

      expect(screen.getByText('step project: Cool Website')).toBeTruthy();
    });

    it('shows no project name when the channel has no name', async () => {
      mockUseAppSelector.mockReturnValue(undefined);
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'started', timeSpent: 0}},
      });
      await renderSettled();

      expect(screen.queryByText(/tab project:/)).toBeNull();
    });

    it('passes skill progress and total time spent to the tab bar on the map view', async () => {
      // intro-step started (120s) + next-step started (60s) = 180s total.
      mockLoad.mockResolvedValue({
        steps: {
          'intro-step': {status: 'started', timeSpent: 120},
          'next-step': {status: 'started', timeSpent: 60},
        },
      });
      // Pathway has no skills, so skill count is 0.
      await renderSettled();

      expect(screen.getByText('tab stats: 0 skills, 180s')).toBeTruthy();
    });
  });

  describe('finish lock', () => {
    const locked = {...pathway, finish: {...finish, requiredCheckpoints: 2}};
    const oneCleared: Progress = {
      steps: {'intro-step': {status: 'complete', timeSpent: 0}},
    };
    const twoCleared: Progress = {
      steps: {
        'intro-step': {status: 'complete', timeSpent: 0},
        'next-step': {status: 'complete', timeSpent: 0},
      },
    };

    it("disables I'm finished on the map and says what is left", async () => {
      mockLoad.mockResolvedValue(oneCleared);
      await renderSettled(locked);
      const button = screen.getByRole('button', {name: "I'm finished!"});
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute(
        'title',
        'Complete 1 more checkpoint to unlock the "I\'m finished!" button.'
      );
      expect(screen.queryByText(/^finish callout/)).toBeNull();
    });

    it('disables it in a step too', async () => {
      mockLoad.mockResolvedValue(oneCleared);
      await renderSettled(locked);
      act(() => screen.getByText('start multi').click());
      expect(
        screen.getByRole('button', {name: 'finish pathway'})
      ).toBeDisabled();
    });

    it('opens it with a callout once enough checkpoints are cleared', async () => {
      mockLoad.mockResolvedValue(twoCleared);
      await renderSettled(locked);
      expect(screen.getByRole('button', {name: "I'm finished!"})).toBeEnabled();
      expect(screen.getByText(/finish callout: You're ready/)).toBeTruthy();

      act(() =>
        screen.getByRole('button', {name: 'dismiss finish callout'}).click()
      );
      expect(screen.queryByText(/^finish callout/)).toBeNull();
    });

    it('remembers the dismissal across visits, per pathway', async () => {
      mockLoad.mockResolvedValue(twoCleared);
      await renderSettled(locked);
      act(() =>
        screen.getByRole('button', {name: 'dismiss finish callout'}).click()
      );
      expect(localStorage.getItem(dismissedKey('finish', 42, 'p'))).toBe('1');

      cleanup();
      await renderSettled(locked);
      expect(screen.queryByText(/^finish callout/)).toBeNull();

      cleanup();
      await renderSettled({...locked, id: 'other'});
      expect(screen.getByText(/^finish callout/)).toBeTruthy();
    });

    it('keeps the dismissal to the visit when there is no user id', async () => {
      mockUseAppSelector.mockReturnValue(undefined);
      mockLoad.mockResolvedValue(twoCleared);
      await renderSettled(locked);
      act(() =>
        screen.getByRole('button', {name: 'dismiss finish callout'}).click()
      );
      expect(screen.queryByText(/^finish callout/)).toBeNull();
      expect(localStorage.length).toBe(0);
    });

    it('shows no callout for a pathway without a requirement', async () => {
      mockLoad.mockResolvedValue(twoCleared);
      await renderSettled({...pathway, finish});
      expect(screen.getByRole('button', {name: "I'm finished!"})).toBeEnabled();
      expect(screen.queryByText(/^finish callout/)).toBeNull();
    });

    it("leaves I'm finished open when the DCDO flag is off", async () => {
      mockDcdoGet.mockReturnValue(false);
      mockLoad.mockResolvedValue(oneCleared);
      await renderSettled(locked);
      expect(screen.getByRole('button', {name: "I'm finished!"})).toBeEnabled();
      expect(screen.queryByText(/^finish callout/)).toBeNull();
    });

    it('drops a URL that names the finish checkpoint while it is locked', async () => {
      window.history.replaceState({}, '', '/?checkpoint=wrap-up');
      mockLoad.mockResolvedValue(oneCleared);
      await renderSettled(locked);
      expect(screen.getByText('map screen')).toBeTruthy();
      expect(window.location.search).toBe('');
    });

    it('opens a locked finish checkpoint from the URL for a viewing teacher, with the alert', async () => {
      mockUseAppSelector.mockImplementation(selector =>
        selector({
          progress: {viewAsUserId: 77},
          lab: {},
          currentUser: {userId: 1},
        })
      );
      window.history.replaceState({}, '', '/?checkpoint=wrap-up');
      mockLoad.mockResolvedValue(oneCleared);
      await renderSettled(locked);
      expect(screen.getByText(/playing Wrap up/)).toBeTruthy();
      expect(screen.getByRole('alert').textContent).toBe(
        'Doug Funnie has not unlocked this checkpoint'
      );
    });

    it('lets the finish callout take the place of the project callout', async () => {
      mockLoad.mockResolvedValue({
        steps: {
          'intro-step': {status: 'complete', timeSpent: 0},
          'next-step': {status: 'complete', timeSpent: 0},
          'multi-b-step': {status: 'complete', timeSpent: 0},
        },
      });
      await renderSettled(locked);
      expect(screen.getByText(/^finish callout/)).toBeTruthy();
      expect(screen.queryByText('final project callout')).toBeNull();

      act(() =>
        screen.getByRole('button', {name: 'dismiss finish callout'}).click()
      );
      expect(screen.getByText('final project callout')).toBeTruthy();
    });
  });

  describe('final project callout', () => {
    // Progress that marks every checkpoint in `pathway` complete. isComplete
    // checks the last visible step, so multi only needs multi-b-step done.
    const allCompleteProgress: Progress = {
      steps: {
        'intro-step': {status: 'complete', timeSpent: 0},
        'next-step': {status: 'complete', timeSpent: 0},
        'multi-b-step': {status: 'complete', timeSpent: 0},
      },
    };

    it('shows the callout on the map when every checkpoint is complete', async () => {
      mockLoad.mockResolvedValue(allCompleteProgress);
      await renderSettled();

      expect(screen.getByText('final project callout')).toBeTruthy();
    });

    it('does not show the callout when some checkpoints are still incomplete', async () => {
      mockLoad.mockResolvedValue({
        steps: {'intro-step': {status: 'complete', timeSpent: 0}},
      });
      await renderSettled();

      expect(screen.queryByText('final project callout')).toBeNull();
    });

    it('hides the callout once dismissed, on this visit and the next', async () => {
      mockLoad.mockResolvedValue(allCompleteProgress);
      await renderSettled();
      expect(screen.getByText('final project callout')).toBeTruthy();

      act(() => screen.getByRole('button', {name: 'dismiss callout'}).click());
      expect(screen.queryByText('final project callout')).toBeNull();
      expect(localStorage.getItem(dismissedKey('project', 42, 'p'))).toBe('1');

      cleanup();
      await renderSettled();
      expect(screen.queryByText('final project callout')).toBeNull();
    });

    it('shows the callout again for another pathway', async () => {
      localStorage.setItem(dismissedKey('project', 42, 'p'), '1');
      mockLoad.mockResolvedValue(allCompleteProgress);
      await renderSettled({...pathway, id: 'other'});
      expect(screen.getByText('final project callout')).toBeTruthy();
    });
  });
});
