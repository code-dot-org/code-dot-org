// A picture built from word chips, on its own, for a door that wants one and
// has no grid of pictures to put the asking under: the Actor Editor's look,
// and a backdrop (`files/fileActs`, `build`).
//
// The asking is `BuildPicture` (`appearance/fromWords`). What this adds is
// the dialog round it and the end of the errand: kept, the dialog closes and
// the door is told the file's name.

import {useState} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';

import {BuildPicture} from '../appearance/fromWords/BuildPicture';
import type {BuiltPicture} from '../appearance/fromWords/buildPicture';
import type {BuildKind} from '../appearance/fromWords/sentences';
import type {GeneratedPicture} from '../appearance/generatedPicture';
import {KEEP_FAILED} from '../appearance/pictureKeep';

export interface BuildPictureDialogProps {
  /** A backdrop, or an actor's picture. */
  background: boolean;
  /** Write it, and answer the file name it landed under. */
  onKeep: (picture: GeneratedPicture) => Promise<string | undefined>;
  /** Done: the kept file's name, or nothing when it was left. */
  onDone: (fileName: string | undefined) => void;
}

const ACTOR_KINDS: readonly BuildKind[] = ['character', 'object', 'block'];
const BACKGROUND_KINDS: readonly BuildKind[] = ['place'];

export const BuildPictureDialog = ({
  background,
  onKeep,
  onDone,
}: BuildPictureDialogProps) => {
  const [kind, setKind] = useState<BuildKind>(
    background ? 'place' : 'character',
  );
  const [built, setBuilt] = useState<BuiltPicture>();
  const [busy, setBusy] = useState(false);
  const [keepFailed, setKeepFailed] = useState(false);
  return (
    <Dialog
      // A place to work in, not an alert (`RulesInPlayDialog`).
      role="dialog"
      title={background ? 'Build a background' : 'Build a picture'}
      onClose={() => onDone(undefined)}
      closeLabel="Close"
      primaryButtonProps={{
        children: busy ? 'Keeping the picture…' : 'Keep this one',
        disabled: busy || !built,
        onClick: () => {
          if (!built) {
            return;
          }
          setBusy(true);
          setKeepFailed(false);
          void onKeep(built).then(fileName => {
            setBusy(false);
            setKeepFailed(!fileName);
            // A refused write leaves the picture on show to try again.
            if (fileName) {
              onDone(fileName);
            }
          });
        },
      }}
      secondaryButtonProps={{
        children: 'Cancel',
        onClick: () => onDone(undefined),
      }}
      customContent={
        <BuildPicture
          kind={kind}
          kinds={background ? BACKGROUND_KINDS : ACTOR_KINDS}
          onKind={setKind}
          onBuilt={setBuilt}
          keepProblem={keepFailed ? KEEP_FAILED : undefined}
        />
      }
    />
  );
};

export default BuildPictureDialog;
