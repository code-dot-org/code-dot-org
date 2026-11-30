// The on-screen game controls under the playspace: which set a scene wants,
// and the game keys its buttons press.

import {KeyCodes} from '@cdo/apps/constants';

/** What the engine reports about the scene now running. */
export interface ControlsState {
  /** A platform scene, where the player jumps against gravity. */
  platformer: boolean;
  gravity: number;
}

/** Which arrow jumps: the up arrow under gravity, the down arrow when
    gravity pulls up (the player stands on the ceiling); none, with all four
    steering, when there is no gravity; or no arrows at all. */
export type ArrowSet = 'jump' | 'jumpDown' | 'steer' | 'none';

/** A story scene has nothing to steer. */
export function arrowSetFor(state: ControlsState): ArrowSet {
  if (!state.platformer) {
    return 'none';
  }
  if (state.gravity === 0) {
    return 'steer';
  }
  return state.gravity > 0 ? 'jump' : 'jumpDown';
}

export const ARROW_AND_SPACE_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  ' ',
  'Spacebar',
]);

export type GameKey = 'left' | 'right' | 'up' | 'down';

/** The legacy key code p5 knows each game key by. */
export const GAME_KEY_CODES: Record<GameKey, number> = {
  left: KeyCodes.LEFT,
  right: KeyCodes.RIGHT,
  up: KeyCodes.UP,
  down: KeyCodes.DOWN,
};

export type GameKeyHandler = (key: GameKey, down: boolean) => void;
