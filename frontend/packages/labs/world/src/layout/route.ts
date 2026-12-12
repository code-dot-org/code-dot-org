// The view in front, as the address bar's fragment, and back again
// (specs/SHELL_PLAN.md, "The address").
//
// A route is a slash and then the trail spelled out, the slash marking the
// fragment as a route rather than an element to scroll to: each step's file by its path without the
// extension, then what is open within it. The path keeps its extension when
// another file the learner can see has the same stem (`actors/pilot.actor`
// beside `actors/pilot.js`); a hidden companion (`screens/main.picture`) does
// not count.
//
//     /screens/main
//     /actors/pilot/code
//     /scenes/level-1/Coin7/code
//     /rules/gravity/traits/Has%20Gravity/members/m3

import {shouldShowFile} from '@code-dot-org/codebridge';
import type {MultiFileSource} from '@code-dot-org/core/api';

import {HIDDEN_FILE_TYPES} from '../files/hiddenFiles';
import {filePath} from '../runtime/projectFiles';

import type {ScriptStep, Trail, TrailStep} from './trail';

const stemOf = (path: string): string => path.replace(/\.[^./]+$/, '');

const extensionOf = (path: string): string =>
  /\.([^./]+)$/.exec(path)?.[1] ?? '';

const HIDDEN = new Set(HIDDEN_FILE_TYPES);

/** Each file's name in a route, by id: the files a learner can open. */
function routeNames(source: MultiFileSource): Map<string, string> {
  const paths = Object.keys(source.files).flatMap(id => {
    const path = filePath(source, id);
    return path &&
      shouldShowFile(source.files[id]) &&
      !HIDDEN.has(extensionOf(path))
      ? [[id, path] as const]
      : [];
  });
  const stems = new Map<string, number>();
  for (const [, path] of paths) {
    stems.set(stemOf(path), (stems.get(stemOf(path)) ?? 0) + 1);
  }
  return new Map(
    paths.map(([id, path]) => [
      id,
      stems.get(stemOf(path)) === 1 ? stemOf(path) : path,
    ]),
  );
}

const scriptSegments = (script: ScriptStep): string[] => {
  switch (script.kind) {
    case 'placement':
      return [script.id, 'code'];
    case 'scene':
    case 'code':
      return ['code'];
    case 'member':
      return ['members', script.id];
    case 'trait':
      return ['traits', script.id];
    case 'step':
      return ['steps', script.id];
    case 'reaction':
      return ['reactions', script.id];
    case 'drawing':
      return ['drawing'];
  }
};

/** The route of a trail, with no `#`; '' for an empty trail. */
export function routeOf(trail: Trail, source: MultiFileSource): string {
  const names = routeNames(source);
  const segments: string[] = [];
  trail.forEach((step, at) => {
    if (trail[at - 1]?.fileId !== step.fileId) {
      const name = names.get(step.fileId);
      if (!name) {
        return;
      }
      segments.push(...name.split('/'));
    }
    if (step.script) {
      segments.push(...scriptSegments(step.script));
    }
  });
  return segments.length
    ? `/${segments.map(encodeURIComponent).join('/')}`
    : '';
}

const SCENE_FILES = new Set(['screen', 'scene', 'world']);

/**
 * The script a route names next in a file of `extension`, and how many
 * segments it took; undefined when what follows is not one of that file's.
 * `trait` is the trait step just before, which a rule's member or step was
 * opened from.
 */
function scriptAt(
  extension: string,
  segments: readonly string[],
  trait: string | undefined,
): [ScriptStep, number] | undefined {
  const [first, second] = segments;
  if (SCENE_FILES.has(extension)) {
    if (first === 'code') {
      return [{kind: 'scene'}, 1];
    }
    return first !== undefined && second === 'code'
      ? [{kind: 'placement', id: first}, 2]
      : undefined;
  }
  if (extension === 'actor') {
    if (first === 'code') {
      return [{kind: 'code'}, 1];
    }
    if (first === 'drawing') {
      return [{kind: 'drawing'}, 1];
    }
  }
  if (second === undefined) {
    return undefined;
  }
  if (extension === 'rule' && first === 'traits') {
    return [{kind: 'trait', id: second}, 2];
  }
  if (extension === 'rule' && first === 'reactions' && trait) {
    return [{kind: 'reaction', id: second, trait}, 2];
  }
  if (
    (extension === 'actor' || extension === 'rule') &&
    (first === 'members' || first === 'steps')
  ) {
    const kind = first === 'members' ? 'member' : 'step';
    return [trait ? {kind, id: second, trait} : {kind, id: second}, 2];
  }
  return undefined;
}

/**
 * The trail a route names in this project, as far as it names files and
 * scripts there; undefined when its first file is not one.
 *
 * The ids a script step names (a placement, a trait, a member) are taken as
 * written: whether the file still has one is its editor's to find, as it is
 * for a trail Back restores.
 */
export function trailOf(
  route: string,
  source: MultiFileSource,
): Trail | undefined {
  let segments: string[];
  try {
    segments = route
      .replace(/^#/, '')
      .split('/')
      .filter(Boolean)
      .map(decodeURIComponent);
  } catch {
    return undefined;
  }
  const byName = new Map<string, string>();
  for (const [id, name] of routeNames(source)) {
    byName.set(filePath(source, id) ?? name, id);
    byName.set(name, id);
  }
  const trail: TrailStep[] = [];
  let at = 0;
  while (at < segments.length) {
    const last = trail.at(-1);
    const file = last && filePath(source, last.fileId);
    const script =
      file &&
      scriptAt(
        extensionOf(file),
        segments.slice(at),
        last.script?.kind === 'trait' ? last.script.id : undefined,
      );
    if (last && script) {
      trail.push({fileId: last.fileId, script: script[0]});
      at += script[1];
      continue;
    }
    // The longest run of segments that names a file.
    let found: [string, number] | undefined;
    for (let end = segments.length; end > at && !found; end--) {
      const id = byName.get(segments.slice(at, end).join('/'));
      found = id ? [id, end] : undefined;
    }
    if (!found) {
      break;
    }
    trail.push({fileId: found[0]});
    at = found[1];
  }
  return trail.length ? trail : undefined;
}
