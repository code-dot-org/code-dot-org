// The project's maps as the game is given them (specs/LAZY_MAPS_PLAN.md).
//
// A `.map` is placements and, sometimes, code: the map's own workspace, its
// effects, and a placement's blocks, camera or effects all compile into the
// map module's `script`. The compiler is given only that part of each map,
// and the rest travels beside the bundle as data the world is lent
// (`WorldBuilder.lendMaps`). Moving a placement, or changing what it is set
// to, compiles nothing.

import type {WorldMap} from '../engine/core/World';

import {modulePathOf, refFor} from './fileIds';

const isMap = (path: string): boolean => path.endsWith('.map');

interface Placement {
  id?: string;
  type?: string;
  blocks?: unknown;
  camera?: unknown;
  effects?: unknown;
}

interface MapFile {
  blocks?: unknown;
  effects?: unknown;
  layers?: Array<{id?: string; effects?: unknown}>;
  actors?: Placement[];
}

/** What compiles of a map with no code. */
const NO_SCRIPT = JSON.stringify({type: 'map'});

const runs = (placement: Placement): boolean =>
  Boolean(placement.blocks || placement.camera || placement.effects);

/**
 * The part of a map its code is generated from. A map with code keeps every
 * placement's id, since a block may name one.
 */
export function mapScript(contents: string): string {
  let map: MapFile;
  try {
    map = JSON.parse(contents) as MapFile;
  } catch {
    return contents;
  }
  const actors = map.actors ?? [];
  const layers = (map.layers ?? []).filter(layer => layer.effects);
  if (!map.blocks && !map.effects && !layers.length && !actors.some(runs)) {
    return NO_SCRIPT;
  }
  return JSON.stringify({
    type: 'map',
    blocks: map.blocks,
    effects: map.effects,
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

/** Without what compiles, as the generator leaves a map's data. */
function withoutCode<T extends object>(held: T): T {
  const copy: Partial<Placement> & T = {...held};
  delete copy.blocks;
  delete copy.camera;
  delete copy.effects;
  return copy;
}

const mapData = (map: WorldMap & MapFile): WorldMap => ({
  ...withoutCode(map),
  actors: (map.actors ?? []).map(withoutCode),
});

/** Every map the project holds, as data, by the id the world names it by. */
export function projectMaps(
  files: Readonly<Record<string, string>>,
): Record<string, WorldMap> {
  const maps: Record<string, WorldMap> = {};
  for (const [path, contents] of Object.entries(files)) {
    if (!isMap(path)) {
      continue;
    }
    try {
      maps[refFor(files, modulePathOf(path))] = mapData(
        JSON.parse(contents) as WorldMap & MapFile,
      );
    } catch {
      // Mid-edit: the world gets an empty map by this id (`nameMap`).
    }
  }
  return maps;
}

/** The ids of the maps with code, whose modules the world imports. */
export function scriptedMaps(
  files: Readonly<Record<string, string>>,
): string[] {
  return Object.entries(files)
    .filter(
      ([path, contents]) => isMap(path) && mapScript(contents) !== NO_SCRIPT,
    )
    .map(([path]) => refFor(files, modulePathOf(path)))
    .sort();
}

/** A string that changes exactly when a map's contents do. */
export function mapsSignature(files: Readonly<Record<string, string>>): string {
  return Object.keys(files)
    .filter(isMap)
    .sort()
    .map(path => `${path}\n${files[path]}`)
    .join('\n\n');
}

/** The files the compiler is given: each map cut to its code (`mapScript`). */
export function compiledFiles(
  files: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(files).map(([path, contents]) => [
      path,
      isMap(path) ? mapScript(contents) : contents,
    ]),
  );
}
