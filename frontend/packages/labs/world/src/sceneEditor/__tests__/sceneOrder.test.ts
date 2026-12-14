import {describe, expect, it} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {
  setProjectSceneOrder,
  setProjectScenes,
  projectScenePaths,
} from '../../blockly/moduleOptions';
import {projectSceneOrder} from '../../blockly/projectModules';
import {
  byOrder,
  movedTo,
  sceneOrderOf,
  withSceneLast,
  withSceneOrder,
} from '../sceneOrder';

const scene = (id: string, name: string, order?: number) => ({
  id,
  name: `${name}.scene`,
  language: 'scene',
  folderId: 'f',
  contents: JSON.stringify({
    type: 'scene',
    actors: [],
    ...(order === undefined ? {} : {order}),
  }),
});

const project = (...files: Array<ReturnType<typeof scene>>): MultiFileSource =>
  ({
    folders: {f: {id: 'f', name: 'scenes', parentId: '0'}},
    files: Object.fromEntries(files.map(file => [file.id, file])),
  }) as unknown as MultiFileSource;

const order = (source: MultiFileSource) =>
  Object.values(source.files)
    .map(file => ({
      id: file.id,
      name: file.name,
      order: sceneOrderOf(file.contents),
    }))
    .sort(byOrder)
    .map(file => file.id);

describe('the order of a project’s scenes', () => {
  it('is by name, numbers read as numbers, where none has a place', () => {
    const source = project(
      scene('a', 'level10'),
      scene('b', 'level2'),
      scene('c', 'level3'),
    );
    expect(order(source)).toEqual(['b', 'c', 'a']);
  });

  it('puts a new scene after every other', () => {
    const source = withSceneLast(
      project(scene('m', 'main'), scene('z', 'zebra'), scene('a', 'apple')),
      'a',
    );
    expect(order(source)).toEqual(['m', 'z', 'a']);
    // …and the next one after that.
    const next = withSceneLast(
      {
        ...source,
        files: {...source.files, b: scene('b', 'bee')},
      } as MultiFileSource,
      'b',
    );
    expect(order(next)).toEqual(['m', 'z', 'a', 'b']);
  });

  it('moves one to a place, and keeps what else a scene file holds', () => {
    const source = project(scene('a', 'a'), scene('b', 'b'), scene('c', 'c'));
    const ids = movedTo(order(source), 'c', 0);
    expect(ids).toEqual(['c', 'a', 'b']);
    const moved = withSceneOrder(source, ids);
    expect(order(moved)).toEqual(['c', 'a', 'b']);
    expect(JSON.parse(moved.files.c.contents ?? '')).toMatchObject({
      type: 'scene',
      actors: [],
      order: 0,
    });
  });

  it('leaves a file alone that is already at its place', () => {
    const source = project(scene('a', 'a', 0), scene('b', 'b', 1));
    const same = withSceneOrder(source, ['a', 'b']);
    expect(same.files.a).toBe(source.files.a);
  });

  it('is the order the game registers its scenes in', () => {
    const files = {
      'scenes/main.scene': JSON.stringify({type: 'scene', order: 2}),
      'scenes/cave.scene': JSON.stringify({type: 'scene', order: 0}),
      'scenes/boss.scene': JSON.stringify({type: 'scene', order: 1}),
    };
    setProjectScenes({
      'scenes/main': [],
      'scenes/cave': [],
      'scenes/boss': [],
    });
    setProjectSceneOrder(projectSceneOrder(files));
    expect(projectScenePaths()).toEqual([
      'scenes/cave',
      'scenes/boss',
      'scenes/main',
    ]);
    setProjectScenes({});
    setProjectSceneOrder([]);
  });
});
