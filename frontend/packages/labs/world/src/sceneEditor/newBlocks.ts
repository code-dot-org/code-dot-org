// The blocks the simple lab's game code offers, and which of them a game has
// not shown its learner yet (specs/NEW_BLOCKS.md).

import {buildDomainPalette, simpleBlocksOf} from '../blockly/domainBlocks';
import {projectKindTraits} from '../blockly/kindTraits';
import {projectOwnMetas, projectRuleMetas} from '../blockly/projectModules';
import {pascal, type RuleMeta} from '../blockly/ruleMeta';
import {pathSlug} from '../blockly/ruleRegistry';
import {MEMBER_TYPE} from '../files/renameThing';
import {MAIN_SCREEN_PATH} from '../mainWorld';
import {ruleDataOf} from '../rules/ruleEdits';
import {STARTER_BLOCKS, withSimpleBlocks} from '../starterMode';

/** Every trait some actor in the project wears, `requires` included. */
export const wornInProject = (
  files: Readonly<Record<string, string>>,
): Set<string> =>
  new Set(
    Object.entries(projectKindTraits(files))
      // By path only: the table also keys each kind by its ref.
      .filter(([key]) =>
        Object.prototype.hasOwnProperty.call(files, `${key}.actor`),
      )
      .flatMap(([, traits]) => traits),
  );

/** A block a drawer offers, as the dialog shows it. */
export interface OfferedBlock {
  type: string;
  /** The drawer it is in, and that drawer's icon. */
  drawer: string;
  icon: string;
  /** What its sockets start with, as the drawer has it. */
  inputs?: object;
  /** The rule that declares it, if one does. */
  rule?: string;
  description?: string;
}

const ruleOf = (
  files: Readonly<Record<string, string>>,
  metas: readonly RuleMeta[],
  type: string,
): {rule?: string; description?: string} => {
  const match = MEMBER_TYPE.exec(type);
  if (!match) {
    return {};
  }
  const [, , slug, exportName] = match;
  const meta = metas.find(
    one =>
      (one.modulePath && pathSlug(one.modulePath) === slug) ||
      pascal(one.name) === slug,
  );
  if (!meta) {
    return {};
  }
  const member = [...meta.actions, ...meta.queries].find(
    one => one.ref.exportName === exportName,
  );
  if (member?.description) {
    return {rule: meta.name, description: member.description};
  }
  // An event or a setting says nothing of itself; what it is part of does.
  const owner = [...meta.events, ...meta.properties].find(
    one => one.ref.exportName === exportName,
  )?.ownerTraitId;
  const trait = meta.traits.find(one => one.id === owner)?.name;
  const data = meta.modulePath
    ? ruleDataOf(files[`${meta.modulePath}.rule`] ?? '')
    : undefined;
  const said = data?.traits?.find(one => one.name === trait)?.description;
  return {rule: meta.name, ...(said ? {description: said} : {})};
};

/** The definitions of the blocks the game's code can hold. */
export const gameBlocks = (files: Readonly<Record<string, string>>) =>
  buildDomainPalette(projectRuleMetas(files), {
    fileKind: 'screen',
    ownProperties: projectOwnMetas(files),
    ownSceneModule: MAIN_SCREEN_PATH,
  }).blocks;

/** Each block the game's drawers offer, by type, first drawer first. */
export function offeredBlocks(
  files: Readonly<Record<string, string>>,
): Map<string, OfferedBlock> {
  const metas = projectRuleMetas(files);
  const known = new Set(gameBlocks(files).map(block => block.type));
  const drawers = withSimpleBlocks(
    STARTER_BLOCKS,
    simpleBlocksOf(metas, wornInProject(files)),
  );
  const offered = new Map<string, OfferedBlock>();
  for (const drawer of drawers) {
    for (const item of drawer.blocks) {
      const type = typeof item === 'string' ? item : item.type;
      if (!known.has(type) || offered.has(type)) {
        continue;
      }
      offered.set(type, {
        type,
        drawer: drawer.name,
        icon: drawer.icon,
        ...(typeof item === 'string' ? {} : {inputs: item.inputs}),
        ...ruleOf(files, metas, type),
      });
    }
  }
  return offered;
}

const KEY = 'world-lab.newBlocks';

interface Stored {
  /** The learner has asked not to be shown new blocks. */
  off?: boolean;
  /** Each game's block types shown or passed over, by the game's channel. */
  seen?: Record<string, string[]>;
}

const load = (): Stored => {
  try {
    const raw = window.localStorage.getItem(KEY);
    const stored = raw ? (JSON.parse(raw) as Stored) : {};
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
};

const save = (stored: Stored): void => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // A browser that keeps nothing shows new blocks again; nothing breaks.
  }
};

/** Whether new blocks are announced at all, in this browser. */
export const newBlocksShown = (): boolean => !load().off;

export const setNewBlocksShown = (shown: boolean): void =>
  save({...load(), off: !shown});

/** The block types this game has been shown, or undefined before any. */
export const seenIn = (game: string): ReadonlySet<string> | undefined => {
  const seen = load().seen?.[game];
  return seen ? new Set(seen) : undefined;
};

export const markSeen = (game: string, types: Iterable<string>): void => {
  const stored = load();
  const had = new Set(stored.seen?.[game] ?? []);
  for (const type of types) {
    had.add(type);
  }
  save({...stored, seen: {...stored.seen, [game]: [...had]}});
};
