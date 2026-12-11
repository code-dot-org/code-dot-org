// Studio hosts behind the shared Basic Auth gate; keep in sync with lib/cdo/edge_auth.rb.
const GATED_HOST =
  /^(?:(?:test|staging|levelbuilder)-studio\.code\.org|adhoc-[a-z0-9-]+-studio\.cdn-code\.org)$/;

// Paths whose responses are project or level assets, never per-user data.
const ASSET_PATH_PREFIXES = ['/v3/assets/', '/level_starter_assets/'];

/**
 * Credentials mode for fetching an asset that untrusted project source names.
 *
 * Such fetches omit credentials so a shared project cannot read an
 * authenticated endpoint as its viewer. Behind the gate that omission also
 * drops the gate's Basic credential, so a same-origin asset path on a gated
 * host is fetched with same-origin credentials instead.
 */
export function assetFetchCredentials(
  url: string,
  location: Pick<Location, 'origin' | 'hostname'> = window.location
): RequestCredentials {
  if (!GATED_HOST.test(location.hostname)) {
    return 'omit';
  }
  let parsed: URL;
  try {
    parsed = new URL(url, location.origin);
  } catch {
    return 'omit';
  }
  const isAsset = ASSET_PATH_PREFIXES.some(prefix =>
    parsed.pathname.startsWith(prefix)
  );
  return parsed.origin === location.origin && isAsset ? 'same-origin' : 'omit';
}
