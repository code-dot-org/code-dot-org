// What the page and the dev server's icon proxy agree on (`iconProxy`).

export const CDN = 'https://dsco.code.org/';
export const ICON_PROXY_ROUTE = '/__dsco/';

/** Whether the CDN would refuse this page's webfonts. */
export const needsIconProxy = (hostname: string): boolean =>
  !/^(localhost|127\.0\.0\.1|\[::1\])$|(^|\.)code\.org$/.test(hostname);

/** A sheet of the CDN's as this server's own. */
export const proxiedIconSheet = (href: string): string =>
  href.startsWith(CDN) ? ICON_PROXY_ROUTE + href.slice(CDN.length) : href;
