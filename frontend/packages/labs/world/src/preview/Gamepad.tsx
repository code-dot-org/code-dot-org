// The gamepad under the preview: a D-pad for the arrows the game reads, and
// A (Jump) and B (Action) for its named keys (`gamepadLayout`). A press holds
// the key in the game as the keyboard would (`PhaserBinding.padKey`), so every
// rule and handler answers it unchanged.

import classNames from 'classnames';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import styles from './gamepad.module.css';
import {keyLabel, type Direction, type GamepadLayout} from './gamepadLayout';

const MIRRORED = 'worldLab.gamepad.mirrored';

/** The viewer's own choice of sides, kept in this browser where it can be. */
const remembered = (): boolean => {
  try {
    return window.localStorage.getItem(MIRRORED) === 'true';
  } catch {
    return false;
  }
};

interface PadButtonProps {
  /** The key it holds, by our name. */
  keyName: string;
  label: string;
  className: string;
  disabled?: boolean;
  onKey: (key: string, down: boolean) => void;
  children: React.ReactNode;
}

/**
 * One button that holds a key while it is held: by a pointer, which it keeps
 * so a finger sliding off still lets go, or by Enter or Space for a keyboard
 * or a switch. It takes no focus from a pointer, so the game keeps the
 * keyboard.
 */
const PadButton = ({
  keyName,
  label,
  className,
  disabled,
  onKey,
  children,
}: PadButtonProps) => {
  const [held, setHeld] = useState(false);
  const heldRef = useRef(false);
  const hold = (down: boolean) => {
    if (heldRef.current !== down) {
      heldRef.current = down;
      setHeld(down);
      onKey(keyName, down);
    }
  };
  const latest = useRef(hold);
  latest.current = hold;
  useEffect(() => () => latest.current(false), []);
  return (
    <button
      type="button"
      className={classNames(className, held && styles.held)}
      aria-label={label}
      disabled={disabled}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        hold(true);
      }}
      onPointerUp={() => hold(false)}
      onPointerCancel={() => hold(false)}
      onLostPointerCapture={() => hold(false)}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
          event.preventDefault();
          hold(true);
        }
      }}
      onKeyUp={(event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
          hold(false);
        }
      }}
      onBlur={() => hold(false)}
    >
      {children}
    </button>
  );
};

const ARROWS: ReadonlyArray<[Direction, string]> = [
  ['up', 'caret-up'],
  ['left', 'caret-left'],
  ['right', 'caret-right'],
  ['down', 'caret-down'],
];

export interface GamepadProps {
  layout: GamepadLayout;
  onKey: (key: string, down: boolean) => void;
}

export const Gamepad = ({layout, onKey}: GamepadProps) => {
  const [mirrored, setMirrored] = useState(remembered);
  const mirror = () =>
    setMirrored(was => {
      try {
        window.localStorage.setItem(MIRRORED, String(!was));
      } catch {
        // Kept for this visit only.
      }
      return !was;
    });
  const hasButtons = Boolean(layout.jump || layout.action);
  return (
    <section
      aria-label="Gamepad"
      className={classNames(styles.pad, mirrored && styles.mirrored)}
    >
      {layout.dpad ? (
        <div role="group" aria-label="Arrows" className={styles.dpad}>
          {ARROWS.map(([direction, icon]) => (
            <PadButton
              key={direction}
              keyName={`${direction} arrow`}
              label={`${keyLabel(`${direction} arrow`)}`}
              className={classNames(styles.arrow, styles[direction])}
              disabled={!layout.dpad?.[direction]}
              onKey={onKey}
            >
              <FontAwesomeV6Icon iconName={icon} iconStyle="solid" />
            </PadButton>
          ))}
          <span className={styles.hub} aria-hidden />
        </div>
      ) : (
        <span className={styles.spacer} />
      )}
      {layout.dpad && hasButtons && (
        <button
          type="button"
          className={styles.swap}
          aria-label="Swap sides"
          aria-pressed={mirrored}
          title="Swap sides"
          onPointerDown={event => event.preventDefault()}
          onClick={mirror}
        >
          <FontAwesomeV6Icon
            iconName="arrow-right-arrow-left"
            iconStyle="solid"
          />
        </button>
      )}
      {hasButtons ? (
        <div role="group" aria-label="Buttons" className={styles.buttons}>
          {layout.action && (
            <span className={classNames(styles.face, styles.b)}>
              <PadButton
                keyName={layout.action}
                label={`Action, ${keyLabel(layout.action)}`}
                className={styles.round}
                onKey={onKey}
              >
                B
              </PadButton>
              <span className={styles.caption} aria-hidden>
                Action · {keyLabel(layout.action)}
              </span>
            </span>
          )}
          {layout.jump && (
            <span className={classNames(styles.face, styles.a)}>
              <PadButton
                keyName={layout.jump}
                label={`Jump, ${keyLabel(layout.jump)}`}
                className={styles.round}
                onKey={onKey}
              >
                A
              </PadButton>
              <span className={styles.caption} aria-hidden>
                Jump · {keyLabel(layout.jump)}
              </span>
            </span>
          )}
        </div>
      ) : (
        <span className={styles.spacer} />
      )}
    </section>
  );
};
