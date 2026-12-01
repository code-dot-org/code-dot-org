import {afterEach, describe, expect, it, vi} from 'vitest';

import {OFFLINE_CACHE_NAMES} from '../cacheNames';
import {
  downloadCourse,
  getDownloadedCourseUrls,
  removeCourseDownload,
} from '../courseDownload';

const cache = {
  delete: vi.fn(),
  match: vi.fn(),
  put: vi.fn(),
};
const cacheStorage = {match: vi.fn(), open: vi.fn()};
const storageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage');

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (storageDescriptor) {
    Object.defineProperty(navigator, 'storage', storageDescriptor);
  } else {
    Reflect.deleteProperty(navigator, 'storage');
  }
  cache.delete.mockReset();
  cache.match.mockReset();
  cache.put.mockReset();
  cacheStorage.match.mockReset();
  cacheStorage.open.mockReset();
});

describe('course download cache', () => {
  it('caches safe course shell and curriculum data independently', async () => {
    cacheStorage.open.mockResolvedValue(cache);
    cacheStorage.match.mockResolvedValue(new Response('<html/>'));
    cache.put.mockResolvedValue(undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('{}', {
            headers: {'content-type': 'application/json'},
          }),
      ),
    );
    vi.stubGlobal('caches', cacheStorage);
    const persist = vi.fn().mockResolvedValue(true);
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {persist},
    });
    const progress = vi.fn();

    const result = await downloadCourse(
      [
        '/frontend-studio/courses/oceans/units/1/lessons/1/levels/1',
        '/api/script_structure/courses/oceans/units/1',
      ],
      progress,
    );

    expect(cacheStorage.open).toHaveBeenCalledWith(
      OFFLINE_CACHE_NAMES.coursePages,
    );
    expect(result.cachedUrls).toEqual([
      `${window.location.origin}/frontend-studio/courses/oceans/units/1/lessons/1/levels/1`,
      `${window.location.origin}/api/script_structure/courses/oceans/units/1`,
    ]);
    expect(result.failedUrls).toEqual([]);
    expect(result.persistenceGranted).toBe(true);
    expect(progress).toHaveBeenCalledTimes(2);
  });

  it('lists cached URLs and removes only the requested course URLs', async () => {
    cacheStorage.open.mockResolvedValue(cache);
    cache.match.mockImplementation(async (url: string) =>
      url.endsWith('/levels/1') ? new Response('page') : undefined,
    );
    vi.stubGlobal('caches', cacheStorage);

    await expect(
      getDownloadedCourseUrls([
        '/frontend-studio/courses/oceans/units/1/lessons/1/levels/1',
        '/frontend-studio/courses/oceans/units/1/lessons/1/levels/2',
      ]),
    ).resolves.toEqual([
      `${window.location.origin}/frontend-studio/courses/oceans/units/1/lessons/1/levels/1`,
    ]);

    await removeCourseDownload([
      '/frontend-studio/courses/oceans/units/1/lessons/1/levels/1',
    ]);
    expect(cache.delete).toHaveBeenCalledWith(
      `${window.location.origin}/frontend-studio/courses/oceans/units/1/lessons/1/levels/1`,
    );
  });

  it('rejects URLs outside the course and curriculum allowlist', async () => {
    await expect(
      downloadCourse(['https://example.com/course']),
    ).rejects.toThrow(
      'Course downloads require an allowlisted Studio course URL',
    );
    await expect(downloadCourse(['/api/v1/users/current'])).rejects.toThrow(
      'Course downloads require an allowlisted Studio course URL',
    );
  });
});
