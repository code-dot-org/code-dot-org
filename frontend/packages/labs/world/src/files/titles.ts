// What each file's thing calls itself, kept beside its id in the manifest.
//
// A scene is listed by name, and `start scene "Level Two"` finds one by name, so
// the names have to be known before any file is read; the lab means to read
// a scene only when the game loads it (specs/KIND_IDS_PLAN.md). So each file's
// record carries a `title`, the name its contents declare, rewritten whenever
// the contents change.

import type {MultiFileSource, ProjectFile} from '@code-dot-org/core/api';

import {authoredName} from '../blockly/projectModules';
import {referencedRuleName} from '../rules/ruleReference';

/** The kinds of file that declare a name. */
const NAMED = /\.(actor|scene|screen|rule|effect|style)$/;

// By record: an edit makes a new one, so each is read once.
const known = new WeakMap<ProjectFile, string | undefined>();

/** The name a file's contents declare, or nothing. */
export function titleOf(file: ProjectFile): string | undefined {
  if (known.has(file)) {
    return known.get(file);
  }
  // A stock rule's name is the listing's, with no need of its contents.
  const title = NAMED.test(file.name)
    ? (
        referencedRuleName(file.contents ?? '') ??
        authoredName(file.contents ?? '')
      )?.trim() || undefined
    : undefined;
  known.set(file, title);
  return title;
}

/** The project with every file's `title` what its contents declare. */
export function titled(source: MultiFileSource): MultiFileSource {
  let files: MultiFileSource['files'] | undefined;
  for (const [id, file] of Object.entries(source.files ?? {})) {
    const title = titleOf(file);
    if (title === file.title) {
      continue;
    }
    files ??= {...source.files};
    const next: ProjectFile = {...file};
    if (title === undefined) {
      delete next.title;
    } else {
      next.title = title;
    }
    known.set(next, title);
    files[id] = next;
  }
  return files ? {...source, files} : source;
}
