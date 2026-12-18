import labReducer, {
  onLevelChange,
  setLoadedPredictResponse,
  setProjectSharingMetadata,
  setUpWithLevel,
} from '@cdo/apps/lab2/lab2Redux';
import {LevelProperties, ShareFailure} from '@cdo/apps/lab2/types';

jest.mock('@cdo/apps/lab2/projects/userLevelsApi', () => ({
  getPredictResponse: jest.fn(),
}));
jest.mock('@cdo/apps/lab2/projects/ProjectManagerFactory', () => ({
  __esModule: true,
  default: {getProjectManager: jest.fn(), getProjectManagerForLevel: jest.fn()},
}));

// weblab2 is one of the open-ended project types whose owner can disable
// sharing; spritelab is not, which is what the appName cases check.
const WEBLAB2_LEVEL: LevelProperties = {
  id: 1,
  name: 'Level One',
  appName: 'weblab2',
  usesProjects: true,
};

const FAILURE = {type: 'phone', content: '555-0100'} as ShareFailure;

type LabState = ReturnType<typeof labReducer>;

const reduce = (state: Partial<LabState>, action: {type: string}) =>
  labReducer(state as LabState, action);

// State in which every project is blocked, to show what an empty payload clears.
const ALL_BLOCKED: Partial<LabState> = {
  isBlockedAbuse: true,
  shareFailure: FAILURE,
  projectSharingDisabled: true,
  isTeacherOfProjectOwner: true,
};

describe('setProjectSharingMetadata', () => {
  it('blocks a project whose abuse score has reached the threshold', () => {
    expect(
      reduce(
        {},
        setProjectSharingMetadata({appName: 'weblab2', abuseScore: 15})
      ).isBlockedAbuse
    ).toBe(true);
  });

  it('leaves a project below the threshold unblocked', () => {
    expect(
      reduce(
        {},
        setProjectSharingMetadata({appName: 'weblab2', abuseScore: 14})
      ).isBlockedAbuse
    ).toBe(false);
  });

  it('honors disabled sharing on an open-ended project type', () => {
    expect(
      reduce(
        {},
        setProjectSharingMetadata({appName: 'weblab2', sharingDisabled: true})
      ).projectSharingDisabled
    ).toBe(true);
  });

  it('ignores disabled sharing on any other project type', () => {
    expect(
      reduce(
        {},
        setProjectSharingMetadata({appName: 'spritelab', sharingDisabled: true})
      ).projectSharingDisabled
    ).toBeFalsy();
  });

  it('stores a share failure, and stores its absence as null', () => {
    expect(
      reduce(
        {},
        setProjectSharingMetadata({appName: 'weblab2', shareFailure: FAILURE})
      ).shareFailure
    ).toEqual(FAILURE);
    expect(
      reduce(ALL_BLOCKED, setProjectSharingMetadata({appName: 'weblab2'}))
        .shareFailure
    ).toBeNull();
  });

  // The point of setting the four together: a project that answers nothing
  // must not inherit the last project's answers.
  it('clears every field a payload leaves out', () => {
    const state = reduce(
      ALL_BLOCKED,
      setProjectSharingMetadata({appName: 'weblab2'})
    );

    expect(state.isBlockedAbuse).toBe(false);
    expect(state.shareFailure).toBeNull();
    expect(state.projectSharingDisabled).toBeFalsy();
    expect(state.isTeacherOfProjectOwner).toBeUndefined();
  });
});

describe('onLevelChange', () => {
  it('derives the sharing metadata the same way as setProjectSharingMetadata', () => {
    const state = reduce(
      ALL_BLOCKED,
      onLevelChange({
        levelProperties: WEBLAB2_LEVEL,
        abuseScore: 15,
        sharingDisabled: true,
        isTeacherOfProjectOwner: true,
      })
    );

    expect(state.isBlockedAbuse).toBe(true);
    expect(state.shareFailure).toBeNull();
    expect(state.projectSharingDisabled).toBe(true);
    expect(state.isTeacherOfProjectOwner).toBe(true);
  });

  it('clears the previous project when it carries no project data', () => {
    const state = reduce(
      ALL_BLOCKED,
      onLevelChange({levelProperties: WEBLAB2_LEVEL})
    );

    expect(state.isBlockedAbuse).toBe(false);
    expect(state.shareFailure).toBeNull();
    expect(state.projectSharingDisabled).toBeFalsy();
    expect(state.isTeacherOfProjectOwner).toBeUndefined();
  });
});

describe('setUpWithLevel', () => {
  const PREDICT_LEVEL: LevelProperties = {
    ...WEBLAB2_LEVEL,
    predictSettings: {isPredictLevel: true},
  } as LevelProperties;

  const getPredictResponse = jest.requireMock(
    '@cdo/apps/lab2/projects/userLevelsApi'
  ).getPredictResponse as jest.Mock;
  const getProjectManagerForLevel = jest.requireMock(
    '@cdo/apps/lab2/projects/ProjectManagerFactory'
  ).default.getProjectManagerForLevel as jest.Mock;

  // Runs the thunk and returns the predict responses it loaded, in order.
  async function loadedPredictResponses(
    payload: Parameters<typeof setUpWithLevel>[0]
  ) {
    const dispatched: {type: string; payload?: unknown}[] = [];
    const dispatch = (action: unknown) => {
      if (action && typeof action === 'object' && 'type' in action) {
        dispatched.push(action as {type: string; payload?: unknown});
      }
      return action;
    };
    await setUpWithLevel(payload)(
      dispatch as never,
      (() => ({lab: {}})) as never,
      undefined
    );
    return dispatched
      .filter(action => action.type === setLoadedPredictResponse.type)
      .map(action => action.payload);
  }

  beforeEach(() => {
    getPredictResponse.mockReset().mockResolvedValue('saved answer');
    getProjectManagerForLevel.mockReset().mockResolvedValue(null);
  });

  it('loads the saved predict response on a level that uses no project', async () => {
    const responses = await loadedPredictResponses({
      levelId: 1,
      scriptId: 2,
      levelProperties: {...PREDICT_LEVEL, usesProjects: false},
    });

    expect(getPredictResponse).toHaveBeenCalledWith(1, 2, undefined);
    expect(responses).toEqual(['saved answer']);
    expect(getProjectManagerForLevel).not.toHaveBeenCalled();
  });

  it('clears the predict response on a level that is not a predict level and uses no project', async () => {
    const responses = await loadedPredictResponses({
      levelId: 1,
      scriptId: 2,
      levelProperties: {...WEBLAB2_LEVEL, usesProjects: false},
    });

    expect(getPredictResponse).not.toHaveBeenCalled();
    expect(responses).toEqual(['']);
  });

  it('loads the saved predict response when the lab manages its own project', async () => {
    const responses = await loadedPredictResponses({
      levelId: 1,
      scriptId: 2,
      levelProperties: PREDICT_LEVEL,
      managesOwnProject: true,
    });

    expect(responses).toEqual(['saved answer']);
    expect(getProjectManagerForLevel).not.toHaveBeenCalled();
  });
});
