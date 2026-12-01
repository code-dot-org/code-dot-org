import {CacheableResponsePlugin} from 'workbox-cacheable-response';
import {setCacheNameDetails} from 'workbox-core';
import {ExpirationPlugin} from 'workbox-expiration';
import {precacheAndRoute} from 'workbox-precaching';
import {registerRoute} from 'workbox-routing';
import {CacheFirst} from 'workbox-strategies';

import {
  OFFLINE_CACHE_NAMES,
  WORKBOX_CACHE_PREFIX,
  WORKBOX_PRECACHE_SUFFIX,
} from './modules/offline/cacheNames';
import {
  handleCourseDataRequest,
  isPublicCourseDataUrl,
} from './modules/offline/courseDataRequest';
import {handleStudioNavigationRequest} from './modules/offline/navigationRequest';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{url: string; revision: string | null}>;
};

const STUDIO_BASE_PATH = '/frontend-studio/';

setCacheNameDetails({
  prefix: WORKBOX_CACHE_PREFIX,
  precache: WORKBOX_PRECACHE_SUFFIX,
});
precacheAndRoute(self.__WB_MANIFEST);

const isStudioSameOrigin = (url: URL): boolean =>
  url.origin === location.origin &&
  url.pathname.startsWith(STUDIO_BASE_PATH) &&
  url.pathname !== '/ping.txt';

registerRoute(
  ({request, url}) =>
    isStudioSameOrigin(url) &&
    ['image', 'audio', 'font'].includes(request.destination),
  new CacheFirst({
    cacheName: OFFLINE_CACHE_NAMES.oceansAssets,
    plugins: [
      new CacheableResponsePlugin({statuses: [200]}),
      new ExpirationPlugin({
        maxEntries: 200,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

registerRoute(
  ({request, url}) => request.method === 'GET' && isPublicCourseDataUrl(url),
  ({request}) => handleCourseDataRequest(request),
);

registerRoute(
  ({request, url}) => request.mode === 'navigate' && isStudioSameOrigin(url),
  ({request}) => handleStudioNavigationRequest(request),
);
