import {OFFLINE_CACHE_NAMES} from './cacheNames';
import {isPublicCourseDataUrl} from './courseDataRequest';

export interface CourseCachePayload {
  url: string;
  data: unknown;
}

export interface CourseCacheResult {
  cachedUrls: string[];
  failedUrls: string[];
  persistenceGranted: boolean;
}

const OFFLINE_APP_SHELL_URL = '/frontend-studio/offline-app.html';

function normalizeCourseUrl(value: string): string {
  const url = new URL(value, window.location.origin);
  const isCoursePage = url.pathname.startsWith('/frontend-studio/courses/');
  const isPublicCourseData = isPublicCourseDataUrl(url);

  if (
    url.origin !== window.location.origin ||
    url.search ||
    url.hash ||
    (!isCoursePage && !isPublicCourseData)
  ) {
    throw new TypeError(`Not an allowlisted course resource: ${value}`);
  }

  return url.href;
}

function isCoursePage(url: string): boolean {
  return new URL(url).pathname.startsWith('/frontend-studio/courses/');
}

/** Cache one lesson's public data and its safe Studio navigation shells. */
export async function cacheCourseResources(
  urls: readonly string[],
  payloads: readonly CourseCachePayload[],
): Promise<CourseCacheResult> {
  const normalizedUrls = [...new Set(urls)].map(normalizeCourseUrl);
  const normalizedPayloads = new Map(
    payloads.map(({url, data}) => [normalizeCourseUrl(url), data]),
  );
  const cache = await caches.open(OFFLINE_CACHE_NAMES.coursePages);
  const needsShell = normalizedUrls.some(isCoursePage);
  const shell = needsShell
    ? await caches.match(
        new URL(OFFLINE_APP_SHELL_URL, window.location.origin).href,
      )
    : undefined;
  const cachedUrls: string[] = [];
  const failedUrls: string[] = [];

  for (const url of normalizedUrls) {
    try {
      const data = normalizedPayloads.get(url);
      if (data !== undefined) {
        await cache.put(
          url,
          new Response(JSON.stringify(data), {
            headers: {'Content-Type': 'application/json; charset=utf-8'},
          }),
        );
      } else if (isCoursePage(url) && shell) {
        await cache.put(url, shell.clone());
      } else {
        throw new Error(`No offline response is available for ${url}`);
      }
      cachedUrls.push(url);
    } catch {
      failedUrls.push(url);
    }
  }

  let persistenceGranted = false;
  try {
    persistenceGranted = (await navigator.storage?.persist?.()) ?? false;
  } catch {
    // Storage persistence is best-effort; successful cache writes remain usable.
  }

  return {cachedUrls, failedUrls, persistenceGranted};
}
