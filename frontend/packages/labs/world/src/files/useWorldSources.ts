// The lab's sources, with every write keeping the manifest's names in step
// (`titles`). World code reads and writes its project through this rather
// than `useSources`, so no write can leave a renamed thing's old name behind.

import {useMemo} from 'react';

import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {titled} from './titles';

type Sources = ReturnType<typeof useSources<MultiFileSource>>;
type Written = Parameters<Sources['updateSources']>[0];

const withTitles = (sources: Written): Written => ({
  ...sources,
  source: titled(sources.source),
});

export function useWorldSources(): Sources {
  const sources = useSources<MultiFileSource>();
  return useMemo(
    () => ({
      ...sources,
      updateSources: (next, forceSave) =>
        sources.updateSources(withTitles(next), forceSave),
      replaceSources: (next, forceSave) =>
        sources.replaceSources(withTitles(next), forceSave),
    }),
    [sources],
  );
}
