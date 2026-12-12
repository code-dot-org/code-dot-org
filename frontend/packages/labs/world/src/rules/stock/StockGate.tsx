// Holds the lab until the stock rules its project references are loaded
// (`contents`): a project being opened, a level changed to, a version put
// back. Everything under it reads a project through `projectFiles`, which
// resolves a reference from what is loaded and cannot wait.

import {Button, Typography} from '@mui/material';
import {useEffect, useState, type ReactNode} from 'react';

import type {MultiFileSource} from '@code-dot-org/core/api';
import {LoadingOverlay} from '@code-dot-org/lab/components';
import {useSources} from '@code-dot-org/lab/contexts';

import {stockReferencedIn} from '../ruleReference';

import {loadStock, stockMissing} from './contents';

export const StockGate = ({children}: {children: ReactNode}) => {
  const {currentSources} = useSources<MultiFileSource>();
  const missing = stockMissing(
    stockReferencedIn(Object.values(currentSources?.source?.files ?? {})),
  );
  const wanted = missing.join(' ');
  // Counts the loads that finished, so the gate looks again; and the tries.
  const [, setLoaded] = useState(0);
  const [tries, setTries] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!wanted) {
      return;
    }
    let alive = true;
    setFailed(false);
    loadStock(wanted.split(' ')).then(
      () => alive && setLoaded(count => count + 1),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [wanted, tries]);

  if (!missing.length) {
    return <>{children}</>;
  }
  if (failed) {
    return (
      <div role="alert" style={{padding: '2rem', textAlign: 'center'}}>
        <Typography variant="body1" component="p">
          Some of this project’s rules could not be loaded.
        </Typography>
        <Button variant="outlined" onClick={() => setTries(count => count + 1)}>
          Try again
        </Button>
      </div>
    );
  }
  return <LoadingOverlay isLoading />;
};
