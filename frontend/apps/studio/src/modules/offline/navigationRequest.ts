import {OFFLINE_CACHE_NAMES} from './cacheNames';

const STUDIO_BASE_PATH = '/frontend-studio/';

/** Serve saved lesson shells first, then use the app shell as an offline fallback. */
export async function handleStudioNavigationRequest(
  request: Request,
): Promise<Response> {
  try {
    const courseCache = await caches.open(OFFLINE_CACHE_NAMES.coursePages);
    const cachedCoursePage = await courseCache.match(request, {
      ignoreSearch: true,
    });
    if (cachedCoursePage) {
      return cachedCoursePage;
    }
  } catch {
    // Cache failures must not block an online navigation.
  }

  try {
    return await fetch(request);
  } catch {
    const fallbackUrl = new URL(
      `${STUDIO_BASE_PATH}offline.html`,
      location.origin,
    );
    let fallback: Response | undefined;
    try {
      fallback = await caches.match(fallbackUrl.href);
    } catch {
      // Use the inline response below if cache storage is unavailable.
    }
    return (
      fallback ??
      new Response("This page isn't downloaded yet.", {
        status: 503,
        headers: {'Content-Type': 'text/plain; charset=utf-8'},
      })
    );
  }
}
