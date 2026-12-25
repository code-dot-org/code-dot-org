import {GameKey} from './playBar';

// How far a stick tilts, out of 1, before it counts as a direction.
const STICK_THRESHOLD = 0.5;

const SPACE_BUTTON = 0;
// The direction pad's button numbers in the standard gamepad layout.
const DPAD_BUTTONS: [number, GameKey][] = [
  [12, 'up'],
  [13, 'down'],
  [14, 'left'],
  [15, 'right'],
];

/** The fields of the browser's Gamepad that `gamepadKeys` reads. */
export interface GamepadState {
  mapping: string;
  axes: readonly number[];
  buttons: readonly {pressed: boolean}[];
}

/** The game keys held on any connected gamepad. */
export function gamepadKeys(
  pads: readonly (GamepadState | null)[]
): Set<GameKey> {
  const keys = new Set<GameKey>();
  for (const pad of pads) {
    if (!pad) {
      continue;
    }
    const [x = 0, y = 0] = pad.axes;
    if (x <= -STICK_THRESHOLD) {
      keys.add('left');
    } else if (x >= STICK_THRESHOLD) {
      keys.add('right');
    }
    if (y <= -STICK_THRESHOLD) {
      keys.add('up');
    } else if (y >= STICK_THRESHOLD) {
      keys.add('down');
    }
    if (pad.buttons[SPACE_BUTTON]?.pressed) {
      keys.add('space');
    }
    if (pad.mapping === 'standard') {
      for (const [button, key] of DPAD_BUTTONS) {
        if (pad.buttons[button]?.pressed) {
          keys.add(key);
        }
      }
    }
  }
  return keys;
}
