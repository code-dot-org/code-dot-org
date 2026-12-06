// One knob of an effect, turned and read without restating the rest
// (core/effectKnobs; specs/EFFECTS_PLAN.md §16).

import {describe, expect, it} from 'vitest';

import type {EffectDocument} from '../../effect/model/types';
import {ActorBuilder} from '../builders/ActorBuilder';
import {WorldBuilder} from '../builders/WorldBuilder';
import {PositionalTrait, SpatialRule} from '../rules/spatial';

const doc: EffectDocument = {
  version: 1,
  name: 'Perspective',
  parameters: [],
  nodes: [],
  edges: [],
  functions: [],
};

const world = () =>
  new WorldBuilder({id: 'w', name: 'W'})
    .defineLayer({id: 'track'})
    .useRules([SpatialRule])
    .instantiate();

describe('a knob of an effect on a place', () => {
  it('turns one knob and keeps the others, in each place', () => {
    const game = world();
    game.addEffect('effects/p', doc, {spread: 0.2, reach: 0.25});
    game.addScreenEffect('effects/p', doc, {spread: 0.2});
    game.addLayerEffect('effects/p', doc, {spread: 0.2}, 'track');
    game.addBackgroundEffect('effects/p', doc, undefined, 'track');

    game.setPlaceEffectValue('world', 'effects/p', 'heading', 90);
    game.setPlaceEffectValue('screen', 'effects/p', 'heading', 45);
    game.setPlaceEffectValue('layer', 'effects/p', 'heading', 30, 'track');
    game.setPlaceEffectValue(
      'background',
      'effects/p',
      'tint',
      [1, 0, 0],
      'track',
    );

    expect(game.effects()[0].values).toEqual({
      spread: 0.2,
      reach: 0.25,
      heading: 90,
    });
    expect(game.placeEffectValue('screen', 'effects/p', 'heading', 0)).toBe(45);
    expect(
      game.placeEffectValue('layer', 'effects/p', 'heading', 0, 'track'),
    ).toBe(30);
    expect(
      game.placeEffectValue('layer', 'effects/p', 'spread', 0, 'track'),
    ).toBe(0.2);
    expect(
      game.placeEffectValue(
        'background',
        'effects/p',
        'tint',
        [0, 0, 0],
        'track',
      ),
    ).toEqual([1, 0, 0]);
  });

  it('leaves an effect not playing there alone, and reads its default', () => {
    const game = world();
    game.setPlaceEffectValue('world', 'effects/p', 'heading', 90);
    expect(game.effects()).toEqual([]);
    expect(game.placeEffectValue('world', 'effects/p', 'heading', 7)).toBe(7);
    // …and a knob never set on one that is playing.
    game.addEffect('effects/p', doc);
    expect(game.placeEffectValue('world', 'effects/p', 'heading', 7)).toBe(7);
  });

  it('is replayed from a description into the world built from it', () => {
    const game = new WorldBuilder({id: 'w', name: 'W'})
      .useRules([SpatialRule])
      .addEffect('effects/p', doc, {spread: 0.2})
      .setPlaceEffectValue('world', 'effects/p', 'heading', 90)
      .instantiate();
    expect(game.effects()[0].values).toEqual({spread: 0.2, heading: 90});
  });
});

describe('a knob of an effect on an actor', () => {
  it('turns one knob and keeps the others; reads its default otherwise', () => {
    const actor = new ActorBuilder({id: 'kart', name: 'Kart'})
      .useTraits([PositionalTrait])
      .addEffect('effects/p', doc, {spread: 0.2})
      .instantiate();
    actor.setEffectValue('effects/p', 'heading', 90);
    expect(actor.effects()[0].values).toEqual({spread: 0.2, heading: 90});
    expect(actor.effectValue('effects/p', 'heading', 0)).toBe(90);
    expect(actor.effectValue('effects/q', 'heading', 3)).toBe(3);
    actor.setEffectValue('effects/q', 'heading', 1);
    expect(actor.effects()).toHaveLength(1);
  });
});
