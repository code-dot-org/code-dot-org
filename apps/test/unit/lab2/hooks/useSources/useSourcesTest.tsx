import {act, renderHook} from '@testing-library/react-hooks';
import React from 'react';
import {Provider} from 'react-redux';
import {Store} from 'redux';

import useSources from '@cdo/apps/lab2/hooks/useSources';
import {setChannel, setProjectSharingMetadata} from '@cdo/apps/lab2/lab2Redux';
import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import ProjectManager from '@cdo/apps/lab2/projects/ProjectManager';
import ProjectManagerFactory from '@cdo/apps/lab2/projects/ProjectManagerFactory';
import {Channel, LevelProperties, ProjectSources} from '@cdo/apps/lab2/types';
import {LifecycleEvent} from '@cdo/apps/lab2/utils/LifecycleNotifier';
import {
  getStore,
  registerReducers,
  restoreRedux,
  stubRedux,
} from '@cdo/apps/redux';

jest.mock('@cdo/apps/lab2/projects/ProjectManagerFactory', () => ({
  __esModule: true,
  default: {
    getProjectManager: jest.fn(),
    getProjectManagerForLevel: jest.fn(),
  },
}));

// Touches the code-studio header DOM; irrelevant here.
jest.mock('@cdo/apps/lab2/hooks/useSources/configureHeader', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockGetProjectManagerForLevel =
  ProjectManagerFactory.getProjectManagerForLevel as jest.Mock;

interface TestSources extends ProjectSources {
  source: string;
  extra?: string;
}

const LEVEL_ONE: LevelProperties = {
  id: 1,
  name: 'Level One',
  appName: 'weblab2',
  isProjectLevel: false,
  usesProjects: true,
};

const LEVEL_TWO: LevelProperties = {...LEVEL_ONE, id: 2, name: 'Level Two'};

const DEFAULT_SOURCES: TestSources = {source: 'default'};
const SAVED_SOURCES: TestSources = {source: 'saved'};
const OWNED_CHANNEL = {isOwner: true} as Channel;

function createFakeProjectManager(
  overrides: {[key: string]: jest.Mock} = {}
): ProjectManager {
  return {
    load: jest
      .fn()
      .mockResolvedValue({sources: SAVED_SOURCES, channel: OWNED_CHANNEL}),
    save: jest.fn(),
    cleanUp: jest.fn().mockResolvedValue(undefined),
    flushSave: jest.fn().mockResolvedValue(undefined),
    getLastChannel: jest.fn().mockReturnValue({isOwner: true}),
    getVersionList: jest.fn().mockResolvedValue([]),
    createCommit: jest.fn().mockResolvedValue(undefined),
    loadSources: jest.fn().mockResolvedValue(SAVED_SOURCES),
    restoreSources: jest.fn().mockResolvedValue(SAVED_SOURCES),
    addSaveStartListener: jest.fn(),
    addSaveSuccessListener: jest.fn(),
    addSaveNoopListener: jest.fn(),
    addSaveFailListener: jest.fn(),
    ...overrides,
  } as unknown as ProjectManager;
}

describe('useSources', () => {
  let store: Store;
  let fakeManager: ProjectManager;

  beforeEach(() => {
    stubRedux();
    registerReducers({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      progress: (state: any = {viewAsUserId: null, scriptId: 11}) => state,
    });
    store = getStore();
    // The registry is a singleton; a manager left over from an earlier test
    // would look like a successor to the compare-and-clear check.
    Lab2Registry.create();
    jest.clearAllMocks();
    fakeManager = createFakeProjectManager();
    mockGetProjectManagerForLevel.mockResolvedValue(fakeManager);
  });

  afterEach(() => {
    restoreRedux();
  });

  const renderUseSources = (
    levelProperties: LevelProperties = LEVEL_ONE,
    options: {
      includeVersionHistory?: boolean;
      computeHasEdited?: (prev: TestSources, next: TestSources) => boolean;
      registerProjectManager?: boolean;
    } = {}
  ) => {
    // renderHook passes initialProps to the wrapper too, hence the prop type.
    const wrapper = ({
      children,
    }: {
      children?: React.ReactNode;
      levelProperties?: LevelProperties;
    }) => <Provider store={store}>{children}</Provider>;
    return renderHook(
      (props: {levelProperties: LevelProperties}) =>
        useSources<TestSources>({
          levelProperties: props.levelProperties,
          defaultSources: DEFAULT_SOURCES,
          ...options,
        }),
      {wrapper, initialProps: {levelProperties}}
    );
  };

  // Drain the microtask queue so in-flight loads settle.
  const flush = () => act(async () => {});

  describe('loading', () => {
    it('loads project sources on mount', async () => {
      const {result} = renderUseSources();
      expect(result.current.isLoading).toBe(true);
      expect(result.current.currentSources).toBeUndefined();

      await flush();

      expect(result.current.isLoading).toBe(false);
      expect(result.current.currentSources).toEqual(SAVED_SOURCES);
      expect(result.current.channel).toEqual(OWNED_CHANNEL);
      expect(result.current.isEditable).toBe(true);
      expect(result.current.hasEdited).toBe(false);
    });

    it('publishes the channel to redux on load (transition bridge)', async () => {
      const dispatchSpy = jest.spyOn(store, 'dispatch');
      renderUseSources();
      await flush();

      expect(dispatchSpy).toHaveBeenCalledWith(setChannel(OWNED_CHANNEL));
    });

    it("publishes the load's sharing metadata", async () => {
      const dispatchSpy = jest.spyOn(store, 'dispatch');
      mockGetProjectManagerForLevel.mockResolvedValueOnce(
        createFakeProjectManager({
          load: jest.fn().mockResolvedValue({
            sources: SAVED_SOURCES,
            channel: OWNED_CHANNEL,
            abuseScore: 15,
            sharingDisabled: true,
            shareFailure: null,
            isTeacherOfProjectOwner: true,
          }),
        })
      );
      renderUseSources();
      await flush();

      expect(dispatchSpy).toHaveBeenCalledWith(
        setProjectSharingMetadata({
          appName: LEVEL_ONE.appName,
          abuseScore: 15,
          sharingDisabled: true,
          shareFailure: null,
          isTeacherOfProjectOwner: true,
        })
      );
    });

    it('publishes empty metadata when the load answered nothing', async () => {
      const dispatchSpy = jest.spyOn(store, 'dispatch');
      renderUseSources();
      await flush();

      expect(dispatchSpy).toHaveBeenCalledWith(
        setProjectSharingMetadata({
          appName: LEVEL_ONE.appName,
          abuseScore: undefined,
          sharingDisabled: undefined,
          shareFailure: undefined,
          isTeacherOfProjectOwner: undefined,
        })
      );
    });

    it('publishes empty metadata for a level without a project', async () => {
      const dispatchSpy = jest.spyOn(store, 'dispatch');
      renderUseSources({...LEVEL_ONE, usesProjects: false});
      await flush();

      expect(dispatchSpy).toHaveBeenCalledWith(
        setProjectSharingMetadata({appName: LEVEL_ONE.appName})
      );
    });

    it('clears the previous level’s metadata before loading the next', async () => {
      mockGetProjectManagerForLevel.mockResolvedValueOnce(
        createFakeProjectManager({
          load: jest.fn().mockResolvedValue({
            sources: SAVED_SOURCES,
            channel: OWNED_CHANNEL,
            isTeacherOfProjectOwner: true,
          }),
        })
      );
      const {rerender} = renderUseSources();
      await flush();

      const dispatchSpy = jest.spyOn(store, 'dispatch');
      // A load that never settles, so only the reset can have cleared it.
      mockGetProjectManagerForLevel.mockResolvedValueOnce(
        createFakeProjectManager({
          load: jest.fn().mockReturnValue(new Promise(() => {})),
        })
      );
      rerender({levelProperties: LEVEL_TWO});
      await flush();

      expect(dispatchSpy).toHaveBeenCalledWith(
        setProjectSharingMetadata({appName: LEVEL_TWO.appName})
      );
    });

    it('refreshes the channel when a save changes it', async () => {
      const {result} = renderUseSources();
      await flush();
      expect(result.current.channel).toBe(OWNED_CHANNEL);

      const renamed = {...OWNED_CHANNEL, name: 'Renamed'} as Channel;
      const listeners = (
        fakeManager.addSaveSuccessListener as jest.Mock
      ).mock.calls.map(([listener]) => listener);
      act(() => listeners.forEach(listener => listener(renamed)));

      expect(result.current.channel).toEqual(renamed);
    });

    it('falls back to defaultSources when the project has none', async () => {
      (fakeManager.load as jest.Mock).mockResolvedValue({sources: undefined});
      const {result} = renderUseSources();
      await flush();

      expect(result.current.currentSources).toEqual(DEFAULT_SOURCES);
    });

    it('loads nothing for a level without a project', async () => {
      const {result} = renderUseSources({...LEVEL_ONE, usesProjects: false});
      await flush();

      expect(mockGetProjectManagerForLevel).not.toHaveBeenCalled();
      expect(result.current.projectManager).toBeNull();
      expect(result.current.currentSources).toBeUndefined();
      expect(result.current.isEditable).toBe(false);
    });

    it('surfaces load errors', async () => {
      const error = new Error('load failed');
      (fakeManager.load as jest.Mock).mockRejectedValue(error);
      const {result} = renderUseSources();
      await flush();

      expect(result.current.loadError).toBe(error);
      expect(result.current.isLoading).toBe(false);
    });
  });

  describe('updateSources', () => {
    it('updates state and saves', async () => {
      const {result} = renderUseSources();
      await flush();

      act(() => result.current.updateSources({source: 'edited'}));

      expect(result.current.currentSources).toEqual({source: 'edited'});
      expect(result.current.hasEdited).toBe(true);
      expect(fakeManager.save).toHaveBeenCalledWith({source: 'edited'}, false);
    });

    it('is a no-op for deep-equal sources', async () => {
      const {result} = renderUseSources();
      await flush();

      act(() => result.current.updateSources({...SAVED_SOURCES}));

      expect(result.current.hasEdited).toBe(false);
      expect(fakeManager.save).not.toHaveBeenCalled();
    });

    it('resolves updaters against the latest sources, not stale state', async () => {
      const {result} = renderUseSources();
      await flush();

      // Two partial updates before any re-render: the second must see the
      // first's write, or it would silently revert it.
      act(() => {
        result.current.updateSources(prev => ({...prev, source: 'edited'}));
        result.current.updateSources(
          prev => ({...prev, extra: 'kept'} as TestSources)
        );
      });

      expect(result.current.currentSources).toEqual({
        source: 'edited',
        extra: 'kept',
      });
    });

    it('drops an update that lands while a reload has cleared the sources', async () => {
      const {result, rerender} = renderUseSources();
      await flush();
      expect(result.current.currentSources).toEqual(SAVED_SOURCES);

      // The next level's load never settles; its start has already
      // cleared the sources, as it does before the old view unmounts.
      (fakeManager.load as jest.Mock).mockReturnValue(new Promise(() => {}));
      rerender({levelProperties: LEVEL_TWO});
      await flush();
      expect(result.current.currentSources).toBeUndefined();

      expect(() =>
        act(() => {
          result.current.updateSources(prev => ({...prev, source: 'late'}));
        })
      ).not.toThrow();
      expect(fakeManager.save).not.toHaveBeenCalled();
      expect(result.current.currentSources).toBeUndefined();
    });

    it('ignores updates when the viewer is not the project owner', async () => {
      (fakeManager.load as jest.Mock).mockResolvedValue({
        sources: SAVED_SOURCES,
        channel: {isOwner: false},
      });
      const {result} = renderUseSources();
      await flush();

      expect(result.current.isEditable).toBe(false);
      act(() => result.current.updateSources({source: 'edited'}));

      expect(result.current.currentSources).toEqual(SAVED_SOURCES);
      expect(fakeManager.save).not.toHaveBeenCalled();
    });

    it('ignores updates in widget view', async () => {
      const {result} = renderUseSources({...LEVEL_ONE, widgetView: true});
      await flush();

      expect(result.current.isEditable).toBe(false);
      act(() => result.current.updateSources({source: 'edited'}));

      expect(fakeManager.save).not.toHaveBeenCalled();
    });

    it('ignores updates when the project is frozen', async () => {
      (fakeManager.load as jest.Mock).mockResolvedValue({
        sources: SAVED_SOURCES,
        channel: {isOwner: true, frozen: true},
      });
      const {result} = renderUseSources();
      await flush();

      expect(result.current.isEditable).toBe(false);
      act(() => result.current.updateSources({source: 'edited'}));

      expect(fakeManager.save).not.toHaveBeenCalled();
    });
  });

  describe('computeHasEdited', () => {
    it('lets the lab decide which changes count as edits', async () => {
      const {result} = renderUseSources(LEVEL_ONE, {
        computeHasEdited: (prev, next) => prev.source !== next.source,
      });
      await flush();

      // An exempt change (e.g. viewport-only) saves without marking edited.
      act(() => result.current.patchSources({extra: 'viewport'}));
      expect(fakeManager.save).toHaveBeenCalled();
      expect(result.current.hasEdited).toBe(false);

      act(() => result.current.patchSources({source: 'edited'}));
      expect(result.current.hasEdited).toBe(true);
    });
  });

  describe('patchSources', () => {
    it('shallow-merges patches into the latest sources', async () => {
      const {result} = renderUseSources();
      await flush();

      act(() => {
        result.current.patchSources({extra: 'added'});
        result.current.patchSources({source: 'edited'});
      });

      expect(result.current.currentSources).toEqual({
        source: 'edited',
        extra: 'added',
      });
      expect(fakeManager.save).toHaveBeenLastCalledWith(
        {source: 'edited', extra: 'added'},
        false
      );
    });
  });

  describe('lifecycle', () => {
    it('a superseded load cannot resurrect its sources', async () => {
      // Level one's load hangs until we resolve it by hand.
      let resolveLevelOneLoad = (value: unknown) => value;
      const levelOneManager = createFakeProjectManager({
        load: jest.fn(
          () => new Promise(resolve => (resolveLevelOneLoad = resolve))
        ),
      });
      const levelTwoManager = createFakeProjectManager({
        load: jest.fn().mockResolvedValue({
          sources: {source: 'level two'},
          channel: {isOwner: true},
        }),
      });
      mockGetProjectManagerForLevel
        .mockResolvedValueOnce(levelOneManager)
        .mockResolvedValueOnce(levelTwoManager);

      const {result, rerender} = renderUseSources();
      await flush(); // level one: manager created, load in flight

      rerender({levelProperties: LEVEL_TWO});
      await flush(); // level two loads to completion
      expect(result.current.currentSources).toEqual({source: 'level two'});

      // The stale load resolving late must not clobber level two.
      await act(async () => {
        resolveLevelOneLoad({sources: {source: 'level one'}});
      });
      expect(result.current.currentSources).toEqual({source: 'level two'});
    });

    it('cleans up the previous manager when the level changes', async () => {
      const {rerender} = renderUseSources();
      await flush();

      const levelTwoManager = createFakeProjectManager();
      mockGetProjectManagerForLevel.mockResolvedValue(levelTwoManager);
      rerender({levelProperties: LEVEL_TWO});
      await flush();

      expect(fakeManager.cleanUp).toHaveBeenCalled();
    });

    it('resets hasEdited when a new level loads', async () => {
      const {result, rerender} = renderUseSources();
      await flush();
      act(() => result.current.updateSources({source: 'edited'}));
      expect(result.current.hasEdited).toBe(true);

      rerender({levelProperties: LEVEL_TWO});
      await flush();

      expect(result.current.hasEdited).toBe(false);
    });

    it('flushes pending saves on unmount', async () => {
      const {unmount} = renderUseSources();
      await flush();

      unmount();

      expect(fakeManager.cleanUp).toHaveBeenCalled();
    });
  });

  describe('registry', () => {
    const registered = () => Lab2Registry.getInstance().getProjectManager();

    it('stays out of the registry when opted out', async () => {
      renderUseSources(LEVEL_ONE, {registerProjectManager: false});
      await flush();

      expect(registered()).toBeNull();
    });

    it('registers the manager once it exists', async () => {
      renderUseSources();
      expect(registered()).toBeNull();

      await flush();

      expect(registered()).toBe(fakeManager);
    });

    it('swaps the registered manager when the level changes', async () => {
      const levelTwoManager = createFakeProjectManager();
      const {rerender} = renderUseSources();
      await flush();

      mockGetProjectManagerForLevel.mockResolvedValue(levelTwoManager);
      rerender({levelProperties: LEVEL_TWO});
      await flush();

      expect(registered()).toBe(levelTwoManager);
    });

    it('keeps the outgoing manager registered until its saves have flushed', async () => {
      // beforeunload reaches unsaved work only through the registry, so
      // unregistering before the flush lands would strand it.
      let finishCleanUp = () => {};
      const levelOneManager = createFakeProjectManager({
        cleanUp: jest.fn(
          () => new Promise<void>(resolve => (finishCleanUp = () => resolve()))
        ),
      });
      mockGetProjectManagerForLevel.mockResolvedValue(levelOneManager);

      const {rerender} = renderUseSources();
      await flush();
      expect(registered()).toBe(levelOneManager);

      mockGetProjectManagerForLevel.mockResolvedValue(fakeManager);
      rerender({levelProperties: LEVEL_TWO});
      await flush(); // level two's load is parked on level one's cleanUp

      expect(levelOneManager.cleanUp).toHaveBeenCalled();
      expect(registered()).toBe(levelOneManager);

      await act(async () => finishCleanUp());

      expect(registered()).toBe(fakeManager);
    });

    it('does not register a manager whose level has already been left', async () => {
      // The outgoing hook's factory lookup can resolve after lab2Redux has
      // registered the incoming level's manager and before the outgoing view
      // unmounts, when nothing has yet cancelled the stale load.
      let finishLookup = (manager: ProjectManager) => {};
      const outgoingManager = createFakeProjectManager();
      mockGetProjectManagerForLevel.mockReturnValue(
        new Promise<ProjectManager>(resolve => (finishLookup = resolve))
      );

      renderUseSources();
      await flush(); // the lookup is parked

      // Navigation to a level owned by lab2Redux, which registers its own.
      const incomingManager = createFakeProjectManager();
      Lab2Registry.getInstance()
        .getLifecycleNotifier()
        .notify(LifecycleEvent.LevelLoadStarted, LEVEL_TWO.id);
      Lab2Registry.getInstance().setProjectManager(incomingManager);

      await act(async () => finishLookup(outgoingManager));

      expect(registered()).toBe(incomingManager);
    });

    it('clears its own manager on unmount', async () => {
      const {unmount} = renderUseSources();
      await flush();

      unmount();

      expect(registered()).toBeNull();
    });

    it('leaves a successor manager alone when unmounting after it', async () => {
      // A lab whose view unmounts only once the next level has loaded would
      // otherwise unregister the manager that level just registered.
      const {unmount} = renderUseSources();
      await flush();

      const successor = createFakeProjectManager();
      Lab2Registry.getInstance().setProjectManager(successor);
      unmount();

      expect(registered()).toBe(successor);
    });
  });

  describe('version history', () => {
    it('is editable when the project has no versions yet', async () => {
      const {result} = renderUseSources(LEVEL_ONE, {
        includeVersionHistory: true,
      });
      await flush();

      expect(result.current.versionList).toEqual([]);
      expect(result.current.isEditable).toBe(true);
    });

    it('is editable when viewing the latest version, not an older one', async () => {
      (fakeManager.getVersionList as jest.Mock).mockResolvedValue([
        {versionId: 'v1', isLatest: false},
        {versionId: 'v2', isLatest: true},
      ]);
      const {result} = renderUseSources(LEVEL_ONE, {
        includeVersionHistory: true,
      });
      await flush();
      expect(result.current.currentVersion).toBe('v2');
      expect(result.current.isEditable).toBe(true);

      await act(async () => result.current.previewVersion('v1'));

      expect(result.current.isEditable).toBe(false);
    });

    it('createCommit delegates to the manager and refreshes versions', async () => {
      const {result} = renderUseSources(LEVEL_ONE, {
        includeVersionHistory: true,
      });
      await flush();
      (fakeManager.getVersionList as jest.Mock).mockClear();

      await act(async () => result.current.createCommit('  a commit  '));

      expect(fakeManager.createCommit).toHaveBeenCalledWith('a commit');
      expect(fakeManager.getVersionList).toHaveBeenCalled();
      expect(result.current.isLoading).toBe(false);
    });

    it('createCommit resets loading when the manager rejects', async () => {
      // e.g. the project has no saved version to attach the commit to.
      (fakeManager.createCommit as jest.Mock).mockRejectedValue(
        new Error('Cannot create a commit: the project has no saved version')
      );
      const {result} = renderUseSources(LEVEL_ONE, {
        includeVersionHistory: true,
      });
      await flush();

      await act(async () => {
        await expect(result.current.createCommit('a commit')).rejects.toThrow(
          'no saved version'
        );
      });

      expect(result.current.isLoading).toBe(false);
    });

    it('restoring or committing a version does not reset hasEdited', async () => {
      (fakeManager.getVersionList as jest.Mock).mockResolvedValue([
        {versionId: 'v1', isLatest: true},
      ]);
      const {result} = renderUseSources(LEVEL_ONE, {
        includeVersionHistory: true,
      });
      await flush();
      act(() => result.current.updateSources({source: 'edited'}));
      expect(result.current.hasEdited).toBe(true);

      await act(async () => result.current.createCommit('a commit'));
      expect(result.current.hasEdited).toBe(true);

      await act(async () => result.current.restoreVersion('v1'));
      expect(result.current.hasEdited).toBe(true);
    });

    it('createCommit with a blank description is a no-op', async () => {
      const {result} = renderUseSources(LEVEL_ONE, {
        includeVersionHistory: true,
      });
      await flush();

      await act(async () => result.current.createCommit('   '));

      expect(fakeManager.createCommit).not.toHaveBeenCalled();
      expect(result.current.isLoading).toBe(false);
    });
  });

  describe('startOver', () => {
    it('saves the start sources as ProjectSources even when the level stores them bare', async () => {
      const bare = {folders: {}, files: {}};
      const {result} = renderUseSources({
        ...LEVEL_ONE,
        startSources: bare,
      } as LevelProperties);
      await flush();

      act(() => result.current.startOver());

      expect(fakeManager.save).toHaveBeenCalledWith({source: bare}, true);
      expect(result.current.currentSources).toEqual({source: bare});
    });

    it('resets to start sources and force-saves', async () => {
      const startSources = {source: 'start'};
      const {result} = renderUseSources({...LEVEL_ONE, startSources});
      await flush();

      act(() => result.current.startOver());

      expect(result.current.currentSources).toEqual(startSources);
      expect(fakeManager.save).toHaveBeenCalledWith(startSources, true);
      expect(result.current.hasEdited).toBe(false);
    });
  });

  describe('viewing an exemplar', () => {
    let appOptions: HTMLScriptElement;

    beforeEach(() => {
      appOptions = document.createElement('script');
      appOptions.setAttribute(
        'data-appoptions',
        JSON.stringify({isViewingExemplar: true})
      );
      document.body.appendChild(appOptions);
    });

    afterEach(() => appOptions.remove());

    it("builds no project manager, so nothing can be written to the viewer's project", async () => {
      const {result} = renderUseSources();
      await flush();

      expect(mockGetProjectManagerForLevel).not.toHaveBeenCalled();
      expect(result.current.projectManager).toBeNull();
      expect(result.current.isEditable).toBe(false);
    });

    it('saves nothing when the lab updates sources', async () => {
      const {result} = renderUseSources();
      await flush();

      act(() => result.current.updateSources({source: 'edited'}));

      expect(fakeManager.save).not.toHaveBeenCalled();
    });
  });
});
