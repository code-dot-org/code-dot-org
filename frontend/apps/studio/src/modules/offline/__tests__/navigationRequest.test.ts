import {afterEach, describe, expect, it, vi} from 'vitest';

import {OFFLINE_CACHE_NAMES} from '../cacheNames';
import {handleStudioNavigationRequest} from '../navigationRequest';

const courseCache = {match: vi.fn()};
const cacheStorage = {match: vi.fn(), open: vi.fn()};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  courseCache.match.mockReset();
  cacheStorage.match.mockReset();
  cacheStorage.open.mockReset();
});

describe('Studio offline navigations', () => {
  it('serves a saved lesson shell regardless of URL query parameters', async () => {
    const request = new Request(
      new URL(
        '/frontend-studio/courses/oceans/units/1/lessons/1/levels/2?guide',
        location.origin,
      ),
    );
    const savedPage = new Response('<html>app</html>');
    cacheStorage.open.mockResolvedValue(courseCache);
    courseCache.match.mockResolvedValue(savedPage);
    vi.stubGlobal('caches', cacheStorage);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await handleStudioNavigationRequest(request);

    expect(cacheStorage.open).toHaveBeenCalledWith(
      OFFLINE_CACHE_NAMES.coursePages,
    );
    expect(courseCache.match).toHaveBeenCalledWith(request, {
      ignoreSearch: true,
    });
    expect(response).toBe(savedPage);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the offline fallback when an uncached navigation cannot reach network', async () => {
    const request = new Request(
      new URL('/frontend-studio/courses/other', location.origin),
    );
    const fallback = new Response('not downloaded');
    cacheStorage.open.mockResolvedValue(courseCache);
    courseCache.match.mockResolvedValue(undefined);
    cacheStorage.match.mockResolvedValue(fallback);
    vi.stubGlobal('caches', cacheStorage);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    const response = await handleStudioNavigationRequest(request);

    expect(cacheStorage.match).toHaveBeenCalledWith(
      new URL('/frontend-studio/offline.html', location.origin).href,
    );
    expect(response).toBe(fallback);
  });

  it('still tries the network when opening cache storage fails', async () => {
    const request = new Request(
      new URL('/frontend-studio/courses/oceans', location.origin),
    );
    const networkPage = new Response('<html>online</html>');
    cacheStorage.open.mockRejectedValue(new Error('storage unavailable'));
    vi.stubGlobal('caches', cacheStorage);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(networkPage));

    const response = await handleStudioNavigationRequest(request);

    expect(response).toBe(networkPage);
  });

  it('returns an explicit unavailable response if the fallback was not precached', async () => {
    const request = new Request(
      new URL('/frontend-studio/courses/other', location.origin),
    );
    cacheStorage.open.mockResolvedValue(courseCache);
    courseCache.match.mockResolvedValue(undefined);
    cacheStorage.match.mockResolvedValue(undefined);
    vi.stubGlobal('caches', cacheStorage);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    const response = await handleStudioNavigationRequest(request);

    expect(response.status).toBe(503);
    await expect(response.text()).resolves.toBe(
      "This page isn't downloaded yet.",
    );
  });
});
