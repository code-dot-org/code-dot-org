// The picture palette, for an asker that is not a block's field: a hook
// that answers with the picture chosen and draws the dialog while it is
// open. The block editor mounts the same dialog for its fields
// (`blockly/BlocklyFileEditor`, `blockly/spritePick`).

import {useCallback, useMemo, useRef, useState, type ReactNode} from 'react';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {projectFiles, projectImagePaths} from '../runtime/projectFiles';

import {requestAppearanceImport} from './appearanceImport';
import {isBackgroundPath} from './backgroundsFolder';
import {projectSheets} from './sheetFile';
import {SpritePickerDialog, type PickedSprite} from './SpritePickerDialog';
import {useProjectImages} from './useProjectImages';

export interface PicturePicker {
  /** Ask for a picture, showing which one is held now. Undefined = canceled. */
  pick: (current?: string) => Promise<PickedSprite | undefined>;
  /** The dialog, while it is open; to be rendered by the asker. */
  dialog: ReactNode;
}

export function usePicturePicker(
  source: MultiFileSource,
  titles?: {title?: string; description?: string},
): PicturePicker {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<PickedSprite | undefined>();
  const settle = useRef<((picked: PickedSprite | undefined) => void) | null>(
    null,
  );
  const files = useMemo(() => projectFiles(source), [source]);
  // The sprites and not the backdrops: a sky is not what an actor wears.
  const sprites = useMemo(
    () =>
      projectImagePaths(source)
        .filter(path => !isBackgroundPath(path))
        .map(path => path.split('/').pop() as string),
    [source],
  );
  const sheets = useMemo(() => projectSheets(files), [files]);
  const images = useProjectImages(source);

  const finish = useCallback((picked: PickedSprite | undefined) => {
    setOpen(false);
    settle.current?.(picked);
    settle.current = null;
  }, []);
  const pick = useCallback(
    (held?: string) =>
      new Promise<PickedSprite | undefined>(resolve => {
        // One at a time: a second ask lets the first go.
        settle.current?.(undefined);
        settle.current = resolve;
        setCurrent(held ? {sprite: held} : undefined);
        setOpen(true);
      }),
    [],
  );

  const dialog = open ? (
    <SpritePickerDialog
      {...titles}
      sprites={sprites}
      images={images}
      sheets={sheets}
      current={current}
      onPick={finish}
      onImport={async () => {
        // An import continues the picking: the project has the picture now,
        // and a sheet still has to say which cell.
        setOpen(false);
        const value = await requestAppearanceImport('sprite');
        if (value) {
          setCurrent({sprite: value});
        }
        setOpen(true);
      }}
      onCancel={() => finish(undefined)}
    />
  ) : null;
  return {pick, dialog};
}
