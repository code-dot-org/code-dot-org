import {useEffect, useRef} from 'react';

import {gamepadKeys, GamepadState} from './gamepad';
import {GAME_KEY_CODES, GameKey} from './playBar';

/** `repeat` is true for a key the gamepad was already holding. */
export type GamepadKeyHandler = (
  key: GameKey,
  down: boolean,
  repeat: boolean
) => void;

const GAME_KEYS = Object.keys(GAME_KEY_CODES) as GameKey[];

// `getGamepads` throws in a page that is not allowed to use gamepads.
function connectedGamepads(): (GamepadState | null)[] {
  try {
    return Array.from(navigator.getGamepads?.() ?? []);
  } catch {
    return [];
  }
}

/**
 * Game keys still held when `enabled` turns false or the component
 * unmounts are released.
 */
export default function useGamepad(
  enabled: boolean,
  onGameKey: GamepadKeyHandler
): void {
  const onGameKeyRef = useRef(onGameKey);
  onGameKeyRef.current = onGameKey;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const held = new Set<GameKey>();
    let frame: number | null = null;
    // A held key is sent on every read, because p5 forgets which keys are
    // down when the window loses focus.
    const hold = (keys: Set<GameKey>) => {
      for (const key of GAME_KEYS) {
        if (keys.has(key)) {
          onGameKeyRef.current(key, true, held.has(key));
          held.add(key);
        } else if (held.delete(key)) {
          onGameKeyRef.current(key, false, false);
        }
      }
    };
    // The browser sends no events for gamepad buttons or sticks, so they
    // are read every frame.
    const read = () => {
      const pads = connectedGamepads();
      hold(gamepadKeys(pads));
      frame = pads.some(Boolean) ? window.requestAnimationFrame(read) : null;
    };
    const start = () => {
      if (frame === null) {
        read();
      }
    };
    window.addEventListener('gamepadconnected', start);
    start();
    return () => {
      window.removeEventListener('gamepadconnected', start);
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
      }
      hold(new Set());
    };
  }, [enabled]);
}
