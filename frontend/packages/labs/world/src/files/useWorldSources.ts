// The lab's sources, with every write keeping the manifest's names in step
// (`titles`). World code reads and writes its project through this rather
// than `useSources`, so no write can leave a renamed thing's old name behind.

import {useMemo} from 'react';

import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {stockReferencedIn} from '../rules/ruleReference';
import {loadStock, stockMissing} from '../rules/stock/contents';

import {titled} from './titles';

type Sources = ReturnType<typeof useSources<MultiFileSource>>;
type Written = Parameters<Sources['updateSources']>[0];

const withTitles = (sources: Written): Written => ({
  ...sources,
  source: titled(sources.source),
});

/**
 * Do `write` once every stock rule `next` references is loaded: at once when
 * they are, which is nearly always, and after they arrive when an import has
 * just named one for the first time (`rules/stock/contents`). The lab never
 * holds a project it cannot resolve.
 *
 * A HELD WRITE LANDS WHEN ITS RULES DO, a moment later, over whatever was
 * written meanwhile. What is held is an import somebody asked for; what could
 * land in that moment is a write nobody is waiting on (a kept picture), and a
 * second edit inside it is rarer than the chunk is slow.
 */
export function onceLoaded(next: Written, write: () => void): void {
  const missing = stockMissing(
    stockReferencedIn(Object.values(next.source?.files ?? {})),
  );
  if (!missing.length) {
    write();
    return;
  }
  loadStock(missing).then(write, error => {
    console.error(
      `Could not load the stock rules ${missing.join(', ')}; ` +
        'the change that needs them was not made.',
      error,
    );
  });
}

export function useWorldSources(): Sources {
  const sources = useSources<MultiFileSource>();
  return useMemo(
    () => ({
      ...sources,
      updateSources: (next, forceSave) => {
        const written = withTitles(next);
        onceLoaded(written, () => sources.updateSources(written, forceSave));
      },
      replaceSources: (next, forceSave) => {
        const written = withTitles(next);
        onceLoaded(written, () => sources.replaceSources(written, forceSave));
      },
    }),
    [sources],
  );
}
