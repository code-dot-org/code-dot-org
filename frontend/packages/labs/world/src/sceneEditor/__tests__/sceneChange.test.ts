// What an undo or a redo says it changed (sceneEditor/sceneChange).

import {describe, expect, it} from 'vitest';

import {sceneChange} from '../sceneChange';
import type {SceneDoc, Placement} from '../sceneModel';

const coin = (id: string, x = 48): Placement => ({
  type: 'actors/coin',
  id,
  properties: {positional: {position: {x, y: 48}}},
});

const scene = (...actors: Placement[]): SceneDoc => ({
  type: 'scene',
  size: {width: 10, height: 10},
  tile: {width: 32, height: 32},
  actors,
});

describe('what a scene change was', () => {
  it('names a placement added, removed or moved', () => {
    expect(sceneChange(scene(coin('a')), scene(coin('a'), coin('b')))).toBe(
      'added b',
    );
    expect(sceneChange(scene(coin('a'), coin('b')), scene(coin('a')))).toBe(
      'removed b',
    );
    expect(sceneChange(scene(coin('a')), scene(coin('a', 96)))).toBe('moved a');
  });

  it('tells a move from another change to the same placement', () => {
    const scaled = {
      ...coin('a'),
      properties: {positional: {position: {x: 48, y: 48}, scale: 2}},
    };
    expect(sceneChange(scene(coin('a')), scene(scaled))).toBe('changed a');
  });

  it('calls an id gone and one come, of the same kind, a rename', () => {
    expect(sceneChange(scene(coin('a')), scene(coin('gold')))).toBe(
      'renamed a to gold',
    );
  });

  it('counts past three', () => {
    const four = ['a', 'b', 'c', 'd'].map(id => coin(id));
    expect(sceneChange(scene(), scene(...four))).toBe('added 4 actors');
    expect(sceneChange(scene(), scene(...four.slice(0, 3)))).toBe(
      'added a, b and c',
    );
  });

  it('names what is the scene’s own', () => {
    expect(
      sceneChange(scene(), {...scene(), size: {width: 12, height: 10}}),
    ).toBe('changed the size');
    expect(sceneChange(scene(), {...scene(), backgroundColor: '#000000'})).toBe(
      'changed the look',
    );
    expect(sceneChange(scene(), scene())).toBe('a change');
  });
});
