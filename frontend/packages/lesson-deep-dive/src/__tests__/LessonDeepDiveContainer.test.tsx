import {act, fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {vi} from 'vitest';

import {EVENTS} from '../analyticsEvents';
import LessonDeepDiveContainer from '../LessonDeepDiveContainer';
import {type LessonDeepDiveData} from '../types';

vi.mock('@code-dot-org/core/api', () => {
  const client = {transport: {request: vi.fn()}};
  return {useApiClient: () => client};
});

vi.mock('../WelcomeBox', () => ({
  default: ({onNext}: {onNext: () => void}) => (
    <div>
      welcome
      <button type="button" onClick={onNext}>
        skip
      </button>
    </div>
  ),
}));
vi.mock('../StudentLessonStats/LevelsAttemptedBox', () => ({
  default: () => <div>levels-attempted</div>,
}));
vi.mock('../StudentLessonStats/TimeSpentBox', () => ({
  default: () => <div>time-spent</div>,
}));
vi.mock('../StudentLessonStats/ValidatedLevelsBox', () => ({
  default: () => <div>validated-levels</div>,
}));
vi.mock('../LessonSummaryCard', () => ({
  default: () => <div>lesson-summary</div>,
}));
vi.mock('../PreSkillsCheck', () => ({
  default: ({
    onKeepPracticing,
    onTestSkills,
  }: {
    onKeepPracticing: () => void;
    onTestSkills: () => void;
  }) => (
    <div>
      pre-skills-check
      <button type="button" onClick={onKeepPracticing}>
        keep practicing
      </button>
      <button type="button" onClick={onTestSkills}>
        test skills
      </button>
    </div>
  ),
}));
vi.mock('../SkillsCheck/SkillsCheck', () => ({
  default: () => <div>skills-check</div>,
}));
vi.mock('../TutorSummaryBox', () => ({
  default: () => <div>tutor-summary</div>,
}));
vi.mock('../NextStepPicker', () => ({
  default: ({
    onPractice,
    onChallenge,
  }: {
    onPractice: () => void;
    onChallenge: () => void;
  }) => (
    <div>
      next-step
      <button type="button" onClick={onPractice}>
        practice
      </button>
      <button type="button" onClick={onChallenge}>
        challenge
      </button>
    </div>
  ),
}));
vi.mock('../Reflection/ReflectionBox', () => ({
  default: ({
    onSubmitComplete,
  }: {
    onSubmitComplete: (data: {
      objectiveReflections: Record<string, string>;
      success: string;
      struggle: string;
    }) => void;
  }) => (
    <div>
      reflection
      <button
        type="button"
        onClick={() =>
          onSubmitComplete({
            objectiveReflections: {'1': 'confident', '2': 'lost'},
            success: 'I understood loops',
            struggle: ' ',
          })
        }
      >
        submit reflection
      </button>
    </div>
  ),
}));
vi.mock('../ReviewModalities/InterventionBox', () => ({
  default: ({
    onModalitySelected,
  }: {
    onModalitySelected: (modality: string) => void;
  }) => (
    <button type="button" onClick={() => onModalitySelected('challenge')}>
      intervention
    </button>
  ),
}));

const sendEvent = vi.fn();
const onModalitySelected = vi.fn();
let challengesEnabled = true;

const LESSON_DATA: LessonDeepDiveData = {
  lessonId: 1,
  lessonName: 'Test Lesson',
  lessonSummary: '',
  vocabulary: [],
  objectives: [],
  assessmentAnalysis: [],
  jsonVideos: [],
  practiceProblems: [],
  progressCounts: {
    levelsTotalCount: 10,
    levelsAttemptedCount: 5,
    validatedLevelsTotalCount: 5,
    validatedLevelsCorrectCount: 3,
    validatedLevelsIncorrectCount: 2,
  },
  timeSpentSeconds: 600,
  unitLabel: null,
  nextLessonUrl: null,
};

function renderContainer(initialScreen = 'welcome') {
  render(
    <MemoryRouter initialEntries={[`/${initialScreen}`]}>
      <Routes>
        <Route
          path=":screenId"
          element={
            <LessonDeepDiveContainer
              lessonDeepDiveData={LESSON_DATA}
              challengesEnabled={challengesEnabled}
              VideoPlayer={() => null}
              TutorChat={() => null}
              TutorFeedback={() => null}
              sendEvent={sendEvent}
              onModalitySelected={onModalitySelected}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LessonDeepDiveContainer story card sequence', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    challengesEnabled = true;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts on the welcome card', () => {
    renderContainer();
    expect(screen.getByText('welcome')).toBeInTheDocument();
  });

  it('auto-advances to the next card when the timer fires', () => {
    renderContainer();
    act(() => vi.runOnlyPendingTimers());
    expect(screen.getByText('levels-attempted')).toBeInTheDocument();
  });

  it('auto-advances through each story card in order', () => {
    renderContainer();
    const order = [
      'levels-attempted',
      'time-spent',
      'validated-levels',
      'lesson-summary',
    ];
    for (const card of order) {
      act(() => vi.runOnlyPendingTimers());
      expect(screen.getByText(card)).toBeInTheDocument();
    }
  });

  it('does not auto-advance past lesson-summary', () => {
    renderContainer();
    // advance through welcome → levels-attempted → time-spent → validated-levels → lesson-summary
    for (let i = 0; i < 4; i++) {
      act(() => vi.runOnlyPendingTimers());
    }
    expect(screen.getByText('lesson-summary')).toBeInTheDocument();
    // no pending timer should fire from lesson-summary
    act(() => vi.runOnlyPendingTimers());
    expect(screen.getByText('lesson-summary')).toBeInTheDocument();
  });

  it('advances with ArrowRight', () => {
    renderContainer();
    act(() => fireEvent.keyDown(window, {key: 'ArrowRight'}));
    expect(screen.getByText('levels-attempted')).toBeInTheDocument();
  });

  it('goes back with ArrowLeft', () => {
    renderContainer();
    act(() => fireEvent.keyDown(window, {key: 'ArrowRight'}));
    act(() => fireEvent.keyDown(window, {key: 'ArrowLeft'}));
    expect(screen.getByText('welcome')).toBeInTheDocument();
  });

  it('manual navigation resets the auto-advance timer', () => {
    renderContainer();
    // manually skip to levels-attempted
    act(() => fireEvent.keyDown(window, {key: 'ArrowRight'}));
    expect(screen.getByText('levels-attempted')).toBeInTheDocument();
    // timer fires from levels-attempted, not welcome
    act(() => vi.runOnlyPendingTimers());
    expect(screen.getByText('time-spent')).toBeInTheDocument();
  });

  it('does not show a Continue button on the next-step screen', () => {
    renderContainer('next-step');
    expect(screen.queryByText('Continue')).not.toBeInTheDocument();
  });

  it('does not show a Continue button on the reflection screen', () => {
    renderContainer();
    // advance through the five story screens: welcome → levels-attempted →
    // time-spent → validated-levels → lesson-summary → reflection
    for (let i = 0; i < 5; i++) {
      act(() => fireEvent.keyDown(window, {key: 'ArrowRight'}));
    }
    expect(screen.queryByText('Continue')).not.toBeInTheDocument();
  });
});

describe('LessonDeepDiveContainer URL param routing', () => {
  beforeEach(() => {
    challengesEnabled = true;
  });

  it.each([
    ['reflection', 'reflection'],
    ['next-step', 'next-step'],
    ['intervention', 'intervention'],
    ['pre-skills-check', 'pre-skills-check'],
    ['skills-check', 'skills-check'],
    ['tutor-summary', 'tutor-summary'],
  ])('renders the %s screen when :screenId is "%s"', (screenId, label) => {
    renderContainer(screenId);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('reports the modality a student picks on the intervention screen', () => {
    renderContainer('intervention');
    fireEvent.click(screen.getByRole('button', {name: 'intervention'}));
    expect(onModalitySelected).toHaveBeenCalledWith('challenge');
  });

  it('falls back to welcome when :screenId is not a known screen', () => {
    renderContainer('not-a-real-screen');
    expect(screen.getByText('welcome')).toBeInTheDocument();
  });
});

describe('LessonDeepDiveContainer without challenges', () => {
  beforeEach(() => {
    challengesEnabled = false;
  });

  it('skips next-step going forward from reflection', () => {
    renderContainer('reflection');
    act(() => fireEvent.keyDown(window, {key: 'ArrowRight'}));
    expect(screen.getByText('intervention')).toBeInTheDocument();
  });

  it('skips next-step going back from intervention', () => {
    renderContainer('intervention');
    act(() => fireEvent.keyDown(window, {key: 'ArrowLeft'}));
    expect(screen.getByText('reflection')).toBeInTheDocument();
  });

  it('does not render next-step from the URL', () => {
    renderContainer('next-step');
    expect(screen.queryByText('next-step')).not.toBeInTheDocument();
  });
});

describe('LessonDeepDiveContainer Tutor+ analytics', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    challengesEnabled = true;
    sendEvent.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports a recap card click with its position', () => {
    renderContainer();
    fireEvent.click(screen.getByRole('button', {name: 'skip'}));

    expect(sendEvent).toHaveBeenCalledWith(
      EVENTS.TUTOR_PLUS_RECAP_CARD_VIEWED,
      {lesson_id: LESSON_DATA.lessonId, card_index: 1},
    );
    expect(screen.getByText('levels-attempted')).toBeInTheDocument();
  });

  it('reports each rating and the submitted reflection', () => {
    renderContainer('reflection');
    fireEvent.click(screen.getByRole('button', {name: 'submit reflection'}));

    expect(sendEvent).toHaveBeenCalledWith(EVENTS.TUTOR_PLUS_OBJECTIVE_RATED, {
      lesson_id: LESSON_DATA.lessonId,
      objective_id: '1',
      rating: 'confident',
    });
    expect(sendEvent).toHaveBeenCalledWith(EVENTS.TUTOR_PLUS_OBJECTIVE_RATED, {
      lesson_id: LESSON_DATA.lessonId,
      objective_id: '2',
      rating: 'lost',
    });
    expect(sendEvent).toHaveBeenCalledWith(
      EVENTS.TUTOR_PLUS_REFLECTION_SUBMITTED,
      {
        lesson_id: LESSON_DATA.lessonId,
        has_success_note: true,
        has_confusion_note: false,
      },
    );
  });

  it('does not report auto-advance or arrow-key navigation', () => {
    renderContainer();
    act(() => vi.runOnlyPendingTimers());
    act(() => fireEvent.keyDown(window, {key: 'ArrowRight'}));

    expect(sendEvent).not.toHaveBeenCalled();
  });

  it.each(['practice', 'challenge'])(
    'reports choosing %s on the next-step screen',
    choice => {
      renderContainer('next-step');
      fireEvent.click(screen.getByRole('button', {name: choice}));

      expect(sendEvent).toHaveBeenCalledWith(
        EVENTS.TUTOR_PLUS_NEXT_STEP_CHOSEN,
        {lesson_id: LESSON_DATA.lessonId, choice, source: 'next_step_screen'},
      );
      expect(screen.getByText('intervention')).toBeInTheDocument();
    },
  );

  it.each([
    ['keep practicing', 'keep_practicing', 'intervention'],
    ['test skills', 'test_skills', 'skills-check'],
  ])(
    'reports "%s" on the pre-skills-check screen',
    (buttonName, choice, nextScreen) => {
      renderContainer('pre-skills-check');
      fireEvent.click(screen.getByRole('button', {name: buttonName}));

      expect(sendEvent).toHaveBeenCalledWith(
        EVENTS.TUTOR_PLUS_PRACTICE_NEXT_CHOSEN,
        {lesson_id: LESSON_DATA.lessonId, choice},
      );
      expect(screen.getByText(nextScreen)).toBeInTheDocument();
    },
  );
});
