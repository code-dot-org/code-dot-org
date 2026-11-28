// What a `play animation` block may name.
//
// The animations of the actor whose file the block is in, by the names it
// keeps them under (specs/ANIMATION_PLAN.md). An animation is its kind's, so
// there is nothing else to offer, and no row that fetches one: an animation
// is added to an actor in the Actor Editor.

import {afterEach, describe, expect, it} from 'vitest';

import {animationOptions, setKindAnimations} from '../animationOptions';

// Registry is module state; reset it between cases.
afterEach(() => setKindAnimations({}));

describe('animationOptions', () => {
  it('names what is missing, with an empty value', () => {
    // A fresh block takes its first option as its value; an empty one leaves
    // it unfinished, and generating nothing, until somebody chooses.
    expect(animationOptions()).toEqual([['(no animations yet)', '']]);
    expect(animationOptions('actors/coin')).toEqual([
      ['(no animations yet)', ''],
    ]);
  });

  it('offers the actor’s own, by the names it gave them', () => {
    setKindAnimations({'actors/coin': ['Main', 'Spin']});
    expect(animationOptions('actors/coin')).toEqual([
      ['Main', 'Main'],
      ['Spin', 'Spin'],
    ]);
  });

  it('offers the other kinds’ after its own, one row to a name', () => {
    // The block plays on any actor: a screen plays a Portrait's Enters.
    setKindAnimations({
      'actors/coin': ['Main', 'Spin'],
      'actors/gem': ['Main', 'Glint'],
    });
    expect(animationOptions('actors/gem')).toEqual([
      ['Main', 'Main'],
      ['Glint', 'Glint'],
      ['Spin', 'Spin'],
    ]);
    expect(animationOptions()).toEqual([
      ['Glint', 'Glint'],
      ['Main', 'Main'],
      ['Spin', 'Spin'],
    ]);
  });

  it('has no import row', () => {
    setKindAnimations({'actors/coin': ['Main']});
    expect(animationOptions('actors/coin').map(([text]) => text)).not.toContain(
      '(import…)',
    );
  });
});
