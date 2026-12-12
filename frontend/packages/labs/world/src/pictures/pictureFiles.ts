// What an actor, a scene or a screen looks like, kept in the project
// (specs/THUMBNAIL_CACHE_PLAN.md).
//
// A picture is a hidden file beside its owner, `player.picture` next to
// `player.actor`: an uploaded PNG like any image a learner adds, whose `url`
// is the project's asset store, and whose `contents` are the fingerprint of
// what it was drawn from. The asset is named by the owner's file id,
// `picture-<id>.png`, so the address is known from the id alone. The compiler
// never sees one (`runtime/projectFiles`), so keeping one does not restart
// the game; it follows its owner through a rename or a delete as a `.sheet`
// follows its image (`files/companions`).

import type {MultiFileSource, ProjectFile} from '@code-dot-org/core/api';

import {companionOf, followOwners, type Companion} from '../files/companions';
import {newFileId} from '../runtime/fileIds';

/** The extension of a picture, which hides it from every list. */
export const PICTURE_EXTENSION = 'picture';

/** Whether a file is a kept picture, which no list of images offers. */
export const isPicture = (file: Pick<ProjectFile, 'name'>): boolean =>
  file.name.endsWith(`.${PICTURE_EXTENSION}`);

/** The kinds of file that have a picture. */
const OWNER = /\.(actor|scene|screen|world)$/;

/** `main.scene` → `main.picture`. */
export const pictureFileName = (ownerName: string): string =>
  `${ownerName.replace(/\.[^.]+$/, '')}.${PICTURE_EXTENSION}`;

/** The name the picture of the file with this id is stored under. */
export const pictureAssetName = (fileId: string): string =>
  `picture-${fileId}.png`;

const PICTURES: Companion = {
  owns: file => OWNER.test(file.name),
  nameFor: pictureFileName,
};

/** A kept picture: where it is, and what it was drawn from. */
export interface KeptPicture {
  url: string;
  fingerprint: string;
}

/** The picture kept for the file `fileId`, if it has one. */
export function keptPicture(
  source: MultiFileSource,
  fileId: string,
): KeptPicture | undefined {
  const owner = source.files[fileId];
  if (!owner || !OWNER.test(owner.name)) {
    return undefined;
  }
  const record = companionOf(source, PICTURES, owner);
  return record?.url
    ? {url: record.url, fingerprint: record.contents ?? ''}
    : undefined;
}

/** The project with the file `fileId` pictured as `picture`. */
export function withPicture(
  source: MultiFileSource,
  fileId: string,
  picture: KeptPicture,
): MultiFileSource {
  const owner = source.files[fileId];
  if (!owner || !OWNER.test(owner.name)) {
    return source;
  }
  const existing = companionOf(source, PICTURES, owner);
  if (
    existing?.url === picture.url &&
    existing.contents === picture.fingerprint
  ) {
    return source;
  }
  const id = existing?.id ?? newFileId(source);
  const record: ProjectFile = {
    id,
    name: pictureFileName(owner.name),
    language: 'png',
    contents: picture.fingerprint,
    folderId: owner.folderId,
    url: picture.url,
    mimeType: 'image/png',
  };
  return {...source, files: {...source.files, [id]: record}};
}

/** Every kept picture's address, by its owner's file id. */
export function keptPictureUrls(
  source: MultiFileSource,
): Record<string, string> {
  const urls: Record<string, string> = {};
  for (const file of Object.values(source.files)) {
    const kept = keptPicture(source, file.id);
    if (kept) {
      urls[file.id] = kept.url;
    }
  }
  return urls;
}

/** The project after a file operation, each picture beside its owner. */
export const followPictures = (
  next: MultiFileSource,
  previous: MultiFileSource,
): MultiFileSource => followOwners(next, previous, PICTURES);

/** The owners whose kept pictures went with them in this file operation. */
export const droppedPictures = (
  next: MultiFileSource,
  previous: MultiFileSource,
): string[] =>
  Object.keys(previous.files).filter(
    id => !next.files[id] && keptPicture(previous, id),
  );
