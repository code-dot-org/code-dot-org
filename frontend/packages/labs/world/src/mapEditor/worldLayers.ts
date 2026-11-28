// The World's layers, read from a whole project (specs/WORLD_LAYERS_PLAN.md):
// the Main Screen's list, and any layer a map uses that the list lacks.

import {parseScreenData} from '../blockly/screenData';
import {MAIN_SCREEN_PATH} from '../mainWorld';

import {parseMap, worldLayersOf, type WorldLayerDoc} from './mapModel';

/** Every map in the project, by file path. */
export function projectMaps(
  files: Readonly<Record<string, string>>,
): Array<[string, ReturnType<typeof parseMap>]> {
  return Object.entries(files)
    .filter(([path]) => path.endsWith('.map'))
    .map(([path, contents]) => [path, parseMap(contents)]);
}

/** The World's layers, back to front, from the project's files by path. */
export function projectWorldLayers(
  files: Readonly<Record<string, string>>,
): WorldLayerDoc[] {
  const screen = parseScreenData(files[`${MAIN_SCREEN_PATH}.screen`] ?? '');
  return worldLayersOf(
    Array.isArray(screen?.worldLayers) ? screen.worldLayers : undefined,
    projectMaps(files).map(([, map]) => map),
  );
}
