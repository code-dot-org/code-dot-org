import {describe, expect, it} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {DEFAULT_PROJECT} from '../../constants';
import {FILE_IDS} from '../fileIds';
import {fileIdAt, projectFiles, refAt} from '../projectFiles';

describe('projectFiles', () => {
  it('flattens the default project to folder-prefixed paths', () => {
    const files = projectFiles(DEFAULT_PROJECT.source);
    expect(Object.keys(files).sort()).toEqual([
      FILE_IDS,
      'actors/ball.actor',
      'actors/coin.actor',
      'actors/crawler.actor',
      'actors/ground.actor',
      'actors/label.actor',
      'actors/player.actor',
      'actors/progressBar.actor',
      'actors/scoreboard.actor',
      'actors/viewport.actor',
      'effects/ripple.effect',
      'rules/arrows.rule',
      'rules/camera.rule',
      'rules/cameraConfined.rule',
      'rules/cameraFollow.rule',
      'rules/collect.rule',
      'rules/collisions.rule',
      'rules/gravity.rule',
      'rules/health.rule',
      'rules/input.rule',
      'rules/isSolid.rule',
      'rules/jump.rule',
      'rules/motion.rule',
      'rules/patrol.rule',
      'rules/score.rule',
      'rules/solid.rule',
      // The images themselves are bytes on a `url`, so they are not here; the
      // `.sheet` saying how to cut one of them up is text, so it is.
      'scenes/main.scene',
      'screens/main.screen',
      'sprites/coinSpin.sheet',
    ]);
    // The Main Screen is a scene document holding the Viewport, and the level
    // it shows is a scene of its own; each names the kind by its file's id.
    const source = DEFAULT_PROJECT.source;
    const viewport = refAt(source, 'actors/viewport');
    const player = refAt(source, 'actors/player');
    expect(source.files[viewport]?.name).toBe('viewport.actor');
    expect(source.files[player]?.name).toBe('player.actor');
    expect(files['screens/main.screen']).toContain(`"${viewport}"`);
    expect(files['scenes/main.scene']).toContain(`"${player}"`);
  });

  it('nests through multiple folder levels', () => {
    const source: MultiFileSource = {
      files: {
        f: {
          id: 'f',
          name: 'deep.js',
          language: 'javascript',
          contents: 'x',
          folderId: 'inner',
        },
      },
      folders: {
        outer: {id: 'outer', name: 'a', parentId: '0'},
        inner: {id: 'inner', name: 'b', parentId: 'outer'},
      },
      openFiles: [],
    };
    expect(projectFiles(source)).toEqual({
      'a/b/deep.js': 'x',
      [FILE_IDS]: JSON.stringify({f: {path: 'a/b/deep.js'}}),
    });
  });

  it('returns an empty scene for undefined source', () => {
    expect(projectFiles(undefined)).toEqual({});
  });
});

describe('fileIdAt', () => {
  it('finds the entry, which is the file that must stay open', () => {
    // What pins the tab when a level hides the file browser (layout/
    // WorldLayout): every other file is reachable from a block that names it,
    // but the Main Screen is the game they are all part of.
    const id = fileIdAt(DEFAULT_PROJECT.source, 'screens/main.screen');
    expect(id).toBeDefined();
    expect(DEFAULT_PROJECT.source.files[id!].name).toBe('main.screen');
  });

  it('is undefined for a path the project does not have', () => {
    // The caller pins nothing rather than pinning the wrong thing — a project
    // whose Main Screen has been renamed is not a project to guess about.
    expect(
      fileIdAt(DEFAULT_PROJECT.source, 'screens/nope.screen'),
    ).toBeUndefined();
    expect(fileIdAt(undefined, 'screens/main.screen')).toBeUndefined();
  });
});
