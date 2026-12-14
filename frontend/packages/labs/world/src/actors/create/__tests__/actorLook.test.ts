// What an actor looks like and how big it is drawn, read off its data and
// changed in it. The part that can go silently wrong is the writing: two
// answers to what an actor looks like, or to its scale, is an actor where the
// last one wins and nothing says so.

import {describe, expect, it} from 'vitest';

import {actorDocument, type ActorSpec} from '../../actorDocument';
import {lookOf, withLook} from '../actorLook';

const actor = (spec: Partial<ActorSpec> = {}) =>
  actorDocument({name: 'Chaser', ...spec});

describe('reading a look', () => {
  it('finds a still picture', () => {
    expect(lookOf(actor({sprite: 'coin.png'}))).toEqual({
      kind: 'sprite',
      value: 'coin.png',
    });
  });

  it('says nothing for an actor that paints itself', () => {
    // A real answer rather than a missing one: an interface actor draws its
    // own picture and must not carry one over the top (`specs/UI_ACTORS.md`).
    expect(lookOf(actor({traits: ['Writing#ShowsTextTrait']}))).toBeUndefined();
    expect(lookOf(actor())).toBeUndefined();
  });
});

describe('changing a look', () => {
  it('gives a picture to an actor that had none', () => {
    const after = withLook(actor({traits: ['A#B']}), {
      kind: 'sprite',
      value: 'coin.png',
    });

    expect(lookOf(after)).toEqual({kind: 'sprite', value: 'coin.png'});
    expect(JSON.parse(after).traits).toEqual(['A#B']);
  });

  it('REPLACES the one that was there, rather than adding a second', () => {
    const after = withLook(actor({sprite: 'coin.png'}), {
      kind: 'animation',
      value: 'coinSpin',
    });

    // An animation from the library is the actor's own Main
    // (specs/ANIMATION_PLAN.md), in the picture's place.
    const written = JSON.parse(after);
    expect(Object.keys(written.animations)).toEqual(['Main']);
    expect(written.animations.Main.tracks.sprite).toHaveLength(7);
  });

  it('keeps the actor’s other animations', () => {
    const after = withLook(
      actor({sprite: 'coin.png', animations: {Hop: {tracks: {}}}}),
      {kind: 'sprite', value: 'crawler.png'},
    );

    expect(Object.keys(JSON.parse(after).animations).sort()).toEqual([
      'Hop',
      'Main',
    ]);
    expect(lookOf(after)).toEqual({kind: 'sprite', value: 'crawler.png'});
  });

  it('takes a built character’s animations, its Main among them', () => {
    const after = withLook(actor({sprite: 'coin.png'}), {
      kind: 'sprite',
      value: 'cat.png',
      animations: {Main: {loop: true, tracks: {}}, Jump: {tracks: {}}},
    });

    const written = JSON.parse(after).animations;
    expect(Object.keys(written).sort()).toEqual(['Jump', 'Main']);
    expect(written.Main).toEqual({loop: true, tracks: {}});
  });

  it('leaves a file that is not an actor alone', () => {
    const empty = JSON.stringify({blocks: {blocks: []}});

    expect(withLook(empty, {kind: 'sprite', value: 'coin.png'})).toBe(empty);
  });
});
