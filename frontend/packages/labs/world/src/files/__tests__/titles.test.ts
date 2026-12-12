// Each file's name kept beside its id, and found by name from the table.

import {describe, expect, it} from 'vitest';

import type {MultiFileSource, ProjectFile} from '@code-dot-org/core/api';

import {DEFAULT_PROJECT} from '../../constants';
import {idsNamed, nameFor} from '../../runtime/fileIds';
import {projectFiles, refAt} from '../../runtime/projectFiles';
import {titled} from '../titles';

const scene = (id: string, name: string, declares?: string): ProjectFile => ({
  id,
  name,
  language: 'scene',
  folderId: 'm',
  contents: JSON.stringify({
    type: 'scene',
    actors: [],
    ...(declares
      ? {
          blocks: {
            blocks: {
              blocks: [{type: 'world_scene', fields: {NAME: declares}}],
            },
          },
        }
      : {}),
  }),
});

const project = (...files: ProjectFile[]): MultiFileSource => ({
  folders: {m: {id: 'm', name: 'scenes', parentId: '0'}},
  files: Object.fromEntries(files.map(file => [file.id, file])),
});

describe('titled', () => {
  it('writes the name each file declares beside it', () => {
    const next = titled(project(scene('a', 'levelTwo.scene', 'Level Two')));
    expect(next.files.a.title).toBe('Level Two');
  });

  it('follows a change to what the file declares', () => {
    const once = titled(project(scene('a', 'levelTwo.scene', 'Level Two')));
    const renamed = titled({
      ...once,
      files: {a: {...scene('a', 'cave.scene', 'The Cave'), title: 'Level Two'}},
    });
    expect(renamed.files.a.title).toBe('The Cave');
  });

  it('gives back the same project when every name is already right', () => {
    const once = titled(project(scene('a', 'levelTwo.scene', 'Level Two')));
    expect(titled(once)).toBe(once);
  });

  it('keeps no name for a file that declares none', () => {
    const next = titled(project(scene('a', 'level.scene')));
    expect('title' in next.files.a).toBe(false);
  });

  it('names the starter project’s files as it builds them', () => {
    const files = projectFiles(DEFAULT_PROJECT.source);
    const player = refAt(DEFAULT_PROJECT.source, 'actors/player');
    expect(nameFor(files, player)).toBe('Player');
  });
});

describe('idsNamed', () => {
  const files = projectFiles(
    titled(
      project(
        scene('a', 'levelTwo.scene', 'Level Two'),
        scene('b', 'cave.scene', 'The Cave'),
      ),
    ),
  );

  it('finds a scene by its name, ignoring case and spaces', () => {
    expect(idsNamed(files, 'scenes/', 'level two')).toEqual(['a']);
    expect(idsNamed(files, 'scenes/', 'TheCave')).toEqual(['b']);
  });

  it('finds one by its file name too', () => {
    expect(idsNamed(files, 'scenes/', 'cave')).toEqual(['b']);
  });

  it('finds nothing for a name no scene has', () => {
    expect(idsNamed(files, 'scenes/', 'Level Three')).toEqual([]);
  });
});
