// Whose health the HUD shows, read off the HUD Health kind: a Health Bar
// that wears the Health rule's Shows Health and is told, in its own code,
// whose health that is (`hud`). Apart from the HUD, so that an actor's own
// Has Health can ask it without the two enhancements importing each other.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {MAIN_SCREEN_PATH} from '../../mainWorld';
import {fileIdAt, refAt} from '../../runtime/projectFiles';
import {CREATED_HAT, isActorData} from '../actorData';

import type {EnhanceTarget} from './enhancements';
import {rootsOf, type BlockJson} from './patch';
import {screenAt} from './screenPatch';

/** The HUD's Health Bar's placement, on the Main Screen. */
export const HUD_HEALTH = 'Health';
/** Its kind, which fills itself from whose health it shows. */
export const HUD_HEALTH_PATH = 'actors/hudHealth';

const GAME: EnhanceTarget = {kind: 'game', path: MAIN_SCREEN_PATH, name: ''};

/**
 * Whether a block sets a bar's fraction: by the Progress Bar's path as
 * written, or by its file's id once the project says ids (`fileIds`).
 */
export const isFraction = (type: unknown): boolean =>
  typeof type === 'string' && /^world_set_.+_FractionProperty$/.test(type);

/**
 * The kind a HUD kind's own code names, in `when this actor is created: set
 * ⟨…⟩ of this actor to ⟨kind⟩`, whose setter ends `property`; or none.
 */
export function kindToldIn(
  source: MultiFileSource,
  path: string,
  property: string,
): string | undefined {
  const id = fileIdAt(source, `${path}.actor`);
  let data: unknown;
  try {
    data = id ? JSON.parse(source.files[id].contents ?? '') : undefined;
  } catch {
    data = undefined;
  }
  if (!isActorData(data)) {
    return undefined;
  }
  const setter = new RegExp(`^world_set_.+_${property}$`);
  for (const root of rootsOf(data)) {
    const set = root.next?.block;
    const kind = (set?.inputs?.VALUE as {block?: BlockJson} | undefined)?.block;
    if (
      root.type === CREATED_HAT &&
      setter.test(String(set?.type)) &&
      kind?.type === 'world_actor_kind' &&
      typeof kind.fields?.ACTOR === 'string'
    ) {
      return kind.fields.ACTOR;
    }
  }
  return undefined;
}

/** The kind the HUD shows the health of, while its bar is on the screen. */
export function hudHealthKind(source: MultiFileSource): string | undefined {
  const placed = (screenAt(source, GAME)?.actors ?? []).some(
    one => one.id === HUD_HEALTH,
  );
  return placed
    ? kindToldIn(source, HUD_HEALTH_PATH, 'WhoseHealthProperty')
    : undefined;
}

/** Whether the HUD shows this actor's health, named by path or by id. */
export function hudShowsHealthOf(
  source: MultiFileSource,
  path: string,
): boolean {
  const kind = hudHealthKind(source);
  return kind !== undefined && (kind === path || kind === refAt(source, path));
}
