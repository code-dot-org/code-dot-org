// A view that reads stock rules' contents itself, rather than through a
// project: it asks for the ones it needs, and is drawn again when they come.

import {useEffect, useSyncExternalStore} from 'react';

import {
  loadStock,
  onStockLoaded,
  stockLoadedCount,
  stockMissing,
} from './contents';

/**
 * Whether these rules, and what they need, are loaded; loading them if not.
 * The list is compared by what it holds, so a fresh array each render is fine.
 */
export function useStock(ids: readonly string[]): boolean {
  // Re-rendered as rules arrive, by the count of them.
  useSyncExternalStore(onStockLoaded, stockLoadedCount, stockLoadedCount);
  const wanted = [...ids].sort().join(' ');
  useEffect(() => {
    // A rule that fails to load is asked for again the next time; the view
    // goes on without it, as it did before it was asked for.
    void loadStock(wanted ? wanted.split(' ') : []).catch(() => undefined);
  }, [wanted]);
  return stockMissing(ids).length === 0;
}
