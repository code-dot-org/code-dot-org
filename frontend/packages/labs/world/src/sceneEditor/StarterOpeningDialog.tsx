// What a new starter game is asked first: the kind of game it is
// (specs/STARTER_OPENING_PLAN.md).
//
// Choosing a kind shows it; a separate button accepts it.

import {Typography} from '@mui/material';
import {useState, type CSSProperties} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';

import {GAME_KIND_SPECS, type GameKind} from '../gameKind';

import {openingPreview} from './openingPreviews';
import styles from './sceneEditor.module.css';

export interface StarterOpeningDialogProps {
  onAccept: (kind: GameKind) => void;
  /** An empty scene, every ability offered alike. */
  onSkip: () => void;
  /** Put off: asked again the next time the project is opened. */
  onClose: () => void;
}

export const StarterOpeningDialog = ({
  onAccept,
  onSkip,
  onClose,
}: StarterOpeningDialogProps) => {
  const [chosenId, setChosenId] = useState<GameKind | null>(null);
  const chosen = GAME_KIND_SPECS.find(spec => spec.id === chosenId);
  const preview = chosen && openingPreview(chosen.id);
  return (
    <Dialog
      role="dialog"
      title="What kind of game are you making?"
      description="Pick one to see how it plays."
      onClose={onClose}
      closeLabel="Close"
      primaryButtonProps={{
        children: 'Make my game',
        disabled: !chosen,
        onClick: () => chosen && onAccept(chosen.id),
      }}
      secondaryButtonProps={{children: 'Skip', onClick: onSkip}}
      customContent={
        <div className={styles.opening}>
          <div
            className={styles.openingKinds}
            role="radiogroup"
            aria-label="Kind of game"
          >
            {GAME_KIND_SPECS.map(spec => (
              <button
                key={spec.id}
                type="button"
                role="radio"
                aria-checked={spec.id === chosenId}
                className={
                  spec.id === chosenId
                    ? `${styles.openingKind} ${styles.openingKindPicked}`
                    : styles.openingKind
                }
                onClick={() => setChosenId(spec.id)}
                onDoubleClick={() => onAccept(spec.id)}
              >
                {spec.name}
              </button>
            ))}
            <Typography
              variant="body4"
              component="p"
              className={styles.openingSkip}
            >
              Skip starts with an empty scene and every ability. You make or
              import your own actors.
            </Typography>
          </div>
          <div className={styles.openingShown} aria-live="polite">
            {chosen ? (
              <>
                {preview && (
                  <span
                    className={`${styles.verbDemo} ${styles.verbDemoPlaying} ${styles.openingPreview}`}
                    style={
                      {
                        '--demo': `url(${preview.url})`,
                        '--frames': preview.frames,
                        '--demo-ratio': `${preview.width} / ${preview.height}`,
                      } as CSSProperties
                    }
                    // Beside the points that say it in words.
                    aria-hidden="true"
                  />
                )}
                <Typography variant="h5" component="h3">
                  {chosen.name}
                </Typography>
                <ul className={styles.openingPoints}>
                  {chosen.points.map(point => (
                    <Typography key={point} variant="body2" component="li">
                      {point}
                    </Typography>
                  ))}
                </ul>
              </>
            ) : (
              <Typography variant="body2" component="p">
                Pick a kind of game on the left.
              </Typography>
            )}
          </div>
        </div>
      }
    />
  );
};
