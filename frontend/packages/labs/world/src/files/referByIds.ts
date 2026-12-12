// A project written by path, made to name its actors, scenes and screens by id.
//
// A starter project, a fixture and a stock actor are written by people, who
// name an actor `actors/player`; a project names it by its file's id
// (specs/KIND_IDS_PLAN.md). This is where the one becomes the other: when
// `buildProject` numbers a starter's files, and when an import writes a file
// that something in the project already names by the path it lands at.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {modulePathOf} from '../runtime/fileIds';
import {filePath} from '../runtime/projectFiles';

import {renameReferences} from './renameThing';

/** What is named by id: an actor, a scene, a screen. */
const BY_ID = /^(actors\/.*\.actor|scenes\/.*\.scene|screens\/.*\.screen)$/;

/**
 * Each actor's, scene's and screen's references by module path rewritten to
 * its file's id. A screen's own block types stay minted from its path.
 */
export function referByIds(source: MultiFileSource): MultiFileSource {
  let next = source;
  for (const file of Object.values(source.files)) {
    const path = filePath(source, file.id);
    if (!path || !BY_ID.test(path)) {
      continue;
    }
    next = renameReferences(
      next,
      {from: modulePathOf(path), to: file.id},
      {types: path.startsWith('actors/')},
    );
  }
  return next;
}
