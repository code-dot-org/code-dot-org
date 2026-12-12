// Whose health the HUD shows, read off the Main Screen: the one kind the
// game's code keeps the HUD's Health Bar filled for (`hud`). Apart from the
// HUD, so that an actor's own Has Health can ask it without the two
// enhancements importing each other.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {MAIN_SCREEN_PATH} from '../../mainWorld';
import {refAt} from '../../runtime/projectFiles';

import type {EnhanceTarget} from './enhancements';
import {rootsOf, type BlockJson} from './patch';
import {codeOf, screenAt} from './screenPatch';

/** The HUD's Health Bar's placement, which its handlers name. */
export const HUD_HEALTH = 'Health';
/** The setter its handlers fill it with. */
export const FRACTION = 'world_set_ActorsProgressBar_FractionProperty';
/**
 * Whether a block sets a bar's fraction: by the Progress Bar's path as
 * written, or by its file's id once the project says ids (`fileIds`).
 */
export const isFraction = (type: unknown): boolean =>
  typeof type === 'string' && /^world_set_.+_FractionProperty$/.test(type);

/** The events that keep it true: the start, and each change. */
export const HUD_HEALTH_HATS = [
  'world_on_Space_CreatedEvent',
  'world_on_Health_IsDamagedEvent',
  'world_on_Health_IsHealedEvent',
];

const GAME: EnhanceTarget = {kind: 'game', path: MAIN_SCREEN_PATH, name: ''};

/** Whether a root is one of the HUD's: a hat filling the HUD's Health Bar. */
export const fillsHudHealth = (root: BlockJson): boolean => {
  const next = (root.next as {block?: BlockJson} | undefined)?.block;
  const bar = (next?.inputs?.ACTOR as {block?: BlockJson} | undefined)?.block;
  return (
    HUD_HEALTH_HATS.includes(String(root.type)) &&
    isFraction(next?.type) &&
    bar?.type === 'world_placement' &&
    bar.fields?.NAME === HUD_HEALTH
  );
};

/** The kind the HUD shows the health of, as its handlers name it, or none. */
export function hudHealthKind(source: MultiFileSource): string | undefined {
  const root = rootsOf(codeOf(screenAt(source, GAME))).find(fillsHudHealth);
  const kind = root?.fields?.SUBJECT;
  return typeof kind === 'string' ? kind : undefined;
}

/** Whether the HUD shows this actor's health, named by path or by id. */
export function hudShowsHealthOf(
  source: MultiFileSource,
  path: string,
): boolean {
  const kind = hudHealthKind(source);
  return kind !== undefined && (kind === path || kind === refAt(source, path));
}
