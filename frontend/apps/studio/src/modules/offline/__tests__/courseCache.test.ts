import {afterEach, describe, expect, it, vi} from 'vitest';

import {OFFLINE_CACHE_NAMES} from '../cacheNames';
import {cacheCourseResources} from '../courseCache';

const cache = {put: vi.fn()};
const storage = {match: vi.fn(), open: vi.fn()};
const storageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage');

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  cache.put.mockReset();
  storage.match.mockReset();
  storage.open.mockReset();
  if (storageDescriptor) {
    Object.defineProperty(navigator, 'storage', storageDescriptor);
  } else {
    Reflect.deleteProperty(navigator, 'storage');
  }
});

describe('cacheCourseResources', () => {
  it('saves lesson JSON and safe route shells in the shared cache', async () => {
    const shell = new Response('<html>Studio</html>', {
      headers: {'Content-Type': 'text/html'},
    });
    const persist = vi.fn().mockResolvedValue(true);
    storage.open.mockResolvedValue(cache);
    storage.match.mockResolvedValue(shell);
    cache.put.mockResolvedValue(undefined);
    vi.stubGlobal('caches', storage);
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {persist},
    });

    const result = await cacheCourseResources(
      [
        '/api/script_structure/courses/oceans/units/1',
        '/s/oceans/lessons/1/level_properties',
        '/frontend-studio/courses/oceans/units/1/lessons/1/levels/2',
      ],
      [
        {
          url: '/api/script_structure/courses/oceans/units/1',
          data: {name: 'oceans'},
        },
        {
          url: '/s/oceans/lessons/1/level_properties',
          data: {'19419': {mode: 'fishvtrash'}},
        },
      ],
    );

    expect(storage.open).toHaveBeenCalledWith(OFFLINE_CACHE_NAMES.coursePages);
    expect(result.failedUrls).toEqual([]);
    expect(result.cachedUrls).toHaveLength(3);
    expect(result.persistenceGranted).toBe(true);
    expect(persist).toHaveBeenCalledOnce();

    const structureResponse = cache.put.mock.calls[0][1] as Response;
    await expect(structureResponse.json()).resolves.toEqual({name: 'oceans'});
    expect(structureResponse.headers.get('content-type')).toContain(
      'application/json',
    );
    expect(cache.put.mock.calls[2][1]).not.toBe(shell);
  });

  it('reports route-shell misses while still caching public curriculum data', async () => {
    storage.open.mockResolvedValue(cache);
    storage.match.mockResolvedValue(undefined);
    cache.put.mockResolvedValue(undefined);
    vi.stubGlobal('caches', storage);

    const result = await cacheCourseResources(
      [
        '/api/script_structure/courses/oceans/units/1',
        '/frontend-studio/courses/oceans/units/1/lessons/1/levels/2',
      ],
      [
        {
          url: '/api/script_structure/courses/oceans/units/1',
          data: {name: 'oceans'},
        },
      ],
    );

    expect(result.cachedUrls).toEqual([
      `${window.location.origin}/api/script_structure/courses/oceans/units/1`,
    ]);
    expect(result.failedUrls).toEqual([
      `${window.location.origin}/frontend-studio/courses/oceans/units/1/lessons/1/levels/2`,
    ]);
  });

  it('rejects user-specific and cross-origin URLs before opening a cache', async () => {
    vi.stubGlobal('caches', storage);

    await expect(
      cacheCourseResources(['/api/v1/users/current'], []),
    ).rejects.toThrow('Not an allowlisted course resource');
    await expect(
      cacheCourseResources(['https://example.com/oceans'], []),
    ).rejects.toThrow('Not an allowlisted course resource');
    expect(storage.open).not.toHaveBeenCalled();
  });
});
