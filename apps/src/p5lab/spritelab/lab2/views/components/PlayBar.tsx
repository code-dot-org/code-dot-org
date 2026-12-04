import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {Button as MuiButton, IconButton as MuiIconButton} from '@mui/material';
import classNames from 'classnames';
import React, {useCallback, useEffect, useRef} from 'react';

import {useSetupBlockColor} from '@cdo/apps/blockly/utils/useSetupBlockColor';
import {getRunButtonSx} from '@cdo/apps/templates/runButtonSx';

import {ArrowSet, GameKey, GameKeyHandler} from '../playBar';

import moduleStyles from '../sprite-lab2-view.module.scss';

interface HoldKeyProps {
  gameKey: GameKey;
  onGameKey: GameKeyHandler;
  label: string;
  disabled?: boolean;
  className?: string;
  children?: React.ReactNode;
}

// A click with no press of its own (assistive technology) holds the key for
// TAP_MS and then TAP_FRAMES animation frames, so the game's per-frame key
// sampling sees it even when frames outlast the timer.
const TAP_MS = 100;
const TAP_FRAMES = 2;

const afterFrames = (count: number, fn: () => void): void => {
  if (count === 0) {
    fn();
  } else {
    window.requestAnimationFrame(() => afterFrames(count - 1, fn));
  }
};

/**
 * A button that holds a game key down for as long as it is pressed: from
 * pointer down to pointer up, or from Enter/Space down to up. A click with
 * neither (assistive technology) taps the key. The key is released if the
 * button goes away while held (Stop, or the set changing).
 */
const HoldKey: React.FunctionComponent<HoldKeyProps> = ({
  gameKey,
  onGameKey,
  label,
  disabled,
  className,
  children,
}) => {
  const held = useRef(false);
  // Set by a pointer press, whose click follows its release and must not be
  // taken for an assistive-technology activation. A key press cancels its
  // click, so it does not set this.
  const pointerPressed = useRef(false);
  // Counts presses, so a tap's timed release leaves a key that a later press
  // holds.
  const presses = useRef(0);
  // Read through a ref so that `release` does not change when `onGameKey`
  // does: the cleanup effect on `release` would release a held key.
  const onGameKeyRef = useRef(onGameKey);
  onGameKeyRef.current = onGameKey;
  const press = useCallback(() => {
    presses.current++;
    if (!held.current) {
      held.current = true;
      onGameKeyRef.current(gameKey, true);
    }
  }, [gameKey]);
  const release = useCallback(() => {
    if (held.current) {
      held.current = false;
      onGameKeyRef.current(gameKey, false);
    }
  }, [gameKey]);
  useEffect(() => release, [release]);

  const handlers = {
    // Act on the press itself, not the click that follows the release.
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pointerPressed.current = true;
      press();
    },
    // Focus must not stay on the button, where Space (a game key) would
    // activate it on every press; canceling pointerdown does not keep it
    // off in every browser.
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      release();
      e.currentTarget.blur();
    },
    onPointerCancel: () => {
      pointerPressed.current = false;
      release();
    },
    onLostPointerCapture: release,
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        press();
      }
    },
    onKeyUp: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        release();
      }
    },
    onClick: () => {
      if (pointerPressed.current) {
        pointerPressed.current = false;
        return;
      }
      press();
      const tap = presses.current;
      window.setTimeout(() => {
        afterFrames(TAP_FRAMES, () => {
          if (presses.current === tap) {
            release();
          }
        });
      }, TAP_MS);
    },
    onBlur: release,
  };
  return (
    <MuiIconButton
      aria-label={label}
      disabled={disabled}
      className={classNames(moduleStyles.holdKey, className)}
      {...handlers}
    >
      {children}
    </MuiIconButton>
  );
};

interface ArrowCrossProps {
  arrows: ArrowSet;
  onGameKey: GameKeyHandler;
  /** Shown but inert, under a preview that is not being played. */
  disabled?: boolean;
}

/**
 * The four arrow buttons in a cross, for a scene with a player. The arrow
 * that jumps against gravity is labelled Jump: the top one under gravity,
 * the bottom one when gravity pulls up; weightless, all four steer.
 */
export const ArrowCross: React.FunctionComponent<ArrowCrossProps> = ({
  arrows,
  onGameKey,
  disabled = false,
}) => {
  if (arrows === 'none') {
    return null;
  }
  const keys: [GameKey, string, string, string][] = [
    [
      'up',
      arrows === 'jump' ? 'Jump' : 'Up',
      'chevron-up',
      moduleStyles.arrowUp,
    ],
    ['left', 'Left', 'chevron-left', moduleStyles.arrowLeft],
    ['right', 'Right', 'chevron-right', moduleStyles.arrowRight],
    [
      'down',
      arrows === 'jumpDown' ? 'Jump' : 'Down',
      'chevron-down',
      moduleStyles.arrowDown,
    ],
  ];
  return (
    <div className={moduleStyles.arrowCross}>
      {keys.map(([gameKey, label, icon, className]) => (
        <HoldKey
          key={gameKey}
          gameKey={gameKey}
          onGameKey={onGameKey}
          label={label}
          disabled={disabled}
          className={className}
        >
          <FontAwesomeV6Icon iconName={icon} />
        </HoldKey>
      ))}
    </div>
  );
};

interface RunButtonsProps {
  playing: boolean;
  onPlay: (event: React.MouseEvent<HTMLElement>) => void;
  /** Absent when there is no editing view to return to. */
  onStop?: (event: React.MouseEvent<HTMLElement>) => void;
  /** Runs from the start scene, offered beside Run scene; absent on a level
      that keeps to one scene, whose one Run runs that scene. */
  onPlayGame?: (event: React.MouseEvent<HTMLElement>) => void;
  /** On the start scene Run scene and Run game are the same thing: one
      button, Run, which runs the game. */
  playSceneHidden?: boolean;
}

/**
 * The buttons of the bar under the stage: Run, or while playing, Stop. The
 * Run button follows the legacy lab's, so it takes the when-run block's
 * color under an accessibility theme; Stop is the legacy lab's purple.
 */
export const RunButtons: React.FunctionComponent<RunButtonsProps> = ({
  playing,
  onPlay,
  onStop,
  onPlayGame,
  playSceneHidden = false,
}) => {
  const setupBlockColor = useSetupBlockColor();
  if (playing) {
    return onStop ? (
      <MuiButton
        variant="contained"
        color="primary"
        size="small"
        startIcon={<FontAwesomeV6Icon iconName="stop" />}
        onClick={onStop}
      >
        Stop
      </MuiButton>
    ) : null;
  }
  const playSceneAway = !!onPlayGame && playSceneHidden;
  return (
    <>
      {!playSceneAway && (
        <MuiButton
          variant="contained"
          color="primary"
          size="small"
          sx={getRunButtonSx(setupBlockColor)}
          startIcon={<FontAwesomeV6Icon iconName="play" />}
          onClick={onPlay}
        >
          {onPlayGame ? 'Run scene' : 'Run'}
        </MuiButton>
      )}
      {onPlayGame && (
        <MuiButton
          variant={playSceneAway ? 'contained' : 'outlined'}
          color={playSceneAway ? 'primary' : 'secondary'}
          size="small"
          sx={playSceneAway ? getRunButtonSx(setupBlockColor) : undefined}
          startIcon={
            <FontAwesomeV6Icon
              iconName={playSceneAway ? 'play' : 'flag-checkered'}
            />
          }
          onClick={onPlayGame}
        >
          {playSceneAway ? 'Run' : 'Run game'}
        </MuiButton>
      )}
    </>
  );
};

export default RunButtons;
