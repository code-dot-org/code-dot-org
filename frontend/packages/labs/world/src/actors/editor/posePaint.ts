// Where an actor's posed picture goes in the Animations tab's preview
// (specs/ANIMATION_EDITOR_PLAN.md, step 6).
//
// The sandbox hands back the actor's picture and, apart from it, what the
// engine says of how it is drawn: how solid, its own scale and turn, and
// where an animation has moved its picture against it. This is the
// arithmetic that puts the two together, kept from the canvas that uses it.

import type {PlacementLook} from '../../runtime/messages';

/** How much of the preview's box the actor at rest fills, so it has room to move. */
export const REST_SHARE = 0.5;

export interface PosePlacement {
  /** The picture's centre, in the box's pixels. */
  x: number;
  y: number;
  /** The picture's size before it is scaled, in the box's pixels. */
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  /** Degrees. */
  turn: number;
  opacity: number;
}

/**
 * Where to draw the picture in a square box `box` pixels across, for an
 * actor `size` world units big. An actor of no known size fills the rest
 * share as a square.
 */
export function posePlacement(
  look: PlacementLook,
  size: {width: number; height: number} | undefined,
  box: number,
): PosePlacement {
  const width = size?.width || 1;
  const height = size?.height || 1;
  // Box pixels to a world unit.
  const unit = (box * REST_SHARE) / Math.max(width, height);
  const drawn = look.drawn ?? {x: 0, y: 0, scale: 1, turn: 0};
  return {
    x: box / 2 + drawn.x * unit,
    y: box / 2 + drawn.y * unit,
    width: width * unit,
    height: height * unit,
    scaleX: look.scaleX * drawn.scale,
    scaleY: look.scaleY * drawn.scale,
    turn: look.rotation + drawn.turn,
    opacity: Math.max(0, Math.min(1, look.opacity)),
  };
}
