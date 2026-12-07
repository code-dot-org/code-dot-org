// A map's or a screen's code compiled, its placements lent
// (specs/LAZY_MAPS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {WorldBuilder} from '../../engine';
import {FILE_IDS} from '../fileIds';
import {
  compiledFiles,
  mapScript,
  mapsSignature,
  projectMaps,
  screenScript,
  scriptedMaps,
} from '../projectMaps';

const coin = (id: string, x: number) => ({
  type: 'actors/coin',
  id,
  properties: {positional: {position: {x, y: 0}}},
});

const plain = (x: number) =>
  JSON.stringify({type: 'map', actors: [coin('A', x), coin('B', 0)]});

const scripted = (x: number) =>
  JSON.stringify({
    type: 'map',
    actors: [{...coin('A', x), blocks: {blocks: {}}}, coin('B', 0)],
  });

describe('what of a map compiles', () => {
  it('is nothing for a map with no code, wherever its actors are', () => {
    expect(mapScript(plain(10))).toBe(mapScript(plain(90)));
    expect(JSON.parse(mapScript(plain(10)))).toEqual({type: 'map'});
  });

  it('is its code and its placements’ ids for one with code', () => {
    expect(mapScript(scripted(10))).toBe(mapScript(scripted(90)));
    expect(JSON.parse(mapScript(scripted(10))).actors).toEqual([
      {id: 'A', type: 'actors/coin', blocks: {blocks: {}}},
      {id: 'B'},
    ]);
  });

  it('makes a map one the world imports only when it has code', () => {
    const files = {
      'maps/a.map': plain(10),
      'maps/b.map': scripted(10),
      [FILE_IDS]: JSON.stringify({
        f1: {path: 'maps/a', name: 'A'},
        f2: {path: 'maps/b', name: 'B'},
      }),
    };
    expect(scriptedMaps(files)).toEqual(['f2']);
  });

  it('is what the compiler is given in place of the map', () => {
    const files = {'maps/a.map': plain(10), 'actors/coin.actor': '{}'};
    expect(compiledFiles(files)).toEqual({
      'maps/a.map': mapScript(plain(10)),
      'actors/coin.actor': '{}',
    });
  });
});

describe('what of a map is lent', () => {
  const files = {
    'maps/a.map': scripted(10),
    [FILE_IDS]: JSON.stringify({f1: {path: 'maps/a', name: 'A'}}),
  };

  it('is its placements without their code, by the map’s id', () => {
    const maps = projectMaps(files);
    expect(Object.keys(maps)).toEqual(['f1']);
    expect(maps.f1.actors[0]).toEqual(coin('A', 10));
  });

  it('changes its signature when a placement moves', () => {
    expect(mapsSignature(files)).not.toBe(
      mapsSignature({...files, 'maps/a.map': scripted(20)}),
    );
  });

  it('is what a world names a map by, with its compiled script', () => {
    const script = () => {};
    WorldBuilder.lendMaps(projectMaps(files));
    const builder = new WorldBuilder({id: 'w', name: 'w'}).nameMap(
      'f1',
      'A',
      script,
    );
    WorldBuilder.lendMaps(undefined);
    const world = builder.getWorld();
    expect(world.mapNamed('f1')?.actors).toHaveLength(2);
    expect(world.mapNamed('f1')?.script).toBe(script);
    expect(world.mapKeyFor('a')).toBe('f1');
  });

  it('is an empty map when nothing was lent', () => {
    const world = new WorldBuilder({id: 'w', name: 'w'})
      .nameMap('f2', 'Gone')
      .getWorld();
    expect(world.mapNamed('f2')).toEqual({actors: []});
  });
});

const screen = (x: number, extra: object = {}) =>
  JSON.stringify({
    type: 'map',
    name: 'Pause',
    size: {width: 10, height: 10},
    blocks: {blocks: {}},
    actors: [{...coin('A', x), blocks: {blocks: {}}}, coin('B', x)],
    ...extra,
  });

describe('what of a screen compiles', () => {
  it('is all but its placements, wherever they are', () => {
    expect(screenScript(screen(10))).toBe(screenScript(screen(90)));
    const cut = JSON.parse(screenScript(screen(10)));
    expect(cut.name).toBe('Pause');
    expect(cut.size).toEqual({width: 10, height: 10});
    expect(cut.blocks).toEqual({blocks: {}});
  });

  it('keeps of each placement its id, kind and code', () => {
    expect(JSON.parse(screenScript(screen(10))).actors).toEqual([
      {id: 'A', type: 'actors/coin', blocks: {blocks: {}}},
      {id: 'B', type: 'actors/coin'},
    ]);
  });

  it('is unchanged by what a placement with code is set to', () => {
    const set = (x: number) =>
      JSON.stringify({
        type: 'map',
        actors: [{...coin('A', x), camera: {traits: []}}],
      });
    expect(screenScript(set(10))).toBe(screenScript(set(90)));
  });

  it('is unchanged by the order its keys are written in', () => {
    const {name, ...rest} = JSON.parse(screen(10));
    expect(screenScript(JSON.stringify({...rest, name}))).toBe(
      screenScript(screen(10)),
    );
  });

  it('is what the compiler is given in place of the screen', () => {
    expect(compiledFiles({'screens/pause.screen': screen(10)})).toEqual({
      'screens/pause.screen': screenScript(screen(10)),
    });
  });
});

describe('what of a screen is lent', () => {
  const files = {
    'screens/pause.screen': screen(10),
    [FILE_IDS]: JSON.stringify({s1: {path: 'screens/pause', name: 'Pause'}}),
  };

  it('is its placements without their code, by the screen’s id', () => {
    expect(projectMaps(files).s1).toEqual({
      actors: [coin('A', 10), coin('B', 10)],
    });
  });

  it('changes the signature when a placement moves, not when code does', () => {
    const moved = {...files, 'screens/pause.screen': screen(20)};
    const coded = {
      ...files,
      'screens/pause.screen': screen(10, {blocks: {blocks: {x: 1}}}),
    };
    expect(mapsSignature(moved)).not.toBe(mapsSignature(files));
    expect(mapsSignature(coded)).toBe(mapsSignature(files));
  });

  it('joins what the screen’s module registers, keeping its script', () => {
    const script = () => {};
    const compiled = {...JSON.parse(screenScript(screen(10))), script};
    WorldBuilder.lendMaps(projectMaps(files));
    const builder = new WorldBuilder({id: 'w', name: 'w'}).defineMap(
      's1',
      compiled,
      'Pause',
    );
    WorldBuilder.lendMaps(undefined);
    const held = builder.getWorld().mapNamed('s1')!;
    expect(held.actors).toEqual([coin('A', 10), coin('B', 10)]);
    expect(held.script).toBe(script);
    expect((held as {size?: unknown}).size).toEqual({width: 10, height: 10});
  });
});
