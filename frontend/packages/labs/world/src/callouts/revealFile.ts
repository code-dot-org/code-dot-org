// Which file a `file` reveal means (`places`, `layout/WorldLayout`).
//
// A lesson names things the way a learner does — "the Hero", "the level" —
// and this answers with the file that declares one. Pure, and here rather
// than in the layout that acts on it, so what can be tested is
// (specs/SHOW_ME_PLAN.md; the layout itself is React, redux and codebridge,
// and mounting it to ask this would be testing those).

import type {MultiFileSource} from '@code-dot-org/core/api';

import {fileIdForModule} from '../blockly/openModule';
import {projectActorOptions} from '../blockly/projectModules';
import {parseScreenData} from '../blockly/screenData';
import {MAIN_SCREEN_PATH} from '../mainWorld';
import {pathFor} from '../runtime/fileIds';
import {fileIdAt, projectFiles} from '../runtime/projectFiles';

/**
 * The id of the file a reveal asks for, or nothing when the project holds no
 * such thing — an actor by the NAME its file declares, whatever its file is
 * called; the level, which is the scene the World starts on, `main.scene`, or the
 * Main Screen where that is the level; or the Main Screen.
 */
export function fileToReveal(
  source: MultiFileSource,
  {actor, level, screen}: {actor?: string; level?: boolean; screen?: boolean},
): string | undefined {
  const files = projectFiles(source);
  const wanted = actor?.toLowerCase();
  // By PATH: the game's files are where the lab keeps them, and a screen and
  // a level are not modules anything is asked to import.
  const first = (...paths: string[]) =>
    paths.map(path => fileIdAt(source, path)).find(Boolean);
  if (screen) {
    return first(`${MAIN_SCREEN_PATH}.screen`);
  }
  if (level) {
    // The scene the World starts on, which the Main Screen names, first.
    const worldScene = parseScreenData(
      files[`${MAIN_SCREEN_PATH}.screen`] ?? '',
    )?.worldScene;
    return first(
      ...(worldScene ? [`${pathFor(files, worldScene)}.scene`] : []),
      'scenes/main.scene',
      `${MAIN_SCREEN_PATH}.screen`,
    );
  }
  const modulePath = wanted
    ? projectActorOptions(files).find(
        ([name]) => name.toLowerCase() === wanted,
      )?.[1]
    : undefined;
  return modulePath ? fileIdForModule(source, modulePath) : undefined;
}
