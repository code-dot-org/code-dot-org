// A stock rule's contents, loaded when a project wants them.
//
// The shelf is 48 rules and three and a half megabytes, and a project holds a
// dozen. So the bundle carries what is known of each without its contents
// (`listing`, and the shelf's own words in `index`), and the contents arrive
// a rule at a time, each from a module of its own.
//
// RESOLVING A REFERENCE STAYS SYNCHRONOUS (`ruleReference`), because
// everything downstream of `projectFiles` reads `path -> contents` and none of
// it can wait. What makes that true is one invariant, kept in two places: no
// project reaches the editors until every stock rule it references is loaded.
// A project being opened is held until they are (`StockGate`), and a project
// about to be written is too (`useWorldSources`).

import {STOCK_LISTING, STOCK_LOADERS} from './listing';

const loaded = new Map<string, string>();
const loading = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

/** How many rules are loaded: what a cache built from them is good for. */
export const stockLoadedCount = (): number => loaded.size;

/** Be told each time a rule's contents arrive; the answer stops the telling. */
export function onStockLoaded(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A rule's contents, if they have been loaded. */
export const stockContents = (id: string): string | undefined => loaded.get(id);

/** `ids` and every stock rule they need, and those need. */
export function withRequired(ids: Iterable<string>): Set<string> {
  const all = new Set<string>();
  const visit = (id: string) => {
    if (all.has(id) || !(id in STOCK_LOADERS)) {
      return;
    }
    all.add(id);
    STOCK_LISTING[id]?.requires.forEach(visit);
  };
  for (const id of ids) {
    visit(id);
  }
  return all;
}

/** Those of `ids`, and of what they need, whose contents are not loaded. */
export const stockMissing = (ids: Iterable<string>): string[] =>
  [...withRequired(ids)].filter(id => !loaded.has(id));

/** Load the contents of `ids`, and of every rule they need. */
export function loadStock(ids: Iterable<string>): Promise<void> {
  return Promise.all(
    stockMissing(ids).map(id => {
      const going =
        loading.get(id) ??
        STOCK_LOADERS[id]()
          .then(contents => {
            loaded.set(id, contents);
            listeners.forEach(listener => listener());
          })
          .finally(() => loading.delete(id));
      loading.set(id, going);
      return going;
    }),
  ).then(() => undefined);
}

/** Every rule on the shelf: for a view of the whole library, and for tests. */
export const loadAllStock = (): Promise<void> =>
  loadStock(Object.keys(STOCK_LOADERS));
