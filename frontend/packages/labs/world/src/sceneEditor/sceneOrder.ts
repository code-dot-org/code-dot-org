// The order a project's scenes come in: each scene file's `order`, then its
// name. What the starter's scene strip lists them by and `start the next
// scene` goes by (specs/STARTER_MODE_PLAN.md).

import type {MultiFileSource} from '@code-dot-org/core/api';

/** A scene file's place in the order, or nothing where it has not been given one. */
export function sceneOrderOf(contents: string | undefined): number | undefined {
  try {
    const order = (JSON.parse(contents ?? '') as {order?: unknown})?.order;
    return typeof order === 'number' && Number.isFinite(order)
      ? order
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sorts by order, then by name. One with no order comes before those with
 * one: a scene is given the last place when it is made (`withSceneLast`), so
 * the ones with none are the ones a project began with.
 */
export const byOrder = (
  a: {order?: number; name: string},
  b: {order?: number; name: string},
): number =>
  (a.order ?? -1) - (b.order ?? -1) ||
  a.name.localeCompare(b.name, undefined, {numeric: true});

/** `ids` with `id` moved to sit at `to`. */
export function movedTo(
  ids: readonly string[],
  id: string,
  to: number,
): string[] {
  const rest = ids.filter(each => each !== id);
  const at = Math.max(0, Math.min(rest.length, to));
  return ids.includes(id)
    ? [...rest.slice(0, at), id, ...rest.slice(at)]
    : rest;
}

const withOrder = (contents: string | undefined, order: number) =>
  JSON.stringify(
    {...(JSON.parse(contents || '{}') as Record<string, unknown>), order},
    null,
    2,
  );

/** The project with this scene file after every other scene. */
export function withSceneLast(
  source: MultiFileSource,
  id: string,
): MultiFileSource {
  const file = source.files[id];
  const orders = Object.values(source.files)
    .filter(each => each.id !== id && each.name.endsWith('.scene'))
    .map(each => sceneOrderOf(each.contents) ?? -1);
  try {
    return file
      ? {
          ...source,
          files: {
            ...source.files,
            [id]: {
              ...file,
              contents: withOrder(file.contents, Math.max(-1, ...orders) + 1),
            },
          },
        }
      : source;
  } catch {
    return source;
  }
}

/** The project with its scene files numbered in the order `ids` gives. */
export function withSceneOrder(
  source: MultiFileSource,
  ids: readonly string[],
): MultiFileSource {
  const files = {...source.files};
  ids.forEach((id, order) => {
    const file = files[id];
    if (!file || sceneOrderOf(file.contents) === order) {
      return;
    }
    try {
      files[id] = {...file, contents: withOrder(file.contents, order)};
    } catch {
      // An unreadable scene keeps its place by name.
    }
  });
  return {...source, files};
}
