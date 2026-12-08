import {MultiFileSource} from '@cdo/apps/lab2/types';
import {assetFetchCredentials} from '@cdo/apps/util/edgeAuth';

const STARTER_ASSET_PREFIX = '/level_starter_assets/';

// Data urls by asset url, kept for the life of the page as the service worker's cache-bust suffix is.
const dataUrlsByUrl = new Map<string, string>();

async function toDataUrl(url: string): Promise<string> {
  const response = await fetch(url, {credentials: 'same-origin'});
  if (!response.ok) {
    throw new Error(`Request for ${url} returned ${response.status}`);
  }
  const type =
    response.headers.get('Content-Type') || 'application/octet-stream';
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:${type};base64,${btoa(binary)}`;
}

/**
 * Replace the urls of level starter assets with data urls, on hosts behind the
 * edge auth gate only.
 *
 * The preview service worker fetches starter assets cross-site, which carries
 * no gate credential, so behind the gate the studio page fetches them instead.
 * A file whose fetch fails keeps its url.
 */
export async function inlineGatedStarterAssets(
  source: MultiFileSource | undefined,
  location: Pick<Location, 'origin' | 'hostname'> = window.location
): Promise<MultiFileSource | undefined> {
  if (!source) {
    return source;
  }
  const gatedUrls = Object.values(source.files)
    .map(file => file.url)
    .filter(
      (url): url is string =>
        !!url &&
        url.startsWith(STARTER_ASSET_PREFIX) &&
        assetFetchCredentials(url, location) === 'same-origin'
    );
  if (gatedUrls.length === 0) {
    return source;
  }
  await Promise.all(
    gatedUrls
      .filter(url => !dataUrlsByUrl.has(url))
      .map(async url => {
        try {
          dataUrlsByUrl.set(url, await toDataUrl(url));
        } catch (error) {
          console.warn(error);
        }
      })
  );
  const files = Object.fromEntries(
    Object.entries(source.files).map(([id, file]) => {
      const dataUrl = file.url && dataUrlsByUrl.get(file.url);
      return [id, dataUrl ? {...file, url: dataUrl} : file];
    })
  );
  return {...source, files};
}
