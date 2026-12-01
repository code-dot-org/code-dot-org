import {OFFLINE_CACHE_NAMES} from './cacheNames';

export interface CourseDownloadProgress {
  completed: number;
  total: number;
  url: string;
  cached: boolean;
}

export interface CourseDownloadResult {
  cachedUrls: string[];
  failedUrls: string[];
  persistenceGranted: boolean;
}

function normalizeUrls(urls: readonly string[]): string[] {
  return [...new Set(urls)].map(value => {
    const url = new URL(value, window.location.origin);
    const allowedCoursePage = url.pathname.startsWith(
      '/frontend-studio/courses/',
    );
    const allowedCurriculumData =
      /^\/api\/script_structure\/courses\/[^/]+\/units\/\d+$/.test(
        url.pathname,
      ) || /^\/s\/[^/]+\/lessons\/\d+\/level_properties$/.test(url.pathname);
    if (
      url.origin !== window.location.origin ||
      url.search ||
      (!allowedCoursePage && !allowedCurriculumData)
    ) {
      throw new TypeError(
        `Course downloads require an allowlisted Studio course URL: ${value}`,
      );
    }
    return url.href;
  });
}

function isCoursePageUrl(url: string): boolean {
  return new URL(url).pathname.startsWith('/frontend-studio/courses/');
}

export async function getDownloadedCourseUrls(
  urls: readonly string[],
): Promise<string[]> {
  const cache = await caches.open(OFFLINE_CACHE_NAMES.coursePages);
  const normalizedUrls = normalizeUrls(urls);
  const matches = await Promise.all(
    normalizedUrls.map(async url => (await cache.match(url)) !== undefined),
  );
  return normalizedUrls.filter((_, index) => matches[index]);
}

export async function downloadCourse(
  urls: readonly string[],
  onProgress?: (progress: CourseDownloadProgress) => void,
): Promise<CourseDownloadResult> {
  const normalizedUrls = normalizeUrls(urls);
  const cache = await caches.open(OFFLINE_CACHE_NAMES.coursePages);
  const cachedUrls: string[] = [];
  const failedUrls: string[] = [];
  const offlineShell = normalizedUrls.some(isCoursePageUrl)
    ? await caches.match(
        new URL('/frontend-studio/offline-app.html', window.location.origin),
      )
    : undefined;

  for (const [index, url] of normalizedUrls.entries()) {
    let cached = false;
    try {
      if (isCoursePageUrl(url)) {
        if (!offlineShell) {
          throw new Error('Studio offline app shell is not available.');
        }
        await cache.put(url, offlineShell.clone());
      } else {
        const response = await fetch(url, {credentials: 'same-origin'});
        if (
          !response.ok ||
          !response.headers.get('content-type')?.includes('application/json')
        ) {
          throw new Error(`Could not download curriculum data: ${url}`);
        }
        await cache.put(url, response);
      }
      cachedUrls.push(url);
      cached = true;
    } catch {
      failedUrls.push(url);
    }
    onProgress?.({
      completed: index + 1,
      total: normalizedUrls.length,
      url,
      cached,
    });
  }

  let persistenceGranted = false;
  try {
    persistenceGranted = (await navigator.storage?.persist?.()) ?? false;
  } catch {
    // Storage persistence is best-effort; successful downloads remain usable.
  }

  return {cachedUrls, failedUrls, persistenceGranted};
}

export async function removeCourseDownload(
  urls: readonly string[],
): Promise<void> {
  const cache = await caches.open(OFFLINE_CACHE_NAMES.coursePages);
  await Promise.all(normalizeUrls(urls).map(url => cache.delete(url)));
}
