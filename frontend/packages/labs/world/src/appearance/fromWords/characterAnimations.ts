// What a built character can play: its strip's frames as timelines, timed as
// Quest Builder plays them (characterAnimations.CHARACTER_STRIP_POSES, at 30
// cycles a second).
//
// Main idles between its two standing frames, so a character put down is
// already alive. Walk and Jump are there to be played by name (`play
// animation`); nothing here plays them when the actor moves, which is a
// rule's job and no rule does it yet.

import type {Timeline} from '../../engine/core/keyframes';

import {CHARACTER_FRAMES} from './imageCache';

/** One frame of the strip, as a picture key holds it. */
const frame = (sprite: string, cell: number, index: number) => ({
  sprite,
  cell: {x: index * cell, y: 0, width: cell, height: cell},
});

/**
 * Frames in turn, each `seconds` long. The last is keyed again at the end,
 * because a timeline ends at its last key.
 */
const flipbook = (
  sprite: string,
  cell: number,
  frames: readonly number[],
  seconds: number,
  loop: boolean,
): Timeline => ({
  ...(loop ? {loop: true} : {}),
  tracks: {
    sprite: [
      ...frames.map((index, at) => ({
        at: round(at * seconds),
        value: frame(sprite, cell, index),
      })),
      {
        at: round(frames.length * seconds),
        value: frame(sprite, cell, frames[frames.length - 1]),
      },
    ],
  },
});

const round = (seconds: number) => Math.round(seconds * 1000) / 1000;

const at = (name: (typeof CHARACTER_FRAMES)[number]) =>
  CHARACTER_FRAMES.indexOf(name);

/** Main, Walk and Jump, for a strip of square `cell`s in `sprite`. */
export function characterAnimations(
  sprite: string,
  cell: number,
): Record<'Main' | 'Walk' | 'Jump', Timeline> {
  return {
    Main: flipbook(sprite, cell, [at('idling'), at('base')], 20 / 30, true),
    Walk: flipbook(sprite, cell, [at('base'), at('walking')], 8 / 30, true),
    Jump: flipbook(sprite, cell, [at('jumping'), at('landing')], 8 / 30, false),
  };
}
