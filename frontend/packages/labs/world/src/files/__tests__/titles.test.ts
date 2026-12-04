// Each file's name kept beside its id, and found by name from the table.

import {describe, expect, it} from 'vitest';

import type {MultiFileSource, ProjectFile} from '@code-dot-org/core/api';

import {DEFAULT_PROJECT} from '../../constants';
import {idsNamed, nameFor} from '../../runtime/fileIds';
import {projectFiles, refAt} from '../../runtime/projectFiles';
import {titled} from '../titles';

const map = (id: string, name: string, declares?: string): ProjectFile => ({
  id,
  name,
  language: 'map',
  folderId: 'm',
  contents: JSON.stringify({
    type: 'map',
    actors: [],
    ...(declares
      ? {
          blocks: {
            blocks: {
              blocks: [{type: 'world_map', fields: {NAME: declares}}],
            },
          },
        }
      : {}),
  }),
});

const project = (...files: ProjectFile[]): MultiFileSource => ({
  folders: {m: {id: 'm', name: 'maps', parentId: '0'}},
  files: Object.fromEntries(files.map(file => [file.id, file])),
});

describe('titled', () => {
  it('writes the name each file declares beside it', () => {
    const next = titled(project(map('a', 'levelTwo.map', 'Level Two')));
    expect(next.files.a.title).toBe('Level Two');
  });

  it('follows a change to what the file declares', () => {
    const once = titled(project(map('a', 'levelTwo.map', 'Level Two')));
    const renamed = titled({
      ...once,
      files: {a: {...map('a', 'cave.map', 'The Cave'), title: 'Level Two'}},
    });
    expect(renamed.files.a.title).toBe('The Cave');
  });

  it('gives back the same project when every name is already right', () => {
    const once = titled(project(map('a', 'levelTwo.map', 'Level Two')));
    expect(titled(once)).toBe(once);
  });

  it('keeps no name for a file that declares none', () => {
    const next = titled(project(map('a', 'level.map')));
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
        map('a', 'levelTwo.map', 'Level Two'),
        map('b', 'cave.map', 'The Cave'),
      ),
    ),
  );

  it('finds a map by its name, ignoring case and spaces', () => {
    expect(idsNamed(files, 'maps/', 'level two')).toEqual(['a']);
    expect(idsNamed(files, 'maps/', 'TheCave')).toEqual(['b']);
  });

  it('finds one by its file name too', () => {
    expect(idsNamed(files, 'maps/', 'cave')).toEqual(['b']);
  });

  it('finds nothing for a name no map has', () => {
    expect(idsNamed(files, 'maps/', 'Level Three')).toEqual([]);
  });
});
