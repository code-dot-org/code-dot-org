// Asking for one of the World's layers to be removed, from the scene editor's
// strip, which does not own the lab's dialogs (specs/WORLD_LAYERS_PLAN.md).
// The file acts' host answers, as it does for an actor's deletion
// (`actors/actorDelete`): it says how many scenes lose something, asks, and
// takes the layer out of the World and out of every scene.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {importSeam} from '../blockly/libraryImport';
import {MAIN_SCREEN_PATH} from '../mainWorld';
import {fileIdAt, filePath, projectFiles} from '../runtime/projectFiles';

import {
  sceneUsesLayer,
  sceneWithoutLayer,
  parseScene,
  removeWorldLayer,
} from './sceneModel';
import {writeScreenWorldLayers} from './screenProperties';
import {projectWorldLayers} from './worldLayers';

const seam = importSeam<[id: string]>();

export const setLayerRemoveHandler = seam.register;
export const requestLayerRemove = seam.request;

/**
 * The project without a layer: gone from the Main Screen's list, and from
 * every scene, whose placements on it fall back to the default; and the ids of
 * the scenes that changed.
 */
export function withoutWorldLayer(
  source: MultiFileSource,
  id: string,
): {source: MultiFileSource; scenes: string[]} {
  const layers = projectWorldLayers(projectFiles(source));
  const files = {...source.files};
  const scenes: string[] = [];
  for (const [fileId, file] of Object.entries(source.files)) {
    if (!(filePath(source, fileId) ?? '').endsWith('.scene') || file.url) {
      continue;
    }
    const scene = parseScene(file.contents ?? '');
    if (sceneUsesLayer(scene, id)) {
      scenes.push(fileId);
      files[fileId] = {
        ...file,
        contents: JSON.stringify(sceneWithoutLayer(scene, id), null, 2),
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
  return {source: {...source, files}, scenes};
}
