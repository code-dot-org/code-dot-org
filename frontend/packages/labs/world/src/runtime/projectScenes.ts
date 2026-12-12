// The project's scenes and screens as the game is given them
// (specs/LAZY_SCENES_PLAN.md).
//
// A `.scene` is placements and, sometimes, code: the scene's own workspace, its
// effects, and a placement's blocks, camera or effects all compile into the
// scene module's `script`. The compiler is given only that part of each scene,
// and the rest travels beside the bundle as data the world is lent
// (`WorldBuilder.lendScenes`). A `.screen` keeps all but its placements, which
// are lent the same way. Moving a placement, or changing what it is set to,
// compiles nothing.

import type {WorldScene} from '../engine/core/World';

import {modulePathOf, refFor} from './fileIds';

const isScene = (path: string): boolean => path.endsWith('.scene');
const isScreen = (path: string): boolean => path.endsWith('.screen');

interface Placement {
  id?: string;
  type?: string;
  blocks?: unknown;
  camera?: unknown;
  effects?: unknown;
}

interface SceneFile {
  blocks?: unknown;
  effects?: unknown;
  layers?: Array<{id?: string; effects?: unknown}>;
  actors?: Placement[];
}

/** What compiles of a scene with no code. */
const NO_SCRIPT = JSON.stringify({type: 'scene'});

const runs = (placement: Placement): boolean =>
  Boolean(placement.blocks || placement.camera || placement.effects);

/**
 * The part of a scene its code is generated from. A scene with code keeps every
 * placement's id, since a block may name one.
 */
export function sceneScript(contents: string): string {
  let scene: SceneFile;
  try {
    scene = JSON.parse(contents) as SceneFile;
  } catch {
    return contents;
  }
  const actors = scene.actors ?? [];
  const layers = (scene.layers ?? []).filter(layer => layer.effects);
  if (!scene.blocks && !scene.effects && !layers.length && !actors.some(runs)) {
    return NO_SCRIPT;
  }
  return JSON.stringify({
    type: 'scene',
    blocks: scene.blocks,
    effects: scene.effects,
    layers: layers.map(({id, effects}) => ({id, effects})),
    actors: actors.map(placement =>
      runs(placement)
        ? {
            id: placement.id,
            type: placement.type,
            blocks: placement.blocks,
            camera: placement.camera,
            effects: placement.effects,
          }
        : {id: placement.id},
    ),
  });
}

/**
 * The part of a screen its code is generated from: all of it but its
 * placements, of which each keeps its id, which a block may name, its kind,
 * and its code.
 */
export function screenScript(contents: string): string {
  let screen: SceneFile & Record<string, unknown>;
  try {
    screen = JSON.parse(contents) as SceneFile & Record<string, unknown>;
  } catch {
    return contents;
  }
  const cut: Record<string, unknown> = {
    ...screen,
    ...(Array.isArray(screen.actors) && {
      actors: screen.actors.map(({id, type, blocks, camera, effects}) => ({
        id,
        type,
        blocks,
        camera,
        effects,
      })),
    }),
  };
  // Sorted: the scene editor writes a screen's keys in its own order.
  return JSON.stringify(
    Object.fromEntries(
      Object.keys(cut)
        .sort()
        .map(key => [key, cut[key]]),
    ),
  );
}

/** A file as the compiler is given it: a scene or a screen cut to its code. */
export function compiledContents(path: string, contents: string): string {
  return isScene(path)
    ? sceneScript(contents)
    : isScreen(path)
      ? screenScript(contents)
      : contents;
}

/** Without what compiles, as the generator leaves a scene's data. */
function withoutCode<T extends object>(held: T): T {
  const copy: Partial<Placement> & T = {...held};
  delete copy.blocks;
  delete copy.camera;
  delete copy.effects;
  return copy;
}

const sceneData = (scene: WorldScene & SceneFile): WorldScene => ({
  ...withoutCode(scene),
  actors: (scene.actors ?? []).map(withoutCode),
});

/** A screen's placements, as data. */
const screenData = (screen: WorldScene & SceneFile): WorldScene => ({
  actors: (screen.actors ?? []).map(withoutCode),
});

/**
 * Every scene the project holds, as data, and every screen's placements, by
 * the id the world names each by.
 */
export function projectScenes(
  files: Readonly<Record<string, string>>,
): Record<string, WorldScene> {
  const scenes: Record<string, WorldScene> = {};
  for (const [path, contents] of Object.entries(files)) {
    if (!isScene(path) && !isScreen(path)) {
      continue;
    }
    try {
      const held = JSON.parse(contents) as WorldScene & SceneFile;
      scenes[refFor(files, modulePathOf(path))] = isScene(path)
        ? sceneData(held)
        : screenData(held);
    } catch {
      // Mid-edit: a scene by this id is empty (`nameScene`), a screen as compiled.
    }
  }
  return scenes;
}

/** The ids of the scenes with code, whose modules the world imports. */
export function scriptedScenes(
  files: Readonly<Record<string, string>>,
): string[] {
  return Object.entries(files)
    .filter(
      ([path, contents]) =>
        isScene(path) && sceneScript(contents) !== NO_SCRIPT,
    )
    .map(([path]) => refFor(files, modulePathOf(path)))
    .sort();
}

/**
 * A string that changes exactly when a scene's contents or a screen's
 * placements do; a screen's code is the compile's.
 */
export function scenesSignature(
  files: Readonly<Record<string, string>>,
): string {
  return Object.keys(files)
    .filter(path => isScene(path) || isScreen(path))
    .sort()
    .map(
      path =>
        `${path}\n${isScene(path) ? files[path] : placementsOf(files[path])}`,
    )
    .join('\n\n');
}

function placementsOf(contents: string): string {
  try {
    return JSON.stringify(
      screenData(JSON.parse(contents) as WorldScene & SceneFile),
    );
  } catch {
    return contents;
  }
}

/** The files the compiler is given, each cut to its code (`compiledContents`). */
export function compiledFiles(
  files: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(files).map(([path, contents]) => [
      path,
      compiledContents(path, contents),
    ]),
  );
}
