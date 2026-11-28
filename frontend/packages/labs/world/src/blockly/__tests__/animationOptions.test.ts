// What a `play animation` block may name.
//
// The animations of the actor whose file the block is in, by the names it
// keeps them under (specs/ANIMATION_PLAN.md). An animation is its kind's, so
// there is nothing else to offer, and no row that fetches one: an animation
// is added to an actor in the Actor Editor.

import {afterEach, describe, expect, it} from 'vitest';

import {
  animationOptions,
  playAnimationOptions,
  setKindAnimations,
} from '../animationOptions';
import {setActorParents} from '../moduleOptions';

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

describe('what `play animation` offers', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 8.
  afterEach(() => setActorParents({}));

  /** A `play animation` whose ACTOR socket holds `target`. */
  const playing = (target: object | null) =>
    ({
      getInputTargetBlock: (name: string) => (name === 'ACTOR' ? target : null),
    }) as never;

  /** `the ⟨kind⟩`, which names its kind in a field. */
  const the = (kind: string) => ({
    type: 'world_actor_kind',
    getFieldValue: (name: string) => (name === 'ACTOR' ? kind : null),
  });

  it('is the target kind’s own, where the blocks say which kind', () => {
    setKindAnimations({
      'actors/coin': ['Main', 'Spin'],
      'actors/portrait': ['Enters', 'Leaves'],
    });
    expect(playAnimationOptions(playing(the('actors/portrait')))).toEqual([
      ['Enters', 'Enters'],
      ['Leaves', 'Leaves'],
    ]);
  });

  it('has what the kind acts like has, after its own', () => {
    setKindAnimations({
      'actors/gem': ['Shine'],
      'actors/coin': ['Main', 'Spin'],
    });
    setActorParents({'actors/gem': 'actors/coin'});
    expect(
      playAnimationOptions(playing(the('actors/gem'))).map(([name]) => name),
    ).toEqual(['Shine', 'Main', 'Spin']);
  });

  it('keeps showing the one chosen, though the kind has lost it', () => {
    setKindAnimations({'actors/coin': ['Main']});
    expect(
      playAnimationOptions(playing(the('actors/coin')), 'Spin').map(
        ([name]) => name,
      ),
    ).toEqual(['Main', 'Spin']);
  });

  it('is every kind’s where nothing says, or the kind has none', () => {
    setKindAnimations({'actors/coin': ['Main', 'Spin']});
    const all = [
      ['Main', 'Main'],
      ['Spin', 'Spin'],
    ];
    expect(playAnimationOptions(playing(null))).toEqual(all);
    expect(playAnimationOptions(playing(the('actors/rock')))).toEqual(all);
    // A value that is not a kind: a variable, a list's first.
    expect(
      playAnimationOptions(
        playing({type: 'variables_get', getFieldValue: () => 'shot'}),
      ),
    ).toEqual(all);
  });
});
