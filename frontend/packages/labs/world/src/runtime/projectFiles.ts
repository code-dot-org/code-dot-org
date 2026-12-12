// Flattens the Codebridge project (a `MultiFileSource` of files + nested
// folders) into the path-keyed `{path: contents}` map the compiler bundles.
// Adapted from web-lab's projectFiles.ts folder-path walking; World needs only
// the text scene (the compiler resolves imports against it), not mime types.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {titleOf} from '../files/titles';
import {isPicture, PICTURE_EXTENSION} from '../pictures/pictureFiles';
import {resolveRuleContents} from '../rules/ruleReference';
import {isSoundFile} from '../sound/soundFiles';

import {FILE_IDS, fileIdsText} from './fileIds';

/** The `folder/sub/` prefix a file sits under; '' at the project root. */
function folderPath(source: MultiFileSource, folderId: string): string {
  const segments: string[] = [];
  let current = source.folders[folderId];
  const seen = new Set<string>();
  // Guard against a malformed cycle rather than hanging.
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    segments.unshift(current.name);
    current = source.folders[current.parentId];
  }
  return segments.length ? `${segments.join('/')}/` : '';
}

/** Project as `path -> source text`, e.g. `screens/main.screen` -> "…". */
/**
 * One file's folder-prefixed path (`rules/gravity.rule`), or undefined if the
 * id is unknown. The same path {@link projectFiles} keys by, for a caller that
 * has an id rather than the whole scene — the Blockly editor asking "which file
 * am I editing?".
 */
export function filePath(
  source: MultiFileSource,
  fileId: string,
): string | undefined {
  const file = source.files[fileId];
  return file && `${folderPath(source, file.folderId)}${file.name}`;
}

/**
 * The id of the file at a folder-prefixed path, if the project has one.
 *
 * The inverse of {@link filePath}, for a caller that knows the path a project
 * always has — the entry world — and needs the id everything else is keyed by.
 */
export function fileIdAt(
  source: MultiFileSource | undefined,
  path: string,
): string | undefined {
  if (!source) {
    return undefined;
  }
  return Object.keys(source.files).find(id => filePath(source, id) === path);
}

/**
 * The paths a project's files are at, with no file read: for a question about
 * which files there are, of a project that may reference stock rules not yet
 * loaded (`rules/stock/contents`), as one about to be written may.
 */
export function projectPaths(source: MultiFileSource | undefined): string[] {
  return Object.values(source?.files ?? {}).map(
    file => `${folderPath(source!, file.folderId)}${file.name}`,
  );
}

export function projectFiles(
  source: MultiFileSource | undefined,
): Record<string, string> {
  if (!source) {
    return {};
  }
  const files: Record<string, string> = {};
  for (const file of Object.values(source.files)) {
    // An image is bytes on a `url`, not text: its `contents` are empty, and an
    // empty module in the bundle is a module the compiler could be asked to
    // resolve. The driver gets those separately (projectAssets).
    if (file.url) {
      continue;
    }
    // A place's picture is for the switcher, not the program: left out, so
    // drawing one does not recompile the game (sceneEditor/placePicture).
    if (file.name.endsWith(`.${PICTURE_EXTENSION}`)) {
      continue;
    }
    // A rule nobody has edited is a REFERENCE — the library's rule, named
    // rather than copied (rules/ruleReference). Resolved here and nowhere
    // else: everything that reads a project reads this scene, so the palette,
    // the dropdowns, the generator, the compiler and the tutor all see the
    // rule itself and none of them has to know a second shape for one.
    //
    // Identity for every other file, at the cost of a `startsWith`.
    files[`${folderPath(source, file.folderId)}${file.name}`] =
      resolveRuleContents(file.contents);
  }
  // Every file's id, for a reference to be read back (`fileIds`).
  // Not a place's picture, which is left out above for the same reason.
  files[FILE_IDS] = fileIdsText(
    Object.values(source.files)
      .filter(file => !file.name.endsWith(`.${PICTURE_EXTENSION}`))
      .map(
        file =>
          [
            file.id,
            `${folderPath(source, file.folderId)}${file.name}`,
            // A file not written since it arrived has no `title` yet; read
            // its contents for the same name, so titling it changes nothing.
            file.title ?? titleOf(file),
          ] as const,
      ),
  );
  return files;
}

/**
 * The names of the images the project holds.
 *
 * An image is bytes on a `url`, not text, so it never appears in `projectFiles`
 * — but it is exactly what a `set sprite` block names and what the driver keys a
 * texture by, so the editor's registries need it alongside them.
 */
export function projectImageNames(
  source: MultiFileSource | undefined,
): string[] {
  if (!source) {
    return [];
  }
  return Object.values(source.files)
    .filter(file => file.url && !isPicture(file))
    .map(file => file.name);
}

/**
 * The same images, folder and all (`backgrounds/cave.png`).
 *
 * A name is what a block stores and what the driver keys a texture by, so
 * {@link projectImageNames} is what most of the lab wants. The editor's
 * dropdowns want more than that: which pool an image belongs to is its folder
 * and nothing else (`backgrounds/` versus `sprites/`, BACKGROUNDS.md §5), and a
 * bare name cannot answer that question.
 */
/** What counts as an image here, matching `projectModules`' own test. */
const IMAGE_FILE = /\.(png|jpg|jpeg|gif|webp)$/i;

export function projectImagePaths(
  source: MultiFileSource | undefined,
): string[] {
  return binaryPaths(source).filter(path => IMAGE_FILE.test(path));
}

/**
 * The project's SOUNDS, folder and all (`sounds/coin.mp3`).
 *
 * A sound is a file with bytes on a `url`, exactly as an image is
 * (specs/SOUND.md), so the only thing telling the two pools apart is the
 * extension — which is why the function above grew a filter the day this one
 * was written. Without it a sound turned up in the `set sprite` dropdown, being
 * a url-bearing file in no `backgrounds/` folder.
 */
export function projectSoundPaths(
  source: MultiFileSource | undefined,
): string[] {
  return binaryPaths(source).filter(path => isSoundFile(path));
}

/** What the two above share: every file that carries bytes rather than text. */
function binaryPaths(source: MultiFileSource | undefined): string[] {
  if (!source) {
    return [];
  }
  return Object.values(source.files)
    .filter(file => file.url && !isPicture(file))
    .map(file => `${folderPath(source, file.folderId)}${file.name}`);
}

/**
 * What a reference to the file at `modulePath` (`actors/player`) holds: its
 * id, or the path itself when the project has no such file (`fileIds`).
 */
export function refAt(
  source: MultiFileSource | undefined,
  modulePath: string,
): string {
  if (!source) {
    return modulePath;
  }
  return (
    Object.keys(source.files).find(
      id => filePath(source, id)?.replace(/\.[^./]+$/, '') === modulePath,
    ) ?? modulePath
  );
}

/** The module path a reference names: its file's, or the reference itself. */
export function pathAt(
  source: MultiFileSource | undefined,
  ref: string,
): string {
  const path = source && filePath(source, ref);
  return path ? path.replace(/\.[^./]+$/, '') : ref;
}
