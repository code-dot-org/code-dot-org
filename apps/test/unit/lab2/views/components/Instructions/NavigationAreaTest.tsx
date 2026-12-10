import {ThemeProvider} from '@code-dot-org/component-library/common/contexts';
import {act, fireEvent, render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import {Provider} from 'react-redux';
import {Store} from 'redux';

import lab, {setValidationState} from '@cdo/apps/lab2/lab2Redux';
import lab2I18n from '@cdo/apps/lab2/locale';
import continueOrFinishLesson from '@cdo/apps/lab2/progress/continueOrFinishLesson';
import lab2Project, {
  setViewingAiTutorVersion,
} from '@cdo/apps/lab2/redux/lab2ProjectRedux';
import predictLevel, {
  setHasSubmittedResponse,
} from '@cdo/apps/lab2/redux/predictLevelRedux';
import {LevelProperties} from '@cdo/apps/lab2/types';
import {
  ExternalNavigation,
  ExternalNavigationContext,
} from '@cdo/apps/lab2/views/components/Instructions/ExternalNavigationContext';
import NavigationArea from '@cdo/apps/lab2/views/components/Instructions/NavigationArea';
import {
  getStore,
  registerReducers,
  restoreRedux,
  stubRedux,
} from '@cdo/apps/redux';
import {LevelStatus} from '@cdo/generated-scripts/sharedConstants';
import commonI18n from '@cdo/locale';

// Minimal prop shapes for mock child components.
interface ContinueButtonMockProps {
  children?: React.ReactNode;
  disabled?: boolean;
  tooltipMessage?: string;
  hideIfDisabled?: boolean;
  endIcon?: React.ReactNode;
  buttonColor?: string;
  size?: string;
  onContinue: () => void;
}
interface SubmitButtonMockProps {
  enabled: boolean;
  tooltipMessage?: string;
}

// Mock child components, exposing props via data attributes so tests can
// inspect them without exercising child rendering logic.
jest.mock(
  '@cdo/apps/lab2/views/components/Instructions/ContinueButton',
  () => ({
    __esModule: true,
    default: ({
      children,
      disabled,
      tooltipMessage,
      endIcon,
      buttonColor,
      size,
      onContinue,
    }: ContinueButtonMockProps) => (
      <button
        type="button"
        data-disabled={String(disabled)}
        data-tooltip={tooltipMessage}
        data-button-color={buttonColor}
        data-size={size}
        onClick={onContinue}
      >
        {endIcon}
        {children}
      </button>
    ),
  })
);

jest.mock('@cdo/apps/lab2/progress/continueOrFinishLesson', () => ({
  __esModule: true,
  default: jest.fn(() => ({type: 'test/continueOrFinishLesson'})),
}));

jest.mock('@cdo/apps/lab2/views/components/Instructions/SubmitButton', () => ({
  __esModule: true,
  default: ({enabled, tooltipMessage}: SubmitButtonMockProps) => (
    <button
      type="button"
      data-enabled={String(enabled)}
      data-tooltip={tooltipMessage}
    >
      Submit
    </button>
  ),
}));

jest.mock('@cdo/apps/lab2/views/components/TextToSpeech', () => ({
  __esModule: true,
  default: () => <div>Text to speech</div>,
}));

jest.mock('@cdo/apps/templates/EnhancedSafeMarkdown', () => ({
  __esModule: true,
  default: ({markdown}: {markdown: string}) => <div>{markdown}</div>,
}));

// Mock progress selectors. Defaults: hasNextLevel=true (next level id=2,
// levelNumber=2), current levelNumber=1, no parent, lessonCount=1.
const mockGetNextLevel: jest.Mock = jest.fn(() => ({id: 2, levelNumber: 2}));
const mockGetCurrentLevel: jest.Mock = jest.fn(() => ({
  id: '1',
  levelNumber: 1,
  status: undefined,
}));
const mockGetParentLevel: jest.Mock = jest.fn(() => undefined);
const mockGetLessonCount: jest.Mock = jest.fn(() => 1);
const mockLevelById: jest.Mock = jest.fn(() => undefined);

jest.mock('@cdo/apps/code-studio/progressReduxSelectors', () => ({
  getNextLevel: (state: unknown) => mockGetNextLevel(state),
  getCurrentLevel: (state: unknown) => mockGetCurrentLevel(state),
  getParentLevel: (state: unknown) => mockGetParentLevel(state),
  getLessonCount: (state: unknown) => mockGetLessonCount(state),
  levelById: (state: unknown, lessonId: unknown, levelId: unknown) =>
    mockLevelById(state, lessonId, levelId),
}));

// Mock queryParams — no URL overrides in the default test environment.
const mockQueryParams: jest.Mock = jest.fn(() => null);
jest.mock('@cdo/apps/code-studio/utils', () => ({
  queryParams: (key: string) => mockQueryParams(key),
}));

function makeLevelProperties(
  overrides: Partial<LevelProperties> = {}
): LevelProperties {
  return {
    id: 1,
    name: 'test',
    appName: 'weblab2' as LevelProperties['appName'],
    ...overrides,
  } as LevelProperties;
}

describe('NavigationArea', () => {
  let store: Store;

  beforeEach(() => {
    stubRedux();
    // The component reads state.progress.currentLessonId directly (the
    // selectors themselves are mocked), so register a stub progress slice.
    const progress = (state = {currentLessonId: 1}) => state;
    registerReducers({lab, lab2Project, predictLevel, progress});
    store = getStore();
    mockGetNextLevel.mockReturnValue({id: 2, levelNumber: 2});
    mockGetCurrentLevel.mockReturnValue({
      id: '1',
      levelNumber: 1,
      status: undefined,
    });
    mockGetParentLevel.mockReturnValue(undefined);
    mockGetLessonCount.mockReturnValue(1);
    mockLevelById.mockReturnValue(undefined);
    mockQueryParams.mockReturnValue(null);
  });

  afterEach(() => {
    restoreRedux();
    jest.clearAllMocks();
  });

  function renderDefault(
    props: Partial<Parameters<typeof NavigationArea>[0]> = {}
  ) {
    const defaultProps = {
      levelProperties: makeLevelProperties(),
      isRunning: false,
      hasRun: false,
      hasEdited: false,
    };
    return render(
      <ThemeProvider>
        <Provider store={store}>
          <NavigationArea {...defaultProps} {...props} />
        </Provider>
      </ThemeProvider>
    );
  }

  describe('with external navigation', () => {
    function renderWithHost(
      navigation: ExternalNavigation,
      props: Partial<Parameters<typeof NavigationArea>[0]> = {}
    ) {
      const defaultProps = {
        levelProperties: makeLevelProperties(),
        isRunning: false,
        hasRun: false,
        hasEdited: false,
      };
      return render(
        <ThemeProvider>
          <Provider store={store}>
            <ExternalNavigationContext.Provider value={navigation}>
              <NavigationArea {...defaultProps} {...props} />
            </ExternalNavigationContext.Provider>
          </Provider>
        </ThemeProvider>
      );
    }

    it("shows the host's label, or the lesson's own Continue or Finish without one", () => {
      const {unmount} = renderWithHost({
        label: 'Complete checkpoint',
        enabled: true,
        onContinue: jest.fn(),
      });
      expect(screen.getByRole('button')).toHaveTextContent(
        'Complete checkpoint'
      );
      unmount();

      renderWithHost({enabled: true, onContinue: jest.fn()});
      expect(screen.getByRole('button')).toHaveTextContent(
        commonI18n.continue()
      );
    });

    it("replaces the level's gate with the host's when the host gives one", () => {
      // Validation unsatisfied would disable Continue on the level's own.
      store.dispatch(
        setValidationState({
          hasConditions: true,
          satisfied: false,
          message: null,
          index: 0,
        })
      );
      const {unmount} = renderWithHost({enabled: true, onContinue: jest.fn()});
      expect(screen.getByRole('button')).toHaveAttribute(
        'data-disabled',
        'false'
      );
      unmount();

      renderWithHost({
        enabled: false,
        tooltip: 'Check your work first',
        onContinue: jest.fn(),
      });
      const button = screen.getByRole('button');
      expect(button).toHaveAttribute('data-disabled', 'true');
      expect(button).toHaveAttribute('data-tooltip', 'Check your work first');
    });

    it("leaves the level's gate in place when the host gives none", () => {
      const {unmount} = renderWithHost(
        {label: 'Next step', onContinue: jest.fn()},
        {objectivesDone: false}
      );
      const blocked = screen.getByRole('button');
      expect(blocked).toHaveAttribute('data-disabled', 'true');
      expect(blocked).toHaveAttribute(
        'data-tooltip',
        lab2I18n.toContinueObjectives()
      );
      unmount();

      renderWithHost(
        {label: 'Next step', onContinue: jest.fn()},
        {objectivesDone: true}
      );
      expect(screen.getByRole('button')).toHaveAttribute(
        'data-disabled',
        'false'
      );
    });

    it("relaxes the edit rule on the host's word, not the lesson's record", () => {
      // The lesson's record names the host's level, so it is ignored.
      mockGetCurrentLevel.mockReturnValue({
        id: '1',
        levelNumber: 1,
        status: LevelStatus.perfect,
      });
      const props = {
        levelProperties: makeLevelProperties({requireEditToContinue: true}),
        hasEdited: false,
      };
      const {unmount} = renderWithHost({onContinue: jest.fn()}, props);
      expect(screen.getByRole('button')).toHaveAttribute(
        'data-disabled',
        'true'
      );
      unmount();

      renderWithHost({completedBefore: true, onContinue: jest.fn()}, props);
      expect(screen.getByRole('button')).toHaveAttribute(
        'data-disabled',
        'false'
      );
    });

    it("takes the host's word on whether a level follows", () => {
      // The lesson says a level follows; the host says this is the end.
      const {unmount} = renderWithHost({hasNextLevel: false});
      expect(screen.getByRole('button')).toHaveTextContent(commonI18n.finish());
      unmount();

      mockGetNextLevel.mockReturnValue(undefined);
      renderWithHost({hasNextLevel: true}, {objectivesDone: false});
      const button = screen.getByRole('button');
      expect(button).toHaveTextContent(commonI18n.continue());
      expect(button).toHaveAttribute(
        'data-tooltip',
        lab2I18n.toContinueObjectives()
      );
    });

    it("shows the host's end icon, or the lesson's own without one", () => {
      const {unmount} = renderWithHost({
        enabled: true,
        endIcon: <span role="img" aria-label="host icon" />,
        onContinue: jest.fn(),
      });
      expect(screen.getByRole('img', {name: 'host icon'})).toBeInTheDocument();
      unmount();

      // The lesson's own icon is the arrow it shows when a level follows.
      renderWithHost({enabled: true, onContinue: jest.fn()});
      expect(screen.queryByRole('img', {name: 'host icon'})).toBeNull();
    });

    it("runs the host's action instead of continuing the lesson", () => {
      const hostContinue = jest.fn();
      renderWithHost({enabled: true, onContinue: hostContinue});

      fireEvent.click(screen.getByRole('button'));

      expect(hostContinue).toHaveBeenCalledTimes(1);
      expect(continueOrFinishLesson).not.toHaveBeenCalled();
    });

    it('continues the lesson when the host gives no action', () => {
      renderWithHost({label: 'Onward'});

      fireEvent.click(screen.getByRole('button'));

      expect(continueOrFinishLesson).toHaveBeenCalledTimes(1);
    });

    it('leaves a submittable level to its Submit button', () => {
      renderWithHost(
        {enabled: true, onContinue: jest.fn()},
        {levelProperties: makeLevelProperties({submittable: true})}
      );
      expect(screen.getByRole('button')).toHaveTextContent('Submit');
    });

    describe('with a callout box', () => {
      const callout = {
        heading: 'Stuck or want to get better at something?',
        body: 'Practice a skill on your skill map, then come back.',
      };

      it('renders the heading and body text', () => {
        renderWithHost({
          label: 'Practice skills',
          enabled: true,
          onContinue: jest.fn(),
          callout,
        });
        expect(screen.getByText(callout.heading)).toBeInTheDocument();
        expect(screen.getByText(callout.body)).toBeInTheDocument();
      });

      it('still renders the button inside the callout box', () => {
        renderWithHost({
          label: 'Practice skills',
          enabled: true,
          onContinue: jest.fn(),
          callout,
        });
        expect(screen.getByRole('button')).toHaveTextContent('Practice skills');
      });

      it('calls onContinue when the button is clicked', () => {
        const onContinue = jest.fn();
        renderWithHost({enabled: true, onContinue, callout});

        fireEvent.click(screen.getByRole('button'));

        expect(onContinue).toHaveBeenCalledTimes(1);
      });

      it('does not render heading or body text without a callout', () => {
        renderWithHost({enabled: true, onContinue: jest.fn()});
        expect(screen.queryByText(callout.heading)).toBeNull();
        expect(screen.queryByText(callout.body)).toBeNull();
      });
    });
  });

  describe('continuing without external navigation', () => {
    it('continues the lesson', () => {
      renderDefault();

      fireEvent.click(screen.getByRole('button'));

      expect(continueOrFinishLesson).toHaveBeenCalledTimes(1);
    });
  });

  describe('announcing Continue', () => {
    const READY = /Level complete! The .+ button is ready\./;
    const nextFrame = () =>
      new Promise(resolve => requestAnimationFrame(resolve));
    const atLevel = (props: Partial<Parameters<typeof NavigationArea>[0]>) => (
      <ThemeProvider>
        <Provider store={store}>
          <NavigationArea
            levelProperties={makeLevelProperties()}
            isRunning={false}
            hasRun={false}
            hasEdited={false}
            {...props}
          />
        </Provider>
      </ThemeProvider>
    );

    it('announces Continue once the checklist is done', async () => {
      const {rerender} = render(
        atLevel({objectivesDone: false, hideContinueIfDisabled: true})
      );
      expect(screen.queryByText(READY)).toBeNull();
      rerender(atLevel({objectivesDone: true, hideContinueIfDisabled: true}));
      expect(await screen.findByText(READY)).toBeInTheDocument();
    });

    it('announces on opening a level whose checklist is done', async () => {
      render(atLevel({objectivesDone: true}));
      expect(await screen.findByText(READY)).toBeInTheDocument();
    });

    it('announces again on entering another finished level', async () => {
      const {rerender} = render(
        atLevel({
          levelProperties: makeLevelProperties({id: 1}),
          objectivesDone: true,
        })
      );
      expect(await screen.findByText(READY)).toBeInTheDocument();
      rerender(
        atLevel({
          levelProperties: makeLevelProperties({id: 2}),
          objectivesDone: true,
        })
      );
      expect(screen.queryByText(READY)).toBeNull();
      expect(await screen.findByText(READY)).toBeInTheDocument();
    });

    it('says nothing when Continue turns on without a checklist', async () => {
      const {rerender} = render(atLevel({requireRun: true}));
      rerender(atLevel({requireRun: true, hasRun: true}));
      await act(nextFrame);
      expect(screen.getByRole('button')).toHaveAttribute(
        'data-disabled',
        'false'
      );
      expect(screen.queryByText(READY)).toBeNull();
    });
  });

  describe('null rendering', () => {
    it('returns null when hideContinueIfDisabled=true, continue disabled, no feedback', () => {
      // requireRun=true and hasRun=false disables the continue button.
      renderDefault({requireRun: true, hideContinueIfDisabled: true});
      // NavigationArea returns null — no #instructions-feedback in the DOM.
      expect(document.getElementById('instructions-feedback')).toBeNull();
    });

    it('does not return null when hideContinueIfDisabled=true but feedback message exists', () => {
      store.dispatch(
        setValidationState({
          hasConditions: false,
          satisfied: false,
          message: 'Nice work!',
          index: 0,
        })
      );
      renderDefault({requireRun: true, hideContinueIfDisabled: true});
      expect(screen.getByText('Nice work!')).toBeInTheDocument();
    });
  });

  describe('button selection', () => {
    it('renders ContinueButton for non-submittable level', () => {
      renderDefault();
      expect(
        screen.getByRole('button', {name: 'Continue to Level 2'})
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', {name: 'Submit'})
      ).not.toBeInTheDocument();
    });

    it('renders Continue small unless told otherwise', () => {
      renderDefault();
      expect(screen.getByRole('button')).toHaveAttribute('data-size', 'small');
    });

    it('renders Continue at the size it is given', () => {
      renderDefault({continueButtonSize: 'medium'});
      expect(screen.getByRole('button')).toHaveAttribute('data-size', 'medium');
    });

    it('renders SubmitButton when submittable=true', () => {
      renderDefault({
        levelProperties: makeLevelProperties({submittable: true}),
      });
      expect(screen.getByRole('button', {name: 'Submit'})).toBeInTheDocument();
      expect(
        screen.queryByRole('button', {name: 'Continue to Level 2'})
      ).not.toBeInTheDocument();
    });
  });

  describe('ContinueButton disabled state', () => {
    function getContinueButton() {
      return screen.getByRole('button', {name: /.+/});
    }

    it('is enabled by default with no special conditions', () => {
      renderDefault();
      const btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('false');
      expect(btn.dataset.tooltip).toBeUndefined();
    });

    it('is disabled with toContinueSubmitPrediction when isPredictLevel and predict not submitted', () => {
      renderDefault({
        levelProperties: makeLevelProperties({
          predictSettings: {isPredictLevel: true},
        }),
      });
      const btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('true');
      expect(btn.dataset.tooltip).toBe('To continue, submit your prediction');
    });

    it('waits for the checklist, then continues', () => {
      renderDefault({objectivesDone: false});
      let btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('true');
      expect(btn.dataset.tooltip).toBe('To continue, finish the checklist');
      document.body.innerHTML = '';
      renderDefault({objectivesDone: true});
      btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('false');
    });

    it('is enabled when isPredictLevel and predict is submitted', () => {
      store.dispatch(setHasSubmittedResponse(true));
      renderDefault({
        levelProperties: makeLevelProperties({
          predictSettings: {isPredictLevel: true},
        }),
      });
      expect(getContinueButton().dataset.disabled).toBe('false');
    });

    it('is disabled with toContinueValidate when hasConditions=true and not satisfied', () => {
      store.dispatch(
        setValidationState({
          hasConditions: true,
          satisfied: false,
          message: null,
          index: 0,
        })
      );
      renderDefault();
      const btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('true');
      expect(btn.dataset.tooltip).toBe('To continue, validate your code');
    });

    it('shows validationTooltip in place of toContinueValidate', () => {
      store.dispatch(
        setValidationState({
          hasConditions: true,
          satisfied: false,
          message: null,
          index: 0,
        })
      );
      renderDefault({validationTooltip: 'Train a model'});
      expect(getContinueButton().dataset.tooltip).toBe('Train a model');
    });

    it('is enabled when validation is satisfied', () => {
      store.dispatch(
        setValidationState({
          hasConditions: true,
          satisfied: true,
          message: null,
          index: 0,
        })
      );
      renderDefault();
      expect(getContinueButton().dataset.disabled).toBe('false');
    });

    it('is disabled with toContinueAiTutorVersion when viewingAiTutorVersion', () => {
      store.dispatch(setViewingAiTutorVersion(true));
      renderDefault();
      const btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('true');
      expect(btn.dataset.tooltip).toBe(
        "To continue, accept or reject AI Tutor's version"
      );
    });

    it('is disabled with toContinueRun when requireRun=true and !hasRun', () => {
      renderDefault({requireRun: true, hasRun: false});
      const btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('true');
      expect(btn.dataset.tooltip).toBe('To continue, run your code');
    });

    it('is enabled when requireRun=true and hasRun=true', () => {
      renderDefault({requireRun: true, hasRun: true});
      expect(getContinueButton().dataset.disabled).toBe('false');
    });

    it('is disabled with toContinueEdit when requireEditToContinue and !hasEdited', () => {
      renderDefault({
        levelProperties: makeLevelProperties({requireEditToContinue: true}),
        hasEdited: false,
      });
      const btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('true');
      expect(btn.dataset.tooltip).toBe('To continue, edit your code');
    });

    it('is enabled when requireEditToContinue and hasEdited=true', () => {
      renderDefault({
        levelProperties: makeLevelProperties({requireEditToContinue: true}),
        hasEdited: true,
      });
      expect(getContinueButton().dataset.disabled).toBe('false');
    });

    it('is enabled when requireRun=true but has already continued', () => {
      mockGetCurrentLevel.mockReturnValue({
        id: '1',
        levelNumber: 1,
        status: LevelStatus.perfect,
      });
      renderDefault({requireRun: true, hasRun: false});
      const btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('false');
      expect(btn.dataset.tooltip).toBeUndefined();
    });

    it('is enabled when requireEditToContinue but has already continued', () => {
      mockGetCurrentLevel.mockReturnValue({
        id: '1',
        levelNumber: 1,
        status: LevelStatus.perfect,
      });
      renderDefault({
        levelProperties: makeLevelProperties({requireEditToContinue: true}),
        hasEdited: false,
      });
      const btn = getContinueButton();
      expect(btn.dataset.disabled).toBe('false');
      expect(btn.dataset.tooltip).toBeUndefined();
    });
  });

  describe('SubmitButton enabled/disabled state', () => {
    function getSubmitButton() {
      return screen.getByRole('button', {name: 'Submit'});
    }

    const submittableProps = {
      levelProperties: makeLevelProperties({submittable: true}),
    };

    it('is disabled with toSubmitEditRun tooltip when !hasRun and !hasEdited', () => {
      renderDefault({...submittableProps, hasRun: false, hasEdited: false});
      const btn = getSubmitButton();
      expect(btn.dataset.enabled).toBe('false');
      expect(btn.dataset.tooltip).toBe('To submit, edit and run your code');
    });

    it('is disabled with toSubmitRun tooltip when hasEdited=true but !hasRun', () => {
      renderDefault({...submittableProps, hasRun: false, hasEdited: true});
      const btn = getSubmitButton();
      expect(btn.dataset.enabled).toBe('false');
      expect(btn.dataset.tooltip).toBe('To submit, run your code');
    });

    it('is disabled with toSubmitEdit tooltip when hasRun=true but !hasEdited', () => {
      renderDefault({...submittableProps, hasRun: true, hasEdited: false});
      const btn = getSubmitButton();
      expect(btn.dataset.enabled).toBe('false');
      expect(btn.dataset.tooltip).toBe('To submit, edit your code');
    });

    it('is enabled with no tooltip when hasRun=true and hasEdited=true', () => {
      renderDefault({...submittableProps, hasRun: true, hasEdited: true});
      const btn = getSubmitButton();
      expect(btn.dataset.enabled).toBe('true');
      expect(btn.dataset.tooltip).toBeUndefined();
    });

    it('is enabled when disableEditRunForSubmission=true regardless of hasRun/hasEdited', () => {
      renderDefault({
        levelProperties: makeLevelProperties({
          submittable: true,
          disableEditRunForSubmission: true,
        }),
        hasRun: false,
        hasEdited: false,
      });
      const btn = getSubmitButton();
      expect(btn.dataset.enabled).toBe('true');
      expect(btn.dataset.tooltip).toBeUndefined();
    });

    it('is disabled with toSubmitValidate when hasConditions=true and not satisfied', () => {
      store.dispatch(
        setValidationState({
          hasConditions: true,
          satisfied: false,
          message: null,
          index: 0,
        })
      );
      renderDefault({...submittableProps, hasRun: true, hasEdited: true});
      const btn = getSubmitButton();
      expect(btn.dataset.enabled).toBe('false');
      expect(btn.dataset.tooltip).toBe(
        'To submit, your code must meet all goals'
      );
    });

    it('is enabled when the level has already been submitted', () => {
      mockGetCurrentLevel.mockReturnValue({
        id: '1',
        levelNumber: 1,
        status: LevelStatus.submitted,
      });
      renderDefault({...submittableProps, hasRun: false, hasEdited: false});
      expect(getSubmitButton().dataset.enabled).toBe('true');
    });
  });

  describe('feedback message', () => {
    it('renders feedback message when validationMessage is set', () => {
      store.dispatch(
        setValidationState({
          hasConditions: false,
          satisfied: false,
          message: 'Excellent!',
          index: 0,
        })
      );
      renderDefault();
      expect(screen.getByText('Excellent!')).toBeInTheDocument();
    });

    it('does not render feedback when no validationMessage', () => {
      renderDefault();
      expect(
        document.getElementById('instructions-feedback-message')!.children
      ).toHaveLength(1);
    });

    it('focuses feedback div when validationMessage is set and not running', () => {
      store.dispatch(
        setValidationState({
          hasConditions: false,
          satisfied: false,
          message: 'Well done!',
          index: 0,
        })
      );
      renderDefault({isRunning: false});
      const focusTarget = screen
        .getByText('Well done!')
        .closest('[tabindex="-1"]');
      expect(document.activeElement).toBe(focusTarget);
    });

    it('does not focus feedback div when isRunning=true', () => {
      store.dispatch(
        setValidationState({
          hasConditions: false,
          satisfied: false,
          message: 'Well done!',
          index: 0,
        })
      );
      renderDefault({isRunning: true});
      const focusTarget = screen
        .getByText('Well done!')
        .closest('[tabindex="-1"]');
      expect(document.activeElement).not.toBe(focusTarget);
    });
  });

  describe('TTS', () => {
    beforeEach(() => {
      store.dispatch(
        setValidationState({
          hasConditions: false,
          satisfied: false,
          message: 'Great!',
          index: 0,
        })
      );
    });

    it('shows TTS when offerBrowserTts=true, feedback present, hideContinueIfDisabled=false', () => {
      renderDefault({
        levelProperties: makeLevelProperties({offerBrowserTts: true}),
        hideContinueIfDisabled: false,
      });
      expect(screen.getByText('Text to speech')).toBeInTheDocument();
    });

    it('does not show TTS when hideContinueIfDisabled=true', () => {
      renderDefault({
        levelProperties: makeLevelProperties({offerBrowserTts: true}),
        hideContinueIfDisabled: true,
      });
      expect(screen.queryByText('Text to speech')).not.toBeInTheDocument();
    });

    it('does not show TTS when no feedback message', () => {
      store.dispatch(
        setValidationState({
          hasConditions: false,
          satisfied: false,
          message: null,
          index: 0,
        })
      );
      renderDefault({
        levelProperties: makeLevelProperties({offerBrowserTts: true}),
      });
      expect(screen.queryByText('Text to speech')).not.toBeInTheDocument();
    });

    it('does not show TTS when offerBrowserTts=false', () => {
      renderDefault({
        levelProperties: makeLevelProperties({offerBrowserTts: false}),
      });
      expect(screen.queryByText('Text to speech')).not.toBeInTheDocument();
    });
  });

  describe('button text', () => {
    it('renders "Continue to Level 2" when next level has a different number', () => {
      // Default mock: current levelNumber=1, next levelNumber=2.
      renderDefault();
      expect(
        screen.getByRole('button', {name: 'Continue to Level 2'})
      ).toBeInTheDocument();
    });

    it('renders "Continue" when the next level is the parent level (sublevel to parent)', () => {
      mockGetParentLevel.mockReturnValue({id: 2, levelNumber: 2});
      mockGetNextLevel.mockReturnValue({id: 2, levelNumber: 2});
      renderDefault();
      expect(
        screen.getByRole('button', {name: 'Continue'})
      ).toBeInTheDocument();
    });

    it('renders "Continue" when textVariant="simple" and there is a next level', () => {
      renderDefault({textVariant: 'simple'});
      expect(
        screen.getByRole('button', {name: 'Continue'})
      ).toBeInTheDocument();
    });

    it('renders the next level number when on a sublevel and the next level is not the parent', () => {
      mockGetParentLevel.mockReturnValue({id: 3, levelNumber: 3});
      mockGetNextLevel.mockReturnValue({id: 4, levelNumber: 5});
      renderDefault();
      expect(
        screen.getByRole('button', {name: 'Continue to Level 5'})
      ).toBeInTheDocument();
    });

    it("renders the parent's level number when the next level is a sublevel", () => {
      // Next level is a sublevel; its levelNumber is a position within its
      // parent bubble choice level, so the parent's number is shown instead.
      mockGetNextLevel.mockReturnValue({
        id: 5,
        levelNumber: 2,
        parentLevelId: 9,
      });
      mockLevelById.mockReturnValue({id: 9, levelNumber: 4});
      renderDefault();
      expect(
        screen.getByRole('button', {name: 'Continue to Level 4'})
      ).toBeInTheDocument();
      // The parent is looked up by the sublevel's parentLevelId.
      expect(mockLevelById).toHaveBeenCalledWith(expect.anything(), 1, 9);
    });

    it('renders plain "Continue" when the next level is a sublevel whose parent is not found', () => {
      mockGetNextLevel.mockReturnValue({
        id: 5,
        levelNumber: 2,
        parentLevelId: 9,
      });
      mockLevelById.mockReturnValue(undefined);
      renderDefault();
      expect(
        screen.getByRole('button', {name: 'Continue'})
      ).toBeInTheDocument();
    });

    it('renders "Finish" on the last level of a single-lesson unit', () => {
      mockGetNextLevel.mockReturnValue(undefined);
      mockGetLessonCount.mockReturnValue(1);
      renderDefault();
      expect(screen.getByRole('button', {name: 'Finish'})).toBeInTheDocument();
    });

    it('renders "Finish Lesson" on the last level of a multi-lesson unit', () => {
      mockGetNextLevel.mockReturnValue(undefined);
      mockGetLessonCount.mockReturnValue(3);
      renderDefault();
      expect(
        screen.getByRole('button', {name: 'Finish Lesson'})
      ).toBeInTheDocument();
    });

    it('renders "Finish" when textVariant="simple" and there is no next level', () => {
      mockGetNextLevel.mockReturnValue(undefined);
      mockGetLessonCount.mockReturnValue(3);
      renderDefault({textVariant: 'simple'});
      expect(screen.getByRole('button', {name: 'Finish'})).toBeInTheDocument();
    });
  });

  describe('continueButtonColor', () => {
    it('colors Continue in the success green', () => {
      renderDefault({continueButtonColor: 'success'});
      expect(
        screen.getByRole('button', {name: 'Continue to Level 2'})
      ).toHaveAttribute('data-button-color', 'success');
    });

    it("leaves the last level's outlined Finish its own look", () => {
      mockGetNextLevel.mockReturnValue(undefined);
      renderDefault({
        continueButtonColor: 'success',
        levelProperties: makeLevelProperties({useSecondaryFinishButton: true}),
      });
      expect(screen.getByRole('button', {name: 'Finish'})).not.toHaveAttribute(
        'data-button-color'
      );
    });
  });
});
