// A file is named by its Codebridge id wherever something refers to it, so a
// rename moves one file and nothing that names it (specs/KIND_IDS_PLAN.md).
//
// Everything that reads a project reads the path-keyed map `projectFiles`
// makes, and an id is not a path. So the map carries the project's ids under
// one more key, `FILE_IDS`, and this is how a reader turns an id into the file
// it names and back. A map with no such entry, which is one a test wrote by
// hand, names each file by its module path, as the lab did before ids.

import type {MultiFileSource} from '@code-dot-org/core/api';

/** The key the id table is kept under; no project file can have it. */
export const FILE_IDS = '.ids';

/** `actors/player.actor` → `actors/player`. */
export const modulePathOf = (path: string): string =>
  path.replace(/\.[^./]+$/, '');

interface IdTable {
  /** Module path by id. */
  pathOf: Map<string, string>;
  /** Id by module path. */
  idOf: Map<string, string>;
}

const EMPTY: IdTable = {pathOf: new Map(), idOf: new Map()};

// One parse per table: a project's readers ask many times between edits.
let lastText: string | undefined;
let lastTable: IdTable = EMPTY;

function tableOf(files: Readonly<Record<string, string>>): IdTable {
  const text = files[FILE_IDS];
  if (text === undefined) {
    return EMPTY;
  }
  if (text === lastText) {
    return lastTable;
  }
  const table: IdTable = {pathOf: new Map(), idOf: new Map()};
  try {
    const ids = JSON.parse(text) as Record<string, string>;
    for (const [id, path] of Object.entries(ids)) {
      const modulePath = modulePathOf(path);
      table.pathOf.set(id, modulePath);
      table.idOf.set(modulePath, id);
    }
  } catch {
    // Written by `projectFiles` alone, so never malformed; an empty table.
  }
  lastText = text;
  lastTable = table;
  return table;
}

/** The id table's text for a project: each file's folder-prefixed path by id. */
export function fileIdsText(
  paths: ReadonlyArray<readonly [id: string, path: string]>,
): string {
  // Sorted, so the same project gives the same text in any file order.
  return JSON.stringify(
    Object.fromEntries([...paths].sort(([a], [b]) => (a < b ? -1 : 1))),
  );
}

/**
 * What a reference to the file at `modulePath` holds: its id, or the path
 * itself in a map that carries no ids.
 */
export function refFor(
  files: Readonly<Record<string, string>>,
  modulePath: string,
): string {
  return tableOf(files).idOf.get(modulePath) ?? modulePath;
}

/**
 * The module path a reference names: the file an id belongs to, or the
 * reference itself when it is no id the project has.
 */
export function pathFor(
  files: Readonly<Record<string, string>>,
  ref: string,
): string {
  return tableOf(files).pathOf.get(ref) ?? ref;
}

/** Whether `ref` is an id of a file the project has. */
export function isFileId(
  files: Readonly<Record<string, string>>,
  ref: string,
): boolean {
  return tableOf(files).pathOf.has(ref);
}

/**
 * A new file's id: a letter and hex, never handed out before.
 *
 * Not `getNextFileId`, which is the highest integer id plus one and so gives
 * a deleted file's id to the next one made, and every reference left to the
 * deleted file to the new one. That helper skips ids that are not integers,
 * so the two never collide.
 */
export function newFileId(source: MultiFileSource): string {
  for (;;) {
    const id = `f${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    if (!source.files[id]) {
      return id;
    }
  }
}

// The project the editor and the generator are working on, installed with the
// dropdowns (`blockly/projectDropdowns`), for code that is handed a path or a
// reference and no files.
let installed: Readonly<Record<string, string>> = {};

/** Install the id table of the project being edited and compiled. */
export function setProjectFileIds(
  files: Readonly<Record<string, string>>,
): void {
  installed =
    files[FILE_IDS] === undefined ? {} : {[FILE_IDS]: files[FILE_IDS]};
}

/** {@link refFor}, in the installed project. */
export const projectRef = (modulePath: string): string =>
  refFor(installed, modulePath);

/** {@link pathFor}, in the installed project. */
export const projectPath = (ref: string): string => pathFor(installed, ref);
