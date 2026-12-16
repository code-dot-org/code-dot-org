// Places a way and a distance from another, and whether a point is on a
// square. Pure, so the arithmetic is tested without a world.

import {Vector, type VectorLike} from './Vector';

export type Way = 'left' | 'right' | 'up' | 'down';
export type PlaceUnit = 'tiles' | 'pixels';

const STEPS: Record<Way, [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

/** The place so far a way from another; an unknown way is no move. */
export function placeFrom(
  at: VectorLike,
  way: string,
  amount: number,
  unit: string,
  tile: {width: number; height: number},
): Vector {
  const [across, down] = STEPS[way as Way] ?? [0, 0];
  const [width, height] =
    unit === 'pixels' ? [1, 1] : [tile.width, tile.height];
  return new Vector(
    (at?.x ?? 0) + across * amount * width,
    (at?.y ?? 0) + down * amount * height,
  );
}

/** Whether a middle is on the square around a place. */
export function onSquare(
  middle: VectorLike,
  at: VectorLike,
  tile: {width: number; height: number},
): boolean {
  return (
    Math.abs(middle.x - at.x) < tile.width / 2 &&
    Math.abs(middle.y - at.y) < tile.height / 2
  );
}
