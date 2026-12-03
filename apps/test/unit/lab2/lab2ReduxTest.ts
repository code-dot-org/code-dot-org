import labReducer, {
  onLevelChange,
  setProjectSharingMetadata,
} from '@cdo/apps/lab2/lab2Redux';
import {LevelProperties, ShareFailure} from '@cdo/apps/lab2/types';

// weblab2 is one of the open-ended project types whose owner can disable
// sharing; spritelab is not, which is what the appName cases turn on.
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

  it('leaves the level and its sources alone', () => {
    const state = reduce(
      {levelProperties: WEBLAB2_LEVEL, initialSources: {source: 'saved'}},
      setProjectSharingMetadata({appName: 'weblab2'})
    );

    expect(state.levelProperties).toEqual(WEBLAB2_LEVEL);
    expect(state.initialSources).toEqual({source: 'saved'});
  });
});

describe('onLevelChange', () => {
  it('derives the sharing metadata the same way', () => {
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
