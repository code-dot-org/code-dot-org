export const WORKBOX_CACHE_PREFIX = 'code-org-studio';
const PRECACHE_CACHE_SUFFIX = 'precache-v1';

export const OFFLINE_CACHE_NAMES = {
  precache: `${WORKBOX_CACHE_PREFIX}-${PRECACHE_CACHE_SUFFIX}`,
  oceansAssets: 'oceans-assets-v1',
  coursePages: 'course-pages-v1',
} as const;

export const WORKBOX_PRECACHE_SUFFIX = PRECACHE_CACHE_SUFFIX;
