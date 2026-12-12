import {describe, expect, it} from 'vitest';

import {withPicture} from '../starterPicture';

const actor = (animations?: object) =>
  JSON.stringify({type: 'actor', name: 'Ball', traits: ['A#B'], animations});

describe('a picture chosen on a starter level’s card', () => {
  it('is the actor’s Main, one still picture', () => {
    const made = JSON.parse(withPicture(actor(), {sprite: 'coin.png'}));
    expect(made.animations.Main.tracks.sprite).toEqual([
      {at: 0, value: 'coin.png'},
    ]);
    expect(made.traits).toEqual(['A#B']);
  });

  it('replaces a Main that moved, and keeps the other animations', () => {
    const made = JSON.parse(
      withPicture(
        actor({
          Main: {
            loop: true,
            tracks: {
              sprite: [
                {at: 0, value: 'a.png'},
                {at: 1, value: 'b.png'},
              ],
            },
          },
          Hop: {loop: false, tracks: {opacity: [{at: 0, value: 1}]}},
        }),
        {sprite: 'coin.png'},
      ),
    );
    expect(made.animations.Main.tracks.sprite).toHaveLength(1);
    expect(made.animations.Hop).toBeDefined();
  });

  it('keeps the cell of a sheet as its rectangle', () => {
    const rect = {x: 32, y: 0, width: 32, height: 32};
    const made = JSON.parse(
      withPicture(actor(), {sprite: 'sheet.png', cell: 1, rect}),
    );
    expect(made.animations.Main.tracks.sprite[0].value).toEqual({
      sprite: 'sheet.png',
      cell: rect,
    });
  });

  it('writes a built character’s own animations, Main among them', () => {
    const made = JSON.parse(
      withPicture(actor({Hop: {tracks: {}}}), {
        sprite: 'cat.png',
        cell: 1,
        animations: {Main: {loop: true, tracks: {}}, Walk: {tracks: {}}},
      }),
    );
    expect(Object.keys(made.animations).sort()).toEqual([
      'Hop',
      'Main',
      'Walk',
    ]);
    expect(made.animations.Main).toEqual({loop: true, tracks: {}});
  });

  it('leaves a file that is not an actor as it was', () => {
    expect(withPicture('not json', {sprite: 'coin.png'})).toBe('not json');
  });
});
