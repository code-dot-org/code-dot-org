// Renaming a THING, and moving its file to match.
//
// The lab names a file by what it declares (specs/FILES.md), so "rename" here
// means the actor called "Player", not `player.actor`. Both change: the name
// inside the file, and the file's own stem, because a file whose name has
// nothing to do with the thing in it is a confusion nothing should start.
//
// AN ACTOR, A SCENE OR A SCREEN COSTS NOTHING MORE. Each is named by its file's
// id, and an actor's member block types are minted from that id, so nothing
// that names it changes (specs/KIND_IDS_PLAN.md). A screen's own blocks are
// minted from its path and are only ever in its own file, which is rewritten.
//
// Anything else costs every reference. Nothing in this lab records where one
// lives, so a rename has to go and find them:
//
//   a MODULE PATH   `effects/ripple`, on the fields that add an effect. Also
//                   in a `.scene` or `.screen`, which is not a workspace and
//                   needs its own pass.
//   a FILE NAME     `ball.png`, `coin.mp3` — an asset is named by its file, and
//                   a spritesheet cell carries `#3` on the end of it.
//   a RULE's NAME   which is a reference in itself, and already has a rename
//                   that carries (`blockly/renameRule`).
//
// TEXT IS LEFT ALONE. The walk touches fields, and a `text` block's field is
// prose: a `log` that says "effects/ripple" is a sentence about the project,
// not a reference to it.

import type {MultiFileSource, ProjectFile} from '@code-dot-org/core/api';

import {pathSlug} from '../blockly/domainBlocks';
import {renameRuleInSource} from '../blockly/renameRule';
import {sceneWorkspaces, rewriteWorkspace} from '../blockly/rewriteWorkspaces';
import {namedRootOf} from '../blockly/topBlocks';
import {entryFileOf} from '../mainWorld';
import {resolveRuleContents} from '../rules/ruleReference';
import {writeScreenName} from '../sceneEditor/screenProperties';

import {fileStem, renamed} from './newThing';

/** Blocks whose fields are PROSE, and so are never references. */
export const SAYS_WORDS = new Set(['text', 'world_print']);

/** Member block types: `world_get_<owner>_<member>` (`renameRule`). */
export const MEMBER_TYPE =
  /^(world_(?:get|set|do|query|on|push|drop|emit|cut|add|remove|clear))_([A-Za-z0-9]+)_(.+)$/;

/** The extension a file's name ends with, without the dot. */
const extensionOf = (name: string): string => name.split('.').pop() ?? '';

/** A code file is referred to by its module path; an asset by its file name. */
const CODE = /\.(rule|actor|world|scene|screen|anim|effect)$/;

/**
 * What this file is called from elsewhere, before and after.
 *
 * Undefined when nothing can refer to it — a file outside any folder has no
 * module path to be named by.
 */
const referencesOf = (
  source: MultiFileSource,
  file: ProjectFile,
  toFileName: string,
): {from: string; to: string} | undefined => {
  if (!CODE.test(file.name)) {
    return {from: file.name, to: toFileName};
  }
  const folder = source.folders[file.folderId]?.name;
  if (!folder) {
    return undefined;
  }
  const stem = (name: string) => name.replace(/\.[^.]+$/, '');
  return {
    from: `${folder}/${stem(file.name)}`,
    to: `${folder}/${stem(toFileName)}`,
  };
};

/**
 * Every reference to `from` rewritten as `to`, across the project.
 *
 * Field values are compared WHOLE — a rename is not a search and replace — with
 * one exception: a spritesheet cell is the file's name with `#3` on the end,
 * and that is still a reference to the file.
 */
export function renameReferences(
  source: MultiFileSource,
  {from, to}: {from: string; to: string},
  // Whether member block types minted from `from` follow; a screen's stay
  // minted from its path (specs/KIND_IDS_PLAN.md).
  {types = true}: {types?: boolean} = {},
): MultiFileSource {
  const fromSlug = pathSlug(from);
  const toSlug = pathSlug(to);
  const rewritten = sceneWorkspaces(
    source,
    contents =>
      rewriteWorkspace(contents, {
        type(type) {
          if (!types) {
            return type;
          }
          const parts = MEMBER_TYPE.exec(type);
          return parts && parts[2] === fromSlug
            ? `${parts[1]}_${toSlug}_${parts[3]}`
            : type;
        },
        fields(fields, blockType) {
          if (blockType && SAYS_WORDS.has(blockType)) {
            return;
          }
          for (const [name, value] of Object.entries(fields)) {
            if (value === from) {
              fields[name] = to;
            } else if (
              typeof value === 'string' &&
              value.startsWith(`${from}#`)
            ) {
              // A cell of a spritesheet: `coinSpin.png#3`.
              fields[name] = `${to}#${value.slice(from.length + 1)}`;
            }
          }
        },
      }),
    // A stock rule names other rules, and nothing else of a project's.
    {leaveStock: !from.startsWith('rules/')},
  );
  return renameInScenes(rewritten, from, to);
}

/**
 * …and the same in every `.scene` and `.screen`, whose keys are a document
 * rather than a workspace.
 *
 * Every string in it is compared, not a list of keys: a path is kept in a
 * placement's `type`, its properties, its camera's values and the screen's
 * `worldScene`, and a list would miss the next key somebody adds. A `text`
 * block's words are still left alone.
 */
function renameInScenes(
  source: MultiFileSource,
  from: string,
  to: string,
): MultiFileSource {
  const files = {...source.files};
  let changed = false;
  for (const [id, file] of Object.entries(source.files)) {
    if (
      !/\.(scene|screen)$/.test(file.name) ||
      !file.contents?.includes(from)
    ) {
      continue;
    }
    let document: unknown;
    try {
      document = JSON.parse(file.contents);
    } catch {
      continue; // mid-edit: left exactly as it is
    }
    let touched = false;
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') {
        return;
      }
      const held = node as Record<string, unknown>;
      if (typeof held.type === 'string' && SAYS_WORDS.has(held.type)) {
        return;
      }
      for (const [key, value] of Object.entries(held)) {
        if (value === from) {
          held[key] = to;
          touched = true;
        } else {
          walk(value);
        }
      }
    };
    walk(document);
    if (touched) {
      files[id] = {...file, contents: `${JSON.stringify(document, null, 2)}\n`};
      changed = true;
    }
  }
  return changed ? {...source, files} : source;
}

/** Why a rename cannot happen, or nothing. */
export type Refusal = string | undefined;

/**
 * Rename the thing this file declares, and move the file to match.
 *
 * THE FILE STAYS PUT for the game the lab runs. `screens/main.screen` is the
 * entry by PATH — the runtime says "No entry file" without it — so that one is
 * renamed inside and left where it is. Everything else moves, and every
 * reference moves with it.
 */
export function renameThing(
  source: MultiFileSource,
  file: ProjectFile,
  name: string,
): {source: MultiFileSource; refusal?: Refusal} {
  const extension = extensionOf(file.name);
  const stem = fileStem(name);
  if (!stem) {
    return {source, refusal: 'A name needs a letter or a number in it.'};
  }
  // The game's own file keeps its name (`entryFileOf`).
  const at = `${source.folders[file.folderId]?.name}/${file.name}`;
  const entry = at === entryFileOf();
  const toFileName = entry ? file.name : `${stem}.${extension}`;

  const clash = Object.values(source.files).find(
    other =>
      other.id !== file.id &&
      other.folderId === file.folderId &&
      other.name === toFileName,
  );
  if (clash) {
    return {
      source,
      refusal: `There is already a file called ${toFileName} here.`,
    };
  }

  // A rule's NAME is itself a reference — to its traits, its members and the
  // worlds that use it — and carrying that is a transform of its own.
  const wasRule = file.name.endsWith('.rule');
  // Resolved, because a rule the learner has not edited holds a REFERENCE to
  // the library's and declares nothing of its own (rules/ruleReference).
  // Unresolved, `wasCalled` came back undefined for exactly those rules, the
  // rename below was skipped, and renaming an unedited rule left every
  // reference to it in the project pointing at the old name.
  const own = resolveRuleContents(file.contents ?? '');
  const wasCalled = declaredName(own);
  let next =
    wasRule && wasCalled && wasCalled !== name
      ? renameRuleInSource(source, wasCalled, name)
      : source;

  // The declaration itself, in the file being renamed. `renameRuleInSource`
  // rewrites a `define rule`'s NAME as it goes; this is what covers everything
  // else, a `define behavior` included.
  const current = next.files[file.id] ?? file;
  // …and resolved again: `renameRuleInSource` materializes the reference on
  // its way through, but it does not run when the declared name is already
  // the new one, and there would be nothing here to rewrite.
  const held = resolveRuleContents(current.contents ?? '');
  const named = renamed(held, name);
  // …and a screen's own key, which the Main Screen keeps its name in and
  // which one never renamed does not hold yet (`sceneEditor/screenProperties`).
  const contents = file.name.endsWith('.screen')
    ? writeScreenName(named, name)
    : named;

  next = {
    ...next,
    files: {...next.files, [file.id]: {...current, name: toFileName, contents}},
  };

  // An actor, a scene or a screen is named by its file's id, which a rename
  // leaves alone, so nothing that names it changes (`runtime/fileIds`). A
  // screen's own blocks are minted from its path, and live in its own file.
  const folder = source.folders[file.folderId]?.name;
  const byId =
    (folder === 'actors' && file.name.endsWith('.actor')) ||
    (folder === 'scenes' && file.name.endsWith('.scene')) ||
    (folder === 'screens' && file.name.endsWith('.screen'));
  if (toFileName !== file.name && byId) {
    const references = referencesOf(source, file, toFileName);
    if (references && file.name.endsWith('.screen')) {
      next = ownTypesRenamed(next, file.id, references);
    }
  } else if (toFileName !== file.name) {
    const references = referencesOf(source, file, toFileName);
    if (references) {
      next = renameReferences(next, references);
    }
  }
  return {source: next};
}

/** A screen's own block types, in its own file, minted from its new path. */
function ownTypesRenamed(
  source: MultiFileSource,
  fileId: string,
  {from, to}: {from: string; to: string},
): MultiFileSource {
  const file = source.files[fileId];
  const fromSlug = pathSlug(from);
  const toSlug = pathSlug(to);
  const contents = rewriteWorkspace(file.contents ?? '', {
    type(type) {
      const parts = MEMBER_TYPE.exec(type);
      return parts && parts[2] === fromSlug
        ? `${parts[1]}_${toSlug}_${parts[3]}`
        : type;
    },
    fields() {},
  });
  return contents === undefined
    ? source
    : {...source, files: {...source.files, [fileId]: {...file, contents}}};
}

/** What a file currently calls itself, for the rename to carry. */
function declaredName(contents: string): string | undefined {
  const trimmed = contents.trim();
  if (!trimmed.startsWith('{')) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(trimmed) as {name?: unknown};
    const root = namedRootOf(parsed);
    return (
      root?.fields?.NAME ??
      (typeof parsed.name === 'string' ? parsed.name : undefined)
    );
  } catch {
    return undefined;
  }
}
