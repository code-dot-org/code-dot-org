// Where an actor is used, for the Actor Palette's Delete to say before it
// acts, and the placements that go with it (specs/SHELL_PLAN.md, step 2).
//
// The same two kinds of reference a rename carries (`renameThing`): a
// placement in a scene or screen, which names the actor by module path, and a
// block in some code, which names it by path in a field or by the slug minted
// from that path in its type.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {enhancementsFor} from '../actors/enhance/enhancements';
import {hasEnhancement} from '../actors/enhance/unenhance';
import {pathSlug} from '../blockly/domainBlocks';
import {authoredName} from '../blockly/projectModules';
import {rewriteWorkspace, WORKSPACE_FILE} from '../blockly/rewriteWorkspaces';
import {resolveRuleContents} from '../rules/ruleReference';
import {filePath, refAt} from '../runtime/projectFiles';
import {withoutStarterVerb} from '../sceneEditor/starterVerbs';

import {MEMBER_TYPE, SAYS_WORDS} from './renameThing';

/** A file a scene's placements are kept in. */
const PLACES = /\.(scene|screen)$/;

interface Placing {
  actors?: Array<{type?: string}>;
}

const parsePlaces = (contents: string | undefined): Placing | undefined => {
  try {
    const parsed = JSON.parse(contents ?? '') as Placing;
    return parsed && typeof parsed === 'object' ? parsed : undefined;
  } catch {
    return undefined;
  }
};

export interface ActorUses {
  /** The scenes and screens that place it, by file id. */
  placedIn: string[];
  /** The other files whose code names it, by file id. */
  namedIn: string[];
}

/** Where the actor at module path `path` (`actors/player`) is used. */
export function actorUses(source: MultiFileSource, path: string): ActorUses {
  // What the project calls it: its file's id (`runtime/fileIds`).
  const ref = refAt(source, path);
  const slug = pathSlug(ref);
  const placedIn: string[] = [];
  const namedIn: string[] = [];
  for (const [id, file] of Object.entries(source.files)) {
    if (
      PLACES.test(file.name) &&
      parsePlaces(file.contents)?.actors?.some(actor => actor.type === ref)
    ) {
      placedIn.push(id);
    }
    if (!WORKSPACE_FILE.test(file.name) || id === ref) {
      continue;
    }
    let names = false;
    // The rename's walk, asked without rewriting: it reports, and the
    // contents it would write are thrown away.
    rewriteWorkspace(resolveRuleContents(file.contents ?? ''), {
      type(type) {
        names ||= MEMBER_TYPE.exec(type)?.[2] === slug;
        return type;
      },
      fields(fields, blockType) {
        if (!blockType || !SAYS_WORDS.has(blockType)) {
          names ||= Object.values(fields).includes(ref);
        }
      },
    });
    if (names) {
      namedIn.push(id);
    }
  }
  return {placedIn, namedIn};
}

/**
 * The project with every placement of `path` taken off its scenes and
 * screens: a placement of an actor the project no longer holds places
 * nothing, and the scene editor would draw it as a hole.
 */
export function withoutPlacementsOf(
  source: MultiFileSource,
  path: string,
): MultiFileSource {
  const ref = refAt(source, path);
  const files = {...source.files};
  let changed = false;
  for (const [id, file] of Object.entries(source.files)) {
    if (!PLACES.test(file.name)) {
      continue;
    }
    const doc = parsePlaces(file.contents);
    if (!doc?.actors?.some(actor => actor.type === ref)) {
      continue;
    }
    doc.actors = doc.actors.filter(actor => actor.type !== ref);
    files[id] = {...file, contents: JSON.stringify(doc, null, 2)};
    changed = true;
  }
  return changed ? {...source, files} : source;
}

/** One ability another actor was told this actor for: "Bat chases it". */
export interface AbilityNaming {
  path: string;
  id: string;
  /** "Bat (Chases somebody)", for the question Delete asks. */
  said: string;
}

/** The abilities of other actors that were told `path` as their answer. */
export function abilitiesNaming(
  source: MultiFileSource,
  path: string,
): AbilityNaming[] {
  const answers = [path, refAt(source, path)];
  return Object.keys(source.files).flatMap(id => {
    const other = filePath(source, id);
    if (!other?.endsWith('.actor') || other === `${path}.actor`) {
      return [];
    }
    const target = {
      kind: 'actor' as const,
      path: other.replace(/\.actor$/, ''),
      name: '',
    };
    const name =
      authoredName(source.files[id].contents ?? '') ??
      target.path.split('/').pop() ??
      '';
    return enhancementsFor(target).flatMap(one =>
      one.asks &&
      hasEnhancement(source, target, one) &&
      answers.some(answer => {
        try {
          return one.applied(source, target, answer);
        } catch {
          return false;
        }
      })
        ? [{path: target.path, id: one.id, said: `${name} (${one.name})`}]
        : [],
    );
  });
}

/** The project with those abilities taken off, and what they set with them. */
export const withoutAbilitiesNaming = (
  source: MultiFileSource,
  path: string,
): MultiFileSource =>
  abilitiesNaming(source, path).reduce(
    (now, {path: other, id}) =>
      withoutStarterVerb(now, {kind: 'actor', path: other, name: ''}, id),
    source,
  );
