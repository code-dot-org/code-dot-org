import {describe, expect, it} from 'vitest';

import {actorAt} from '../../actors/enhance/actorPatch';
import {stockEffect} from '../../effect/stock';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {projectFiles} from '../../runtime/projectFiles';
import {
  holdStockEffect,
  starterEffectChoices,
  starterEffectOf,
  withKindEffect,
} from '../starterEffects';

const hero = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};

describe('the simple lab’s looping effects', () => {
  it('offers loops only, each for an actor or for a scene', () => {
    for (const fit of ['actor', 'scene'] as const) {
      const offered = starterEffectChoices(fit);
      expect(offered.length).toBeGreaterThan(3);
      for (const {value} of offered) {
        expect(stockEffect(value)?.document.oneShot).toBeUndefined();
      }
    }
    expect(starterEffectChoices('actor').map(one => one.value)).toContain(
      'glow',
    );
    expect(starterEffectChoices('scene').map(one => one.value)).toContain(
      'rain',
    );
  });

  it('gives a kind one effect, copying its file in once', () => {
    const glowing = withKindEffect(COLLECTOR_SOURCE, hero, 'glow');
    expect(Object.keys(projectFiles(glowing))).toContain('effects/glow.effect');
    expect(actorAt(glowing, hero)?.effects).toEqual([
      {effect: 'effects/glow', on: true},
    ]);
    expect(starterEffectOf(actorAt(glowing, hero)?.effects)).toBe('glow');
    expect(holdStockEffect(glowing, 'glow')).toBe(glowing);
  });

  it('replaces the one it had, and takes it off for none', () => {
    const glowing = withKindEffect(COLLECTOR_SOURCE, hero, 'glow');
    const frozen = withKindEffect(glowing, hero, 'frozen');
    expect(actorAt(frozen, hero)?.effects).toEqual([
      {effect: 'effects/frozen', on: true},
    ]);
    const bare = withKindEffect(frozen, hero, '');
    expect(actorAt(bare, hero)?.effects).toBeUndefined();
    expect(starterEffectOf(actorAt(bare, hero)?.effects)).toBe('');
  });
});
