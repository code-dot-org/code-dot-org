// The World's layers, read from a whole project (specs/WORLD_LAYERS_PLAN.md):
// the Main Screen's list, and any layer a scene uses that the list lacks.

import {parseScreenData} from '../blockly/screenData';
import {MAIN_SCREEN_PATH} from '../mainWorld';

import {parseScene, worldLayersOf, type WorldLayerDoc} from './sceneModel';

/** Every scene in the project, by file path. */
export function projectScenes(
  files: Readonly<Record<string, string>>,
): Array<[string, ReturnType<typeof parseScene>]> {
  return Object.entries(files)
    .filter(([path]) => path.endsWith('.scene'))
    .map(([path, contents]) => [path, parseScene(contents)]);
}

/** The World's layers, back to front, from the project's files by path. */
export function projectWorldLayers(
  files: Readonly<Record<string, string>>,
): WorldLayerDoc[] {
  const screen = parseScreenData(files[`${MAIN_SCREEN_PATH}.screen`] ?? '');
  return worldLayersOf(
    Array.isArray(screen?.worldLayers) ? screen.worldLayers : undefined,
    projectScenes(files).map(([, scene]) => scene),
  );
}
