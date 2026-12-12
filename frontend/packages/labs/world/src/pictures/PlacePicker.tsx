// The Scenes or Screens picker a `start scene` or `show screen` field opens
// (`blockly/fields/placeField`), answered once for the whole lab, so a
// field in any editor gets it. New makes a place and chooses it unopened; a
// screen may also be imported from the shelf.

import {useCallback, useEffect, useRef, useState} from 'react';

import {labActions, useAppSelector} from '@code-dot-org/lab/redux';

import {setPlacePickHandler, type PlaceKind} from '../blockly/placePick';
import {requestFileAct} from '../files/fileActs';
import {useWorldSources} from '../files/useWorldSources';
import {PlaceSwitcher, placesOf} from '../sceneEditor/PlaceSwitcher';
import {requestScreenImport} from '../scenes/screenImport';

export function PlacePicker() {
  const {currentSources} = useWorldSources();
  const isReadOnly = useAppSelector(labActions.isReadOnlyWorkspace);
  const [picking, setPicking] = useState<
    {kind: PlaceKind; current: string} | undefined
  >();
  const answer = useRef<((value: string | undefined) => void) | null>(null);

  useEffect(() => {
    setPlacePickHandler(
      (kind, current) =>
        new Promise<string | undefined>(resolve => {
          answer.current = resolve;
          setPicking({kind, current});
        }),
    );
    return () => setPlacePickHandler(null);
  }, []);

  const finish = useCallback((value: string | undefined) => {
    setPicking(undefined);
    answer.current?.(value);
    answer.current = null;
  }, []);

  if (!picking) {
    return null;
  }
  return (
    <PlaceSwitcher
      kind={picking.kind}
      places={placesOf(currentSources.source, picking.kind)}
      currentId={picking.current}
      onOpen={finish}
      onNew={folder => {
        setPicking(undefined);
        void requestFileAct({
          act: 'make',
          folder,
          open: false,
          answer: 'id',
        }).then(made => finish(made || undefined));
      }}
      more={
        picking.kind === 'screens'
          ? [
              {
                label: 'Import a screen',
                onAdd: () => {
                  setPicking(undefined);
                  void requestScreenImport().then(ref =>
                    finish(ref || undefined),
                  );
                },
              },
            ]
          : []
      }
      onClose={() => finish(undefined)}
      isReadOnly={isReadOnly}
    />
  );
}
