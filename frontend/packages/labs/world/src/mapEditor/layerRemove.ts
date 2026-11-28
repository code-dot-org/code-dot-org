// Asking for one of the World's layers to be removed, from the map editor's
// strip, which does not own the lab's dialogs (specs/WORLD_LAYERS_PLAN.md).
// The file acts' host answers, as it does for an actor's deletion
// (`actors/actorDelete`): it says how many maps lose something, asks, and
// takes the layer out of the World and out of every map.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {importSeam} from '../blockly/libraryImport';
import {MAIN_SCREEN_PATH} from '../mainWorld';
import {fileIdAt, filePath, projectFiles} from '../runtime/projectFiles';

import {
  mapUsesLayer,
  mapWithoutLayer,
  parseMap,
  removeWorldLayer,
} from './mapModel';
import {writeScreenWorldLayers} from './screenProperties';
import {projectWorldLayers} from './worldLayers';

const seam = importSeam<[id: string]>();

export const setLayerRemoveHandler = seam.register;
export const requestLayerRemove = seam.request;

/**
 * The project without a layer: gone from the Main Screen's list, and from
 * every map, whose placements on it fall back to the default; and the ids of
 * the maps that changed.
 */
export function withoutWorldLayer(
  source: MultiFileSource,
  id: string,
): {source: MultiFileSource; maps: string[]} {
  const layers = projectWorldLayers(projectFiles(source));
  const files = {...source.files};
  const maps: string[] = [];
  for (const [fileId, file] of Object.entries(source.files)) {
    if (!(filePath(source, fileId) ?? '').endsWith('.map') || file.url) {
      continue;
    }
    const map = parseMap(file.contents ?? '');
    if (mapUsesLayer(map, id)) {
      maps.push(fileId);
      files[fileId] = {
        ...file,
        contents: JSON.stringify(mapWithoutLayer(map, id), null, 2),
      };
    }
  }
  const screenId = fileIdAt(source, `${MAIN_SCREEN_PATH}.screen`);
  const screen = screenId ? source.files[screenId] : undefined;
  if (screenId && screen) {
    files[screenId] = {
      ...screen,
      contents: writeScreenWorldLayers(
        screen.contents ?? '',
        removeWorldLayer(layers, id),
      ),
    };
  }
  return {source: {...source, files}, maps};
}
