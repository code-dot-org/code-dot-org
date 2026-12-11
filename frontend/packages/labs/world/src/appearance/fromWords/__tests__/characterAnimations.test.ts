import {describe, expect, it} from 'vitest';

import {valueAt} from '../../../engine/core/keyframes';
import {characterAnimations} from '../characterAnimations';

const ANIMATIONS = characterAnimations('cat.png', 30);
const cellAt = (name: keyof typeof ANIMATIONS, seconds: number) =>
  (
    valueAt(ANIMATIONS[name].tracks.sprite, seconds) as {
      cell: {x: number};
    }
  ).cell.x / 30;

describe('a built character’s animations', () => {
  it('idles between its two standing frames, for ever', () => {
    expect(ANIMATIONS.Main.loop).toBe(true);
    expect(cellAt('Main', 0)).toBe(0);
    expect(cellAt('Main', 0.7)).toBe(1);
  });

  it('walks between standing and mid-stride, faster', () => {
    expect(ANIMATIONS.Walk.loop).toBe(true);
    expect(cellAt('Walk', 0)).toBe(1);
    expect(cellAt('Walk', 0.3)).toBe(2);
  });

  it('jumps once, rising then falling', () => {
    expect(ANIMATIONS.Jump.loop).toBeUndefined();
    expect(cellAt('Jump', 0)).toBe(3);
    expect(cellAt('Jump', 0.3)).toBe(4);
  });

  it('holds its last frame for a beat, since a timeline ends at its last key', () => {
    const keys = ANIMATIONS.Main.tracks.sprite;
    expect(keys.at(-1)?.at).toBeCloseTo(4 / 3, 3);
  });
});
