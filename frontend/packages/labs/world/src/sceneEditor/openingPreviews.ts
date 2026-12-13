// The recorded game each kind's button plays in the opening
// (specs/STARTER_OPENING_PLAN.md): one strip PNG a kind, its frames in a
// row, recorded from a real small game (`record/openingDemos`).

import type {GameKind} from '../gameKind';
import {framesIn} from '../rules/demos/types';
import {getDemoBaseUrl} from '../runtime/worldConfig';

/** One frame: the demo game's whole scene, ten tiles each way. */
export const OPENING_PREVIEW_SIZE = {width: 320, height: 320} as const;

/** How long each recording runs. Here, since the dialog counts its frames. */
export const OPENING_PREVIEW_SECONDS: Readonly<Record<GameKind, number>> = {
  'top-down': 4,
  side: 4,
  'turn-based': 4,
};

export interface OpeningPreview {
  url: string;
  frames: number;
  width: number;
  height: number;
}

export const openingPreview = (kind: GameKind): OpeningPreview => ({
  url: `${getDemoBaseUrl()}kinds/${kind}.png`,
  frames: framesIn(OPENING_PREVIEW_SECONDS[kind]),
  ...OPENING_PREVIEW_SIZE,
});
