import {render} from '@testing-library/react';
import React from 'react';

import LabMetricsReporter from '@cdo/apps/lab2/Lab2MetricsReporter';
import {ChannelsStore} from '@cdo/apps/lab2/projects/ChannelsStore';
import ProjectManager from '@cdo/apps/lab2/projects/ProjectManager';
import {SourcesStore} from '@cdo/apps/lab2/projects/SourcesStore';
import {ProjectSources} from '@cdo/apps/lab2/types';
import useDeleteAssetWhenUnreferenced, {
  DELETE_RETRY_MS,
} from '@cdo/apps/p5lab/spritelab/lab2/views/useDeleteAssetWhenUnreferenced';

jest.mock('@cdo/apps/redux', () => {
  const propsByKey: Record<string, Record<string, unknown>> = {};
  const store = {
    getState: () => ({
      animationList: {orderedKeys: Object.keys(propsByKey), propsByKey},
    }),
  };
  return {getStore: () => store, mockPropsByKey: propsByKey};
});
const propsByKey = (
  jest.requireMock('@cdo/apps/redux') as {
    mockPropsByKey: Record<string, Record<string, unknown>>;
  }
).mockPropsByKey;
const httpDelete = jest.fn((...args: unknown[]) => Promise.resolve());
jest.mock('@cdo/apps/util/HttpClient', () => ({
  __esModule: true,
  default: {delete: (...args: unknown[]) => httpDelete(...args)},
}));

// A stand-in project manager. `settle(saved, waiting)` acts as a save that
// has finished, leaving `saved` on the server and `waiting` still to be
// saved.
const newManager = () => ({
  saved: {} as unknown,
  waiting: undefined as unknown,
  certain: true,
  isOwner: true,
  listeners: [] as (() => void)[],
  getChannelId: () => 'chan',
  getLastChannel() {
    return {isOwner: this.isOwner};
  },
  getSettledSources() {
    return this.certain
      ? {saved: this.saved, waiting: this.waiting}
      : undefined;
  },
  addSourcesSettledListener(listener: () => void) {
    this.listeners.push(listener);
  },
  settle(saved: unknown, waiting?: unknown) {
    this.saved = saved;
    this.waiting = waiting;
    this.certain = true;
    this.listeners.forEach(listener => listener());
  },
});
let manager = newManager();
let currentManager: unknown = manager;
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {getInstance: () => ({getProjectManager: () => currentManager})},
}));

const FILE = '/v3/assets/chan/old.png';
const naming = (url: string) => ({
  animations: {propsByKey: {k1: {sourceUrl: url}}},
});

function deleter() {
  let deleteAsset: (url?: string) => Promise<boolean> = () =>
    Promise.resolve(false);
  const Probe = () => {
    deleteAsset = useDeleteAssetWhenUnreferenced();
    return null;
  };
  render(<Probe />);
  return (url?: string) => deleteAsset(url);
}

describe('useDeleteAssetWhenUnreferenced', () => {
  beforeEach(() => {
    Object.keys(propsByKey).forEach(key => delete propsByKey[key]);
    httpDelete.mockClear();
    // A fresh manager per test, so files one test leaves waiting are not
    // checked in the next.
    manager = newManager();
    currentManager = manager;
  });

  it('deletes at once a file that no sources name', async () => {
    await expect(deleter()(`${FILE}?t=1`)).resolves.toBe(true);
    expect(httpDelete.mock.calls).toEqual([[FILE, true]]);
  });

  it('waits for a save that no longer names the file', async () => {
    manager.saved = naming(FILE);
    const deleted = deleter()(FILE);
    expect(httpDelete).not.toHaveBeenCalled();
    manager.settle(naming(FILE));
    expect(httpDelete).not.toHaveBeenCalled();
    manager.settle(naming('/v3/assets/chan/new.png'));
    expect(httpDelete.mock.calls).toEqual([[FILE, true]]);
    await expect(deleted).resolves.toBe(true);
  });

  it('keeps a file that the sources waiting to be saved name', () => {
    manager.waiting = naming(FILE);
    deleter()(FILE);
    manager.settle({}, naming(FILE));
    expect(httpDelete).not.toHaveBeenCalled();
  });

  it('deletes nothing while the manager cannot say what the server holds', async () => {
    manager.certain = false;
    const deleted = deleter()(FILE);
    expect(httpDelete).not.toHaveBeenCalled();
    manager.settle({});
    expect(httpDelete.mock.calls).toEqual([[FILE, true]]);
    await expect(deleted).resolves.toBe(true);
  });

  it('matches the whole file name, under any query', () => {
    manager.saved = naming(`${FILE}2`);
    const deleteAsset = deleter();
    deleteAsset(FILE);
    expect(httpDelete.mock.calls).toEqual([[FILE, true]]);
    httpDelete.mockClear();
    manager.saved = naming(`${FILE}?t=2`);
    deleteAsset(`${FILE}?t=1`);
    expect(httpDelete).not.toHaveBeenCalled();
  });

  it('keeps a file named in JSON that the sources hold as a string', () => {
    manager.saved = {source: JSON.stringify(naming(FILE))};
    deleter()(FILE);
    expect(httpDelete).not.toHaveBeenCalled();
  });

  it('leaves a file an image points at, under any query', async () => {
    propsByKey.k1 = {sourceUrl: `${FILE}?t=2`};
    await expect(deleter()(`${FILE}?t=1`)).resolves.toBe(false);
    expect(httpDelete).not.toHaveBeenCalled();
  });

  it('keeps a file an image points at again before the save, and stops waiting on it', async () => {
    manager.saved = naming(FILE);
    const deleted = deleter()(FILE);
    propsByKey.k1 = {sourceUrl: `${FILE}?t=3`};
    manager.settle({});
    await expect(deleted).resolves.toBe(false);
    delete propsByKey.k1;
    manager.settle({});
    expect(httpDelete).not.toHaveBeenCalled();
  });

  it('refuses files of another project, and files of a project the user does not own', async () => {
    const deleteAsset = deleter();
    await expect(deleteAsset('/v3/assets/other/old.png')).resolves.toBe(false);
    manager.isOwner = false;
    await expect(deleteAsset(FILE)).resolves.toBe(false);
    expect(httpDelete).not.toHaveBeenCalled();
  });

  it('deletes a file once when asked under two queries', async () => {
    manager.saved = naming(FILE);
    const deleteAsset = deleter();
    const first = deleteAsset(`${FILE}?t=1`);
    const second = deleteAsset(`${FILE}?t=2`);
    manager.settle({});
    expect(httpDelete.mock.calls).toEqual([[FILE, true]]);
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
  });

  describe('when a delete fails', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('tries again when the next save finishes', async () => {
      httpDelete.mockRejectedValueOnce(new Error('503'));
      const deleted = deleter()(FILE);
      await jest.advanceTimersByTimeAsync(0);
      expect(httpDelete).toHaveBeenCalledTimes(1);
      manager.settle({});
      await expect(deleted).resolves.toBe(true);
      expect(httpDelete).toHaveBeenCalledTimes(2);
    });

    it('tries again after a wait when no save finishes', async () => {
      httpDelete.mockRejectedValueOnce(new Error('503'));
      const deleted = deleter()(FILE);
      await jest.advanceTimersByTimeAsync(DELETE_RETRY_MS - 1);
      expect(httpDelete).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      await expect(deleted).resolves.toBe(true);
      expect(httpDelete).toHaveBeenCalledTimes(2);
    });

    it('resolves false after the third failed try', async () => {
      httpDelete.mockRejectedValue(new Error('503'));
      const deleted = deleter()(FILE);
      let answer: boolean | undefined;
      void deleted.then(value => (answer = value));
      await jest.advanceTimersByTimeAsync(DELETE_RETRY_MS);
      expect(httpDelete).toHaveBeenCalledTimes(2);
      expect(answer).toBeUndefined();
      await jest.advanceTimersByTimeAsync(DELETE_RETRY_MS);
      expect(httpDelete).toHaveBeenCalledTimes(3);
      expect(answer).toBe(false);
      await jest.advanceTimersByTimeAsync(DELETE_RETRY_MS);
      expect(httpDelete).toHaveBeenCalledTimes(3);
      httpDelete.mockImplementation(() => Promise.resolve());
    });

    it('gives a request that began waiting while the delete ran the same answer', async () => {
      let failDelete: (error: Error) => void = () => undefined;
      httpDelete.mockImplementationOnce(
        () => new Promise<void>((_resolve, reject) => (failDelete = reject))
      );
      const deleteAsset = deleter();
      const first = deleteAsset(FILE);
      await jest.advanceTimersByTimeAsync(0);
      // The saved sources name the file, so the second request waits.
      manager.saved = naming(FILE);
      const second = deleteAsset(`${FILE}?t=2`);
      failDelete(new Error('503'));
      await jest.advanceTimersByTimeAsync(0);
      expect(httpDelete).toHaveBeenCalledTimes(1);
      manager.settle({});
      await expect(first).resolves.toBe(true);
      await expect(second).resolves.toBe(true);
      expect(httpDelete).toHaveBeenCalledTimes(2);
    });

    it('gives up when an image uses the file again by the next try', async () => {
      httpDelete.mockRejectedValueOnce(new Error('503'));
      const deleted = deleter()(FILE);
      await jest.advanceTimersByTimeAsync(0);
      propsByKey.k1 = {sourceUrl: FILE};
      manager.settle({});
      await expect(deleted).resolves.toBe(false);
      expect(httpDelete).toHaveBeenCalledTimes(1);
    });
  });

  it('counts a picture with no file as gone', async () => {
    const deleteAsset = deleter();
    // An older project can hold a picture inside itself, as a data URI.
    // It leaves no file behind, and deleting it must still unflag the
    // project.
    await expect(deleteAsset('data:image/png;base64,AAAA')).resolves.toBe(true);
    await expect(deleteAsset(undefined)).resolves.toBe(true);
    expect(httpDelete).not.toHaveBeenCalled();
  });

  it('resolves false with no project manager', async () => {
    currentManager = undefined;
    await expect(deleter()(FILE)).resolves.toBe(false);
  });

  describe('with a real project manager', () => {
    const realFile = '/v3/assets/chan/old.png';
    const setup = async () => {
      const sourcesStore = {
        load: jest.fn(async () => naming(realFile)),
        save: jest.fn(async () => new Response('')),
        getCurrentVersionId: () => null,
      };
      const channel = {id: 'chan', isOwner: true, projectType: 'quest_builder'};
      const channelsStore = {
        load: jest.fn(async () => channel),
        save: jest.fn(async () => new Response(JSON.stringify(channel))),
        getAbuseScore: jest.fn(async () => 0),
        getSharingDisabled: jest.fn(async () => false),
        getShareFailure: jest.fn(async () => null),
        getIsTeacherOfProjectOwner: jest.fn(async () => false),
      };
      const projectManager = new ProjectManager({
        sourcesStore: sourcesStore as unknown as SourcesStore,
        channelsStore: channelsStore as unknown as ChannelsStore,
        channelId: 'chan',
        reduceChannelUpdates: false,
        isStandaloneProjectLevel: false,
        metricsReporter: {
          logError: jest.fn(),
          logWarning: jest.fn(),
          logInfo: jest.fn(),
          publishMetric: jest.fn(),
        } as unknown as LabMetricsReporter,
      });
      await projectManager.load();
      currentManager = projectManager;
      return {projectManager, sourcesStore};
    };
    const without = {source: 'code'} as unknown as ProjectSources;

    it('deletes the file after the save that stops naming it', async () => {
      const {projectManager} = await setup();
      const deleted = deleter()(realFile);
      expect(httpDelete).not.toHaveBeenCalled();
      await projectManager.save(without, true);
      expect(httpDelete.mock.calls).toEqual([[realFile, true]]);
      await expect(deleted).resolves.toBe(true);
    });

    it('keeps the file after a failed save, until a save succeeds', async () => {
      const {projectManager, sourcesStore} = await setup();
      deleter()(realFile);
      sourcesStore.save.mockRejectedValueOnce(new Error('500'));
      await projectManager.save(without, true);
      expect(httpDelete).not.toHaveBeenCalled();
      await projectManager.save(
        {source: 'code edited'} as unknown as ProjectSources,
        true
      );
      expect(httpDelete.mock.calls).toEqual([[realFile, true]]);
    });
  });
});
