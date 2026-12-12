// A project's actors named by path again, for a test written by path.
//
// The inverse of `files/referByIds`: a test edits a starter the way its
// author reads it, `actors/hero`, and hands the result back through
// `referByIds` before anything compiles or checks it.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {renameReferences} from '../../files/renameThing';
import {modulePathOf} from '../../runtime/fileIds';
import {filePath} from '../../runtime/projectFiles';

export function byPaths(source: MultiFileSource): MultiFileSource {
  let next = source;
  for (const file of Object.values(source.files)) {
    const path = filePath(source, file.id);
    if (
      !path ||
      !/^(actors\/.*\.actor|scenes\/.*\.scene|screens\/.*\.screen)$/.test(path)
    ) {
      continue;
    }
    next = renameReferences(
      next,
      {from: file.id, to: modulePathOf(path)},
      {types: path.startsWith('actors/')},
    );
  }
  return next;
}
