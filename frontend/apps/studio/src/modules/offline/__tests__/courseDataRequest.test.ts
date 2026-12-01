import {afterEach, describe, expect, it, vi} from 'vitest';

import {OFFLINE_CACHE_NAMES} from '../cacheNames';
import {
  handleCourseDataRequest,
  isPublicCourseDataUrl,
} from '../courseDataRequest';

const cache = {match: vi.fn(), put: vi.fn()};
const cacheStorage = {open: vi.fn()};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  cache.match.mockReset();
  cache.put.mockReset();
  cacheStorage.open.mockReset();
});

describe('public course data requests', () => {
  it('allows only same-origin public course structure and level properties', () => {
    expect(
      isPublicCourseDataUrl(
        new URL(
          '/api/script_structure/courses/oceans/units/1',
          location.origin,
        ),
      ),
    ).toBe(true);
    expect(
      isPublicCourseDataUrl(
        new URL('/s/oceans/lessons/1/level_properties', location.origin),
      ),
    ).toBe(true);
    expect(
      isPublicCourseDataUrl(new URL('/api/v1/users/current', location.origin)),
    ).toBe(false);
    expect(
      isPublicCourseDataUrl(
        new URL('https://example.com/s/oceans/lessons/1/level_properties'),
      ),
    ).toBe(false);
    expect(
      isPublicCourseDataUrl(
        new URL(
          '/s/oceans/lessons/1/level_properties?student=1',
          location.origin,
        ),
      ),
    ).toBe(false);
  });

  it('serves a fresh successful JSON response and updates the cache', async () => {
    const request = new Request(
      new URL('/api/script_structure/courses/oceans/units/1', location.origin),
    );
    const networkResponse = new Response('{"version":2}', {
      headers: {'content-type': 'application/json'},
    });
    cacheStorage.open.mockResolvedValue(cache);
    cache.match.mockResolvedValue(new Response('{"version":1}'));
    cache.put.mockResolvedValue(undefined);
    vi.stubGlobal('caches', cacheStorage);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(networkResponse));

    const response = await handleCourseDataRequest(request);

    expect(cacheStorage.open).toHaveBeenCalledWith(
      OFFLINE_CACHE_NAMES.coursePages,
    );
    await expect(response.json()).resolves.toEqual({version: 2});
    expect(cache.put).toHaveBeenCalledOnce();
    await expect(cache.put.mock.calls[0][1].json()).resolves.toEqual({
      version: 2,
    });
  });

  it('returns the last cached JSON response when the network is unavailable', async () => {
    const request = new Request(
      new URL('/s/oceans/lessons/1/level_properties', location.origin),
    );
    cacheStorage.open.mockResolvedValue(cache);
    cache.match.mockResolvedValue(new Response('{"level":2}'));
    vi.stubGlobal('caches', cacheStorage);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    const response = await handleCourseDataRequest(request);

    await expect(response.json()).resolves.toEqual({level: 2});
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('does not cache unsuccessful or non-JSON network responses', async () => {
    const request = new Request(
      new URL('/api/script_structure/courses/oceans/units/1', location.origin),
    );
    cacheStorage.open.mockResolvedValue(cache);
    cache.match.mockResolvedValue(undefined);
    cache.put.mockResolvedValue(undefined);
    vi.stubGlobal('caches', cacheStorage);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<html>error</html>', {
          status: 503,
          headers: {'content-type': 'text/html'},
        }),
      ),
    );

    await handleCourseDataRequest(request);

    expect(cache.put).not.toHaveBeenCalled();
  });
});
