// A saved project keeps its scenes inside `source`, each with its program
// under `workspace`; an earlier one keeps them beside `source`. The lab works
// with them beside `source`, each program under `source`. This module reads
// both saved shapes and writes the first.

import {isEqual} from 'lodash';

import type {WorkspaceSerialization} from '@cdo/apps/blockly/types';

import {unpackSources} from './packedWorld';
import type {Scene, Sources} from './types';

type SavedScene = Omit<Scene, 'source'> & {
  workspace?: WorkspaceSerialization;
  source?: WorkspaceSerialization;
};
type ScenesSource = {scenes: SavedScene[]};

const holdsScenes = (source: unknown): source is ScenesSource =>
  !!source &&
  typeof source === 'object' &&
  Array.isArray((source as ScenesSource).scenes);

// Shared, so that two reads of the same project compare equal by identity.
const NO_PROGRAM: Sources['source'] = {};

// For each saved scenes array, the lab array it was converted to, so that
// two reads of the same project give the same lab array.
const labScenesOf = new WeakMap<SavedScene[], Scene[]>();
// For each lab scenes array, the saved array it was read from or written
// as, so that an array the lab left alone reads back as the very same one.
const savedScenesOf = new WeakMap<Scene[], SavedScene[]>();

function toLabScenes(saved: SavedScene[]): Scene[] {
  let scenes = labScenesOf.get(saved);
  if (!scenes) {
    scenes = saved.map(scene => {
      if (!scene || typeof scene !== 'object' || !('workspace' in scene)) {
        return scene as Scene;
      }
      const {workspace, ...rest} = scene;
      return {...rest, source: workspace};
    });
    labScenesOf.set(saved, scenes);
    savedScenesOf.set(scenes, saved);
  }
  return scenes;
}

function toSavedScenes(scenes: Scene[]): SavedScene[] {
  let saved = savedScenesOf.get(scenes);
  if (!saved) {
    saved = scenes.map(({source, ...rest}) =>
      source === undefined ? rest : {...rest, workspace: source}
    );
    savedScenesOf.set(scenes, saved);
    labScenesOf.set(saved, scenes);
  }
  return saved;
}

/** Converts a stored project to the shape the lab works with. A project
    already in that shape is returned as it is. */
export function fromSaved(saved: Sources): Sources {
  const source: unknown = saved.source;
  if (!holdsScenes(source)) {
    return saved;
  }
  return {...saved, source: NO_PROGRAM, scenes: toLabScenes(source.scenes)};
}

/** Converts the lab's project to the shape it is saved in. A project with
    no scenes yet keeps its one program in `source`. */
export function toSaved(sources: Sources): Sources {
  const {scenes, ...rest} = sources;
  if (!scenes?.length) {
    return sources;
  }
  return {...rest, source: {scenes: toSavedScenes(scenes)}};
}

/** Runs `update` on the project in the lab's shape and returns the result in
    the saved shape. When the update changes nothing, even by rebuilding
    equal values, returns the stored project, so nothing is saved. */
export function updateSaved(
  saved: Sources,
  update: (sources: Sources) => Sources
): Sources {
  const sources = unpackSources(fromSaved(saved));
  const updated = update(sources);
  return isEqual(updated, sources) ? saved : toSaved(updated);
}

// Keys that are not considered student edits.
const BOOKKEEPING_KEYS: ReadonlySet<keyof Sources> = new Set<keyof Sources>([
  'chosenBlocks',
  'freeplayIntroSeen',
  'inRestrictedShareMode',
  'teacherHasConfirmedUploadWarning',
]);

/** Whether a stored project changed in a way a student made, in either
    saved shape. The top-level program is not read once there are scenes. */
export function isStudentEdit(prevSaved: Sources, nextSaved: Sources) {
  const prev = fromSaved(prevSaved);
  const next = fromSaved(nextSaved);
  const ignoreSource = !!prev.scenes?.length && !!next.scenes?.length;
  return (Object.keys({...prev, ...next}) as (keyof Sources)[]).some(
    key =>
      !BOOKKEEPING_KEYS.has(key) &&
      !(ignoreSource && key === 'source') &&
      prev[key] !== next[key]
  );
}
