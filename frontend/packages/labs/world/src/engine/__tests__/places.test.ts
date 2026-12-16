// Places counted out from another, and what is on the tile at a place.

import {describe, expect, it} from 'vitest';

import {ActorBuilder} from '../builders/ActorBuilder';
import {WorldBuilder} from '../builders/WorldBuilder';
import {onSquare, placeFrom} from '../core/places';

const TILE = {width: 32, height: 16};

describe('placeFrom', () => {
  it('counts tiles in the scene’s square, and pixels as they are', () => {
    expect(placeFrom({x: 0, y: 0}, 'right', 2, 'tiles', TILE)).toEqual(
      expect.objectContaining({x: 64, y: 0}),
    );
    expect(placeFrom({x: 0, y: 0}, 'up', 1, 'tiles', TILE)).toEqual(
      expect.objectContaining({x: 0, y: -16}),
    );
    expect(placeFrom({x: 5, y: 5}, 'left', 3, 'pixels', TILE)).toEqual(
      expect.objectContaining({x: 2, y: 5}),
    );
    expect(placeFrom({x: 5, y: 5}, 'sideways', 3, 'tiles', TILE)).toEqual(
      expect.objectContaining({x: 5, y: 5}),
    );
  });

  it('puts a middle on a square only inside its half tile', () => {
    expect(onSquare({x: 15, y: 7}, {x: 0, y: 0}, TILE)).toBe(true);
    expect(onSquare({x: 16, y: 0}, {x: 0, y: 0}, TILE)).toBe(false);
  });
});

describe('a world’s places', () => {
  const world = () => {
    const made = new WorldBuilder({id: 'w', name: 'W'}).instantiate();
    made.define('actors/box', new ActorBuilder({id: 'box', name: 'box'}));
    made.define('actors/gem', new ActorBuilder({id: 'gem', name: 'gem'}));
    const at = (id: string, x: number, y: number, type = 'actors/box') => ({
      type,
      id,
      properties: {positional: {position: {x, y}}},
    });
    made.defineScene(
      'scenes/one',
      {
        size: {width: 10, height: 10},
        tile: {width: 32, height: 32},
        actors: [
          at('a', 48, 48),
          at('b', 80, 48),
          at('g', 54, 48, 'actors/gem'),
        ],
      },
      'One',
      true,
    );
    made.startScene('scenes/one');
    return made;
  };
  const named = (actors: {id: string}[]) => actors.map(actor => actor.id);

  it('counts tiles in the loaded scene’s square', () => {
    const made = world();
    const right = made.placeFrom({x: 48, y: 48}, 'right', 1, 'tiles');
    expect([right.x, right.y]).toEqual([80, 48]);
  });

  it('finds what is on a tile, nearest first, and none on an empty one', () => {
    const made = world();
    expect(
      named(made.actorsAt(made.placeFrom({x: 48, y: 48}, 'right', 1, 'tiles'))),
    ).toEqual(['b']);
    expect(named(made.actorsAt({x: 48, y: 40}))).toEqual(['a', 'g']);
    expect(named(made.actorsAt({x: 56, y: 40}))).toEqual(['g', 'a']);
    expect(made.actorsAt({x: 144, y: 48})).toEqual([]);
  });

  it('gives only the kind asked for', () => {
    const made = world();
    expect(named(made.actorsAt({x: 48, y: 48}, 'actors/gem'))).toEqual(['g']);
    expect(named(made.actorsAt({x: 48, y: 48}, 'actors/box'))).toEqual(['a']);
  });
});
