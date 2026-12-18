// What a quest reads of a game's files: its kinds of actor, how many of each
// are placed, and the blocks of the game's code with the kinds each names.
// The game's code is the learner's own: an actor's file and a rule's are not
// read for blocks (specs/QUESTS_PLAN.md).

import {projectKindTraits} from '../blockly/kindTraits';
import {MAIN_SCREEN_PATH} from '../mainWorld';
import {refFor} from '../runtime/fileIds';

export interface GameKind {
  /** The kind's file id: what a placement and a dropdown hold. */
  id: string;
  path: string;
  traits: ReadonlySet<string>;
  placed: number;
}

export interface GameBlock {
  type: string;
  /** The types of the blocks it sits under, nearest first. */
  under: readonly string[];
  /** The kinds it names. */
  names: ReadonlySet<string>;
}

export interface Game {
  kinds: readonly GameKind[];
  blocks: readonly GameBlock[];
  /** How many scenes have an effect of their own. */
  sceneEffects?: number;
}

interface SavedBlock {
  type?: string;
  fields?: Record<string, unknown>;
  inputs?: Record<string, {block?: SavedBlock; shadow?: SavedBlock}>;
  next?: {block?: SavedBlock};
  /** Why Blockly disabled it, as saved: `ORPHANED`, `MISPLACED`. */
  disabledReasons?: string[];
}

const parsed = (contents: string): Record<string, unknown> | undefined => {
  try {
    const data = JSON.parse(contents) as unknown;
    return data && typeof data === 'object'
      ? (data as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
};

const SUBJECT_ACTOR = 'world_subject_actor';
const OBJECT_ACTOR = 'world_object_actor';

/** A hat's subject and the kinds its filters pick, in field order. */
interface Hat {
  subject?: string;
  filters: readonly string[];
}

function blocksOf(
  tops: readonly SavedBlock[],
  kindIds: ReadonlySet<string>,
): GameBlock[] {
  const found: GameBlock[] = [];
  const kindsIn = (block: SavedBlock): string[] =>
    Object.values(block.fields ?? {}).filter(
      (value): value is string =>
        typeof value === 'string' && kindIds.has(value),
    );
  const visit = (
    block: SavedBlock | undefined,
    under: readonly string[],
    hat: Hat | undefined,
  ): void => {
    if (!block?.type) {
      return;
    }
    const picked = kindsIn(block);
    const mine: Hat | undefined =
      under.length === 0
        ? {
            subject:
              typeof block.fields?.SUBJECT === 'string'
                ? block.fields.SUBJECT
                : undefined,
            filters: Object.entries(block.fields ?? {})
              .filter(([name]) => name.startsWith('FILTER'))
              .map(([, value]) => value)
              .filter(
                (value): value is string =>
                  typeof value === 'string' && kindIds.has(value),
              ),
          }
        : hat;
    const names = new Set(picked);
    if (under.length === 0 && mine?.subject) {
      names.add(mine.subject);
    }
    for (const input of Object.values(block.inputs ?? {})) {
      const held = input.block ?? input.shadow;
      if (held?.type === SUBJECT_ACTOR && mine?.subject) {
        names.add(mine.subject);
      } else if (held?.type === OBJECT_ACTOR && mine?.filters[0]) {
        names.add(mine.filters[0]);
      } else if (held) {
        kindsIn(held).forEach(kind => names.add(kind));
      }
    }
    found.push({type: block.type, under, names});
    const inside = [block.type, ...under];
    for (const input of Object.values(block.inputs ?? {})) {
      visit(input.block ?? input.shadow, inside, mine);
    }
    // What follows a hat is under it; what follows any other block is beside it.
    visit(block.next?.block, under.length === 0 ? inside : under, mine);
  };
  // A disabled top block counts for nothing, as it generates nothing: an
  // orphan, or a hat the file cannot hold (`misplacedBlocks`).
  tops
    .filter(top => !top.disabledReasons?.length)
    .forEach(top => visit(top, [], undefined));
  return found;
}

const topsOf = (doc: Record<string, unknown>): SavedBlock[] => {
  const outer = doc.blocks as {blocks?: {blocks?: SavedBlock[]}} | undefined;
  return outer?.blocks?.blocks ?? [];
};

export function readGame(files: Readonly<Record<string, string>>): Game {
  const traits = projectKindTraits(files);
  const actorPaths = Object.keys(files)
    .filter(path => path.startsWith('actors/') && path.endsWith('.actor'))
    .map(path => path.replace(/\.actor$/, ''));
  const idOf = new Map(actorPaths.map(path => [path, refFor(files, path)]));
  const kindIds = new Set(idOf.values());

  const placed = new Map<string, number>();
  let sceneEffects = 0;
  for (const [path, contents] of Object.entries(files)) {
    const doc = path.endsWith('.scene') ? parsed(contents) : undefined;
    if (Array.isArray(doc?.effects) && doc.effects.length) {
      sceneEffects++;
    }
    for (const one of (doc?.actors as {type?: string}[] | undefined) ?? []) {
      if (one.type) {
        placed.set(one.type, (placed.get(one.type) ?? 0) + 1);
      }
    }
  }
  const code = parsed(files[`${MAIN_SCREEN_PATH}.screen`] ?? '');
  const blocks = code ? blocksOf(topsOf(code), kindIds) : [];

  return {
    kinds: actorPaths.map(path => {
      const id = idOf.get(path) as string;
      return {
        id,
        path,
        traits: new Set(traits[path] ?? []),
        placed: placed.get(id) ?? 0,
      };
    }),
    blocks,
    sceneEffects,
  };
}
