// Copying a stock scene into the learner's project, with the actors it places.
//
// `importStockActor`'s sibling one level further out: a scene names actor
// kinds, and a kind the project lacks is a placement the world cannot make
// (`World.loadScene` throws on an unregistered type). So the actors come first,
// each walking its own rules and pictures, and the scene is written last — and
// never over an existing one, which is the promise every import makes.
//
// …AND THE GAME'S EVENTS, which is the one place an import writes into a file
// the learner already had. A scene raises the game's events and declares none
// itself, so the Pause Menu's Quit button raises nothing until the Main Screen
// declares `quit`; the import declares it (`declareScreenEvents`), and does
// even for a scene the project already holds, because the reason to run the
// import again is that something is missing (specs/SCENE_EVENTS_PLAN.md).

import {createNewFolder} from '@code-dot-org/codebridge';
import type {MultiFileSource} from '@code-dot-org/core/api';

import {importStockActor} from '../actors/importStockActor';
import {stockActorById} from '../actors/stock';
import {referByIds} from '../files/referByIds';
import {MAIN_SCREEN_PATH} from '../mainWorld';
import {newFileId} from '../runtime/fileIds';
import {fileIdAt} from '../runtime/projectFiles';

import {declareScreenEvents} from './declareEvents';
import type {StockScene} from './stock';

const SCENES_FOLDER = 'scenes';
/** …and a stock SCREEN's, which the game shows (specs/SCREEN_STACK_PLAN.md). */
const SCREENS_FOLDER = 'screens';

export interface ImportedScene {
  source: MultiFileSource;
  /** The id of the scene's file: what `show screen` stores (`fileIds`). */
  ref: string;
}

/** A top-level folder's id, creating the folder if the project lacks one. */
function topFolder(
  source: MultiFileSource,
  name: string,
): {
  source: MultiFileSource;
  folderId: string;
} {
  const existing = Object.values(source.folders).find(
    folder => folder.name === name && folder.parentId === '0',
  );
  if (existing) {
    return {source, folderId: existing.id};
  }
  const next = createNewFolder(source, name);
  const created = Object.values(next.folders).find(
    folder => folder.name === name && folder.parentId === '0',
  );
  return {source: next, folderId: created?.id ?? '0'};
}

const alreadyImported = (
  source: MultiFileSource,
  folderId: string,
  name: string,
): boolean =>
  Object.values(source.files).some(
    file => file.name === name && file.folderId === folderId,
  );

/** The project's Main Screen's file id, if it is in that shape. */
const mainScreenId = (source: MultiFileSource): string | undefined =>
  fileIdAt(source, `${MAIN_SCREEN_PATH}.screen`);

/**
 * The project with the scene's events declared on its Main Screen. A project
 * with none gets its files and no declarations, which the load-time check
 * reports rather than the import guessing.
 */
function withDeclaredEvents(
  source: MultiFileSource,
  scene: StockScene,
): MultiFileSource {
  if (!scene.raises?.length) {
    return source;
  }
  const id = mainScreenId(source);
  const screen = id === undefined ? undefined : source.files[id];
  if (!screen) {
    return source;
  }
  const contents = declareScreenEvents(screen.contents ?? '', scene.raises);
  if (contents === screen.contents) {
    return source;
  }
  return {
    ...source,
    files: {...source.files, [screen.id]: {...screen, contents}},
  };
}

export function importStockScene(
  source: MultiFileSource,
  scene: StockScene,
): ImportedScene {
  let current = source;
  for (const id of scene.actors) {
    const actor = stockActorById(id);
    if (actor) {
      current = importStockActor(current, actor).source;
    }
  }
  current = withDeclaredEvents(current, scene);
  const folder = scene.screen ? SCREENS_FOLDER : SCENES_FOLDER;
  const extension = scene.screen ? 'screen' : 'scene';
  const placed = topFolder(current, folder);
  current = placed.source;
  const path = `${folder}/${scene.id}`;
  if (alreadyImported(current, placed.folderId, `${scene.id}.${extension}`)) {
    return {
      source: current,
      ref: fileIdAt(current, `${path}.${extension}`) ?? path,
    };
  }
  const fileId = newFileId(current);
  return {
    // Its placements name the stock actors by path (`referByIds`).
    source: referByIds({
      ...current,
      files: {
        ...current.files,
        [fileId]: {
          id: fileId,
          name: `${scene.id}.${extension}`,
          language: extension,
          contents: scene.contents,
          folderId: placed.folderId,
        },
      },
    }),
    ref: fileId,
  };
}
