// What each kind's preview shows is what its demo game does
// (specs/STARTER_OPENING_PLAN.md).

import {describe, expect, it} from 'vitest';

import {WORLD_SPACE_ID} from '../../../engine';
import {GAME_KINDS} from '../../../gameKind';
import {openingPreview, OPENING_PREVIEW_SIZE} from '../../openingPreviews';
import {OPENING_DEMOS} from '../openingDemos';
import {playOpeningDemo} from '../openingStage';

describe('a kind’s demo game', () => {
  it.each(GAME_KINDS)(
    'for %s has its Hero collect every gem, in shot',
    async kind => {
      const {world, frames} = await playOpeningDemo(kind);
      expect(frames).toHaveLength(openingPreview(kind).frames);
      const wearing = (sprite: string) =>
        world
          .renderSnapshot()
          .filter(
            state =>
              state.space === WORLD_SPACE_ID && state.frame?.sprite === sprite,
          );
      expect(OPENING_DEMOS[kind].gems.length).toBeGreaterThan(0);
      expect(wearing('gem.png')).toHaveLength(0);
      const [hero] = wearing('player.png');
      expect(hero.x).toBeGreaterThan(0);
      expect(hero.x).toBeLessThan(OPENING_PREVIEW_SIZE.width);
      expect(hero.y).toBeGreaterThan(0);
      expect(hero.y).toBeLessThan(OPENING_PREVIEW_SIZE.height);
    },
    30_000,
  );
});
