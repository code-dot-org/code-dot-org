import {OFFLINE_CACHE_NAMES} from './cacheNames';

const COURSE_DATA_PATHS = [
  /^\/api\/script_structure\/courses\/[^/]+\/units\/\d+$/,
  /^\/s\/[^/]+\/lessons\/\d+\/level_properties$/,
];

export function isPublicCourseDataUrl(url: URL): boolean {
  return (
    url.origin === location.origin &&
    !url.search &&
    COURSE_DATA_PATHS.some(pattern => pattern.test(url.pathname))
  );
}

/** Refresh public curriculum JSON online and use the last copy when offline. */
export async function handleCourseDataRequest(
  request: Request,
): Promise<Response> {
  let cache: Cache | undefined;
  let cached: Response | undefined;
  try {
    cache = await caches.open(OFFLINE_CACHE_NAMES.coursePages);
    cached = await cache.match(request);
  } catch {
    // Cache failures must not block the online request.
  }

  try {
    const response = await fetch(request);
    if (
      cache &&
      response.ok &&
      response.headers.get('content-type')?.includes('application/json')
    ) {
      try {
        await cache.put(request, response.clone());
      } catch {
        // Quota or storage failures leave the network response usable online.
      }
    }
    return response;
  } catch (error) {
    if (cached) {
      return cached;
    }
    throw error;
  }
}
