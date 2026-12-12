// A scene's or a screen's code compiled, its placements lent
// (specs/LAZY_SCENES_PLAN.md).

import {describe, expect, it} from 'vitest';

import {WorldBuilder} from '../../engine';
import {FILE_IDS} from '../fileIds';
import {
  compiledFiles,
  sceneScript,
  scenesSignature,
  projectScenes,
  screenScript,
  scriptedScenes,
} from '../projectScenes';

const coin = (id: string, x: number) => ({
  type: 'actors/coin',
  id,
  properties: {positional: {position: {x, y: 0}}},
});

const plain = (x: number) =>
  JSON.stringify({type: 'scene', actors: [coin('A', x), coin('B', 0)]});

const scripted = (x: number) =>
  JSON.stringify({
    type: 'scene',
    actors: [{...coin('A', x), blocks: {blocks: {}}}, coin('B', 0)],
  });

describe('what of a scene compiles', () => {
  it('is nothing for a scene with no code, wherever its actors are', () => {
    expect(sceneScript(plain(10))).toBe(sceneScript(plain(90)));
    expect(JSON.parse(sceneScript(plain(10)))).toEqual({type: 'scene'});
  });

  it('is its code and its placements’ ids for one with code', () => {
    expect(sceneScript(scripted(10))).toBe(sceneScript(scripted(90)));
    expect(JSON.parse(sceneScript(scripted(10))).actors).toEqual([
      {id: 'A', type: 'actors/coin', blocks: {blocks: {}}},
      {id: 'B'},
    ]);
  });

  it('makes a scene one the world imports only when it has code', () => {
    const files = {
      'scenes/a.scene': plain(10),
      'scenes/b.scene': scripted(10),
      [FILE_IDS]: JSON.stringify({
        f1: {path: 'scenes/a', name: 'A'},
        f2: {path: 'scenes/b', name: 'B'},
      }),
    };
    expect(scriptedScenes(files)).toEqual(['f2']);
  });

  it('is what the compiler is given in place of the scene', () => {
    const files = {'scenes/a.scene': plain(10), 'actors/coin.actor': '{}'};
    expect(compiledFiles(files)).toEqual({
      'scenes/a.scene': sceneScript(plain(10)),
      'actors/coin.actor': '{}',
    });
  });
});

describe('what of a scene is lent', () => {
  const files = {
    'scenes/a.scene': scripted(10),
    [FILE_IDS]: JSON.stringify({f1: {path: 'scenes/a', name: 'A'}}),
  };

  it('is its placements without their code, by the scene’s id', () => {
    const scenes = projectScenes(files);
    expect(Object.keys(scenes)).toEqual(['f1']);
    expect(scenes.f1.actors[0]).toEqual(coin('A', 10));
  });

  it('changes its signature when a placement moves', () => {
    expect(scenesSignature(files)).not.toBe(
      scenesSignature({...files, 'scenes/a.scene': scripted(20)}),
    );
  });

  it('is what a world names a scene by, with its compiled script', () => {
    const script = () => {};
    WorldBuilder.lendScenes(projectScenes(files));
    const builder = new WorldBuilder({id: 'w', name: 'w'}).nameScene(
      'f1',
      'A',
      script,
    );
    WorldBuilder.lendScenes(undefined);
    const world = builder.getWorld();
    expect(world.sceneNamed('f1')?.actors).toHaveLength(2);
    expect(world.sceneNamed('f1')?.script).toBe(script);
    expect(world.sceneKeyFor('a')).toBe('f1');
  });

  it('is an empty scene when nothing was lent', () => {
    const world = new WorldBuilder({id: 'w', name: 'w'})
      .nameScene('f2', 'Gone')
      .getWorld();
    expect(world.sceneNamed('f2')).toEqual({actors: []});
  });
});

const screen = (x: number, extra: object = {}) =>
  JSON.stringify({
    type: 'scene',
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
        type: 'scene',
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
    expect(projectScenes(files).s1).toEqual({
      actors: [coin('A', 10), coin('B', 10)],
    });
  });

  it('changes the signature when a placement moves, not when code does', () => {
    const moved = {...files, 'screens/pause.screen': screen(20)};
    const coded = {
      ...files,
      'screens/pause.screen': screen(10, {blocks: {blocks: {x: 1}}}),
    };
    expect(scenesSignature(moved)).not.toBe(scenesSignature(files));
    expect(scenesSignature(coded)).toBe(scenesSignature(files));
  });

  it('joins what the screen’s module registers, keeping its script', () => {
    const script = () => {};
    const compiled = {...JSON.parse(screenScript(screen(10))), script};
    WorldBuilder.lendScenes(projectScenes(files));
    const builder = new WorldBuilder({id: 'w', name: 'w'}).defineScene(
      's1',
      compiled,
      'Pause',
    );
    WorldBuilder.lendScenes(undefined);
    const held = builder.getWorld().sceneNamed('s1')!;
    expect(held.actors).toEqual([coin('A', 10), coin('B', 10)]);
    expect(held.script).toBe(script);
    expect((held as {size?: unknown}).size).toEqual({width: 10, height: 10});
  });
});
