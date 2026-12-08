import {render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import {Provider} from 'react-redux';
import {Store} from 'redux';

import {LevelStep as LevelStepContent} from '@cdo/apps/adaptive/types';
import LevelStep from '@cdo/apps/adaptive/views/steps/LevelStep';
import {LevelProperties} from '@cdo/apps/lab2/types';
import {
  getStore,
  registerReducers,
  restoreRedux,
  stubRedux,
} from '@cdo/apps/redux';

let mockProgress: {steps: {[stepId: string]: {status?: string}}} = {
  steps: {},
};
let mockBuildRequested = false;
const mockSetBuildRequested = jest.fn();
let mockAiAvailable = false;
let mockIsViewingStudent = false;

jest.mock('@cdo/apps/adaptive/ai/access', () => ({
  isAdaptiveAiAvailable: () => mockAiAvailable,
}));
jest.mock('@cdo/apps/adaptive/views/PathwayContext', () => ({
  usePathwayContext: () => ({
    buildRequested: mockBuildRequested,
    setBuildRequested: mockSetBuildRequested,
    pathway: {
      id: 'test-pathway',
      title: 'Test',
      project: {templateLevelName: 'tmpl'},
    },
    checkpoint: {id: 'ck', title: 'CK', steps: []},
    statusMap: {},
    progress: mockProgress,
    isViewingStudent: mockIsViewingStudent,
    isReadonly: mockIsViewingStudent,
    saveGeneratedInstructions: jest.fn(),
    aiContext: undefined,
  }),
}));

jest.mock('@cdo/apps/adaptive/views/steps/useStepInstructions', () => ({
  useStepInstructions: () => ({
    instructions: 'Do the thing.',
    isResolved: true,
  }),
}));

jest.mock('@cdo/apps/adaptive/ai/tutorContext', () => ({
  buildTutorContext: () => 'context',
}));

jest.mock('@cdo/apps/adaptive/project/projectInfo', () => ({
  projectInfoFromChannel: () => ({name: undefined, description: undefined}),
}));

// Mutable per test; reset to a loaded, editable, never-saved project.
const sourcesState = {
  isLoading: false,
  isEditable: true,
  hasEdited: false,
  currentSources: {source: ''},
  channel: undefined as unknown,
  projectManager: null as unknown,
  loadError: undefined,
  updateSources: jest.fn(),
};
const baseSourcesState = {...sourcesState};
const sourcesCalls: {registerProjectManager?: boolean}[] = [];
jest.mock('@cdo/apps/lab2/hooks/useSources', () => ({
  __esModule: true,
  default: (options: {registerProjectManager?: boolean}) => {
    sourcesCalls.push({registerProjectManager: options.registerProjectManager});
    return sourcesState;
  },
}));

const generateCalls: {
  shouldGenerate: boolean | undefined;
  sources?: unknown;
}[] = [];
jest.mock('@cdo/apps/adaptive/views/steps/useGenerateProject', () => ({
  useGenerateProject: (options: {
    shouldGenerate: boolean | undefined;
    sources?: unknown;
  }) => {
    generateCalls.push({
      shouldGenerate: options.shouldGenerate,
      sources: options.sources,
    });
    return {isResolved: options.shouldGenerate === false};
  },
}));

jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      setProjectManager: jest.fn(),
      clearProjectManager: jest.fn(),
    }),
  },
}));

jest.mock('@cdo/apps/lab2/redux/lab2ProjectRedux', () => ({
  resetProjectMetadata: () => ({type: 'lab2Project/resetProjectMetadata'}),
}));

// lab2EntryPoints lives at apps/lab2EntryPoints.ts (outside apps/src/), so
// it cannot be referenced via the @cdo/apps/ alias. Resolve with a path
// relative to this test file (5 directories up from apps/test/unit/adaptive/views/steps/).
//
// TestView is defined inside the factory to avoid jest hoisting problems: jest.mock
// calls are hoisted above variable declarations, so any const defined in the module
// body would be uninitialized when the factory runs.
jest.mock('../../../../../lab2EntryPoints', () => {
  const React = require('react');
  // Renders the flags under test as visible text for assertion.
  function TestView({
    levelProperties,
  }: {
    levelProperties: {
      hideNonInstructionTabs?: boolean;
      spotlightInstructions?: boolean;
      disableAiTutorWelcome?: boolean;
      aiTutorModelParameters?: {selectedModelId: string};
    };
  }) {
    const tutor = levelProperties?.aiTutorModelParameters;
    const navigation = React.useContext(
      require('@cdo/apps/lab2/views/components/Instructions/ExternalNavigationContext')
        .ExternalNavigationContext
    );
    return React.createElement(
      'div',
      null,
      React.createElement(
        'p',
        null,
        `hide tabs: ${String(levelProperties?.hideNonInstructionTabs)}`
      ),
      React.createElement(
        'p',
        null,
        `spotlight: ${String(levelProperties?.spotlightInstructions)}`
      ),
      React.createElement(
        'p',
        null,
        `no welcome: ${String(levelProperties?.disableAiTutorWelcome)}`
      ),
      React.createElement(
        'p',
        null,
        `tutor: ${tutor ? tutor.selectedModelId : 'default'}`
      ),
      React.createElement(
        'p',
        null,
        `continue: ${
          navigation?.enabled === undefined
            ? 'lab decides'
            : navigation.enabled
            ? 'enabled'
            : 'disabled'
        }`
      )
    );
  }
  return {
    lab2EntryPoints: {
      weblab2: {view: TestView},
      spritelab: {view: TestView, managesOwnProject: true},
    },
  };
});

// Suppress Suspense-related console output in tests.
jest.mock('@cdo/apps/lab2/views/Loading', () => ({
  __esModule: true,
  default: () => <div>Loading...</div>,
}));

function makeLevelStep(
  levelPropertiesOverrides: Partial<LevelProperties> = {}
): LevelStepContent {
  return {
    id: 'step-1',
    kind: 'level',
    title: 'Step 1',
    level: 'test-level',
    levelProperties: {
      id: 1,
      name: 'test-level',
      appName: 'weblab2' as LevelProperties['appName'],
      ...levelPropertiesOverrides,
    },
  } as unknown as LevelStepContent;
}

describe('LevelStep (LevelPlayer)', () => {
  let store: Store;

  beforeEach(() => {
    stubRedux();
    registerReducers({});
    store = getStore();
  });

  afterEach(() => {
    mockProgress = {steps: {}};
    mockBuildRequested = false;
    mockAiAvailable = false;
    mockIsViewingStudent = false;
    restoreRedux();
    jest.clearAllMocks();
    Object.assign(sourcesState, baseSourcesState);
    generateCalls.length = 0;
    sourcesCalls.length = 0;
  });

  function renderStep(step = makeLevelStep(), buildRequested = false) {
    mockBuildRequested = buildRequested;
    return render(
      <Provider store={store}>
        <LevelStep
          step={step}
          continueLabel="Continue"
          onComplete={jest.fn()}
        />
      </Provider>
    );
  }

  it("gives the tutor the shell's model only while the shell makes AI calls", () => {
    renderStep();
    expect(screen.getByText('tutor: default')).toBeInTheDocument();
    mockAiAvailable = true;
    renderStep();
    expect(
      screen.getByText('tutor: gemini-3.5-flash-lite')
    ).toBeInTheDocument();
  });

  it('keeps Continue on a checked step locked for the student and open for a teacher viewing them', () => {
    mockAiAvailable = true;
    const checked = {
      ...makeLevelStep(),
      project: true,
      validation: {condition: 'Has a heading.', measures: {skillId: 'build'}},
    } as LevelStepContent;

    const {unmount} = renderStep(checked);
    expect(screen.getByText('continue: disabled')).toBeInTheDocument();
    unmount();

    mockIsViewingStudent = true;
    renderStep(checked);
    expect(screen.getByText('continue: enabled')).toBeInTheDocument();
  });

  it('registers its project manager only for a lab that does not load its own', () => {
    const {unmount} = renderStep();
    expect(sourcesCalls).toEqual([{registerProjectManager: true}]);
    unmount();
    sourcesCalls.length = 0;

    renderStep(makeLevelStep({appName: 'spritelab'}));
    expect(sourcesCalls).toEqual([{registerProjectManager: false}]);
  });

  it('mounts a level that uses no project without waiting for sources', () => {
    sourcesState.currentSources = undefined as unknown as {source: string};
    const {unmount} = renderStep();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    unmount();

    renderStep(makeLevelStep({usesProjects: false}));
    expect(screen.queryByText('Loading...')).toBeNull();
    expect(screen.getByText(/continue:/)).toBeInTheDocument();
  });

  it("leaves Continue to the lab's own rules on a step that is not checked", () => {
    renderStep();
    expect(screen.getByText('continue: lab decides')).toBeInTheDocument();
  });

  it('sets hideNonInstructionTabs on viewProperties passed to the lab view', () => {
    renderStep();
    expect(screen.getByText('hide tabs: true')).toBeInTheDocument();
  });

  it('suppresses the tutor welcome on a pathway level and on the project', () => {
    renderStep();
    expect(screen.getByText('no welcome: true')).toBeInTheDocument();
    renderStep({...makeLevelStep(), id: 'project', project: true});
    expect(screen.getAllByText('no welcome: true')).toHaveLength(2);
  });

  it('spotlights the instructions on a step with no progress', () => {
    renderStep();
    expect(screen.getByText('spotlight: true')).toBeInTheDocument();
  });

  it('does not spotlight the instructions on a step already started', () => {
    mockProgress = {steps: {'step-1': {status: 'started'}}};
    renderStep();
    expect(screen.getByText('spotlight: false')).toBeInTheDocument();
  });

  describe('generating the project', () => {
    const projectStep = () =>
      ({
        ...makeLevelStep(),
        project: true,
        projectPrompt: 'A one-page site.',
      } as LevelStepContent);
    const lastDecision = () => generateCalls[generateCalls.length - 1];
    const loaded = () => {
      sourcesState.channel = {id: 'c', labConfig: {}};
      sourcesState.projectManager = {};
    };

    it('never generates on a step without a project prompt, and leaves a build request for the step that has one', () => {
      renderStep(makeLevelStep(), true);
      expect(lastDecision()).toMatchObject({shouldGenerate: false});
      expect(mockSetBuildRequested).not.toHaveBeenCalled();
      expect(screen.getByText('hide tabs: true')).toBeInTheDocument();
    });

    it('does not generate when the student did not ask for a build', () => {
      loaded();
      renderStep(projectStep());
      expect(lastDecision()).toMatchObject({shouldGenerate: false});
      expect(mockSetBuildRequested).not.toHaveBeenCalled();
    });

    it('spends the build request it takes', () => {
      loaded();
      renderStep(projectStep(), true);
      expect(lastDecision()).toMatchObject({shouldGenerate: true});
      expect(mockSetBuildRequested).toHaveBeenCalledWith(false);
    });

    it('does not decide until the project has loaded, and waits for it', () => {
      sourcesState.isLoading = true;
      renderStep(projectStep(), true);
      expect(lastDecision()).toMatchObject({shouldGenerate: undefined});
      expect(screen.getByText('Loading...')).toBeInTheDocument();
    });

    it('generates for the owner once the project has loaded, over the project when the level has no template', () => {
      loaded();
      renderStep(projectStep(), true);
      expect(lastDecision()).toEqual({
        shouldGenerate: true,
        sources: sourcesState.currentSources,
      });
    });

    it("builds over the template's start sources, not the project as it stands", () => {
      loaded();
      const template = {files: {}, folders: {}};
      const step = projectStep();
      step.levelProperties = {
        ...step.levelProperties,
        templateSources: template,
      } as LevelProperties;
      renderStep(step, true);
      expect(lastDecision()).toEqual({
        shouldGenerate: true,
        sources: {source: template},
      });
    });

    it('generates again over saved work and after an earlier generation', () => {
      loaded();
      sourcesState.channel = {
        id: 'c',
        labConfig: {adaptive: {generationTraceId: 'ab'.repeat(16)}},
      };
      renderStep(projectStep(), true);
      expect(lastDecision()).toMatchObject({shouldGenerate: true});
    });

    it('does not generate for anyone but the owner', () => {
      loaded();
      sourcesState.isEditable = false;
      renderStep(projectStep(), true);
      expect(lastDecision()).toMatchObject({shouldGenerate: false});
    });
  });
});
