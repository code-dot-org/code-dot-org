// The gamepad under the preview: a D-pad or a joystick for the arrows the game
// reads, and A (Jump) and B (Action) for its named keys (`gamepadLayout`), on
// the side the viewer chose (`gamepadChoice`). A press holds the key in the
// game as the keyboard would (`PhaserBinding.padKey`), so every rule and
// handler answers it unchanged.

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
import {
  keyLabel,
  stickDirection,
  type Direction,
  type GamepadLayout,
} from './gamepadLayout';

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

/**
 * What tells the two buttons apart: a shape, and a color, never a letter, so
 * a button bound to the E key is not also called B. Jump is a triangle,
 * pointing the way a jump goes; Action a circle. The colors are Okabe and
 * Ito's, apart under the common color-vision deficiencies.
 */
const FaceShape = ({shape}: {shape: 'triangle' | 'circle'}) => (
  <svg width={22} height={22} viewBox="0 0 22 22" aria-hidden>
    {shape === 'triangle' ? (
      <path
        d="M11 3 L20 18 H2 Z"
        fill="none"
        stroke="#3fc49a"
        strokeWidth={3}
        strokeLinejoin="round"
      />
    ) : (
      <circle
        cx={11}
        cy={11}
        r={8}
        fill="none"
        stroke="#f07a3a"
        strokeWidth={3}
      />
    )}
  </svg>
);

const ARROWS: ReadonlyArray<[Direction, string]> = [
  ['up', 'caret-up'],
  ['left', 'caret-left'],
  ['right', 'caret-right'],
  ['down', 'caret-down'],
];

/** How far the knob travels from the middle, in pixels. */
const STICK_REACH = 34;

/**
 * A joystick for a touch screen: drag the knob, and the arrow whose quarter
 * of the circle it is in is held (`stickDirection`), one at a time. Let go,
 * and it springs back and holds nothing.
 */
const Stick = ({
  lit,
  onKey,
}: {
  lit: Readonly<Record<Direction, boolean>>;
  onKey: (key: string, down: boolean) => void;
}) => {
  const [knob, setKnob] = useState({x: 0, y: 0});
  const holding = useRef<Direction | undefined>(undefined);
  const hold = (direction: Direction | undefined) => {
    if (holding.current === direction) {
      return;
    }
    if (holding.current) {
      onKey(`${holding.current} arrow`, false);
    }
    holding.current = direction;
    if (direction) {
      onKey(`${direction} arrow`, true);
    }
  };
  const latest = useRef(hold);
  latest.current = hold;
  useEffect(() => () => latest.current(undefined), []);
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    const scale = Math.min(1, STICK_REACH / (Math.hypot(dx, dy) || 1));
    setKnob({x: dx * scale, y: dy * scale});
    hold(stickDirection(dx, dy, STICK_REACH, lit));
  };
  const letGo = () => {
    setKnob({x: 0, y: 0});
    hold(undefined);
  };
  return (
    <div
      role="group"
      aria-label="Joystick"
      className={styles.stick}
      onPointerDown={event => {
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        follow(event);
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          follow(event);
        }
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
    >
      <span
        className={styles.knob}
        style={{transform: `translate(${knob.x}px, ${knob.y}px)`}}
        aria-hidden
      />
    </div>
  );
};

export interface GamepadProps {
  layout: GamepadLayout;
  onKey: (key: string, down: boolean) => void;
  /** Which side the arrows are on; the buttons take the other. */
  side?: 'left' | 'right';
  /** A joystick in place of the D-pad. */
  stick?: boolean;
  /** Whether pressing Action would do something now: it glows. */
  offering?: boolean;
  /** The most it may be across, in pixels; unset, it fills its row. */
  maxWidth?: number;
}

export const Gamepad = ({
  layout,
  onKey,
  side = 'left',
  stick = false,
  offering = false,
  maxWidth,
}: GamepadProps) => {
  const hasButtons = Boolean(layout.jump || layout.action);
  // A held touch is a long press to the browser, which opens its menu.
  const pad = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = pad.current;
    const refuse = (event: Event) => event.preventDefault();
    element?.addEventListener('contextmenu', refuse);
    return () => element?.removeEventListener('contextmenu', refuse);
  }, []);
  return (
    <section
      aria-label="Gamepad"
      className={classNames(styles.pad, side === 'right' && styles.mirrored)}
      ref={pad}
    >
      <div
        className={styles.body}
        style={maxWidth === undefined ? undefined : {maxWidth}}
      >
        {layout.dpad && stick ? (
          <Stick lit={layout.dpad} onKey={onKey} />
        ) : layout.dpad ? (
          <div className={styles.well}>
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
          </div>
        ) : (
          <span className={styles.spacer} />
        )}
        {hasButtons ? (
          <div role="group" aria-label="Buttons" className={styles.buttons}>
            {layout.action && (
              <span className={classNames(styles.face, styles.action)}>
                <span className={styles.socket}>
                  <PadButton
                    keyName={layout.action}
                    label={`Action, ${keyLabel(layout.action)}${offering ? ', ready' : ''}`}
                    className={classNames(
                      styles.round,
                      offering && styles.ready,
                    )}
                    onKey={onKey}
                  >
                    <FaceShape shape="circle" />
                  </PadButton>
                </span>
                <span className={styles.caption} aria-hidden>
                  Action · {keyLabel(layout.action)}
                </span>
              </span>
            )}
            {layout.jump && (
              <span className={classNames(styles.face, styles.jump)}>
                <span className={styles.socket}>
                  <PadButton
                    keyName={layout.jump}
                    label={`Jump, ${keyLabel(layout.jump)}`}
                    className={styles.round}
                    onKey={onKey}
                  >
                    <FaceShape shape="triangle" />
                  </PadButton>
                </span>
                <span className={styles.caption} aria-hidden>
                  Jump · {keyLabel(layout.jump)}
                </span>
              </span>
            )}
          </div>
        ) : (
          <span className={styles.spacer} />
        )}
      </div>
    </section>
  );
};
