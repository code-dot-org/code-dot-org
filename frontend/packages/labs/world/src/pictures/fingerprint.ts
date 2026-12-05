// What a picture was drawn from, said short enough to keep beside it
// (specs/THUMBNAIL_CACHE_PLAN.md, "What a fingerprint covers").

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorDataOf} from '../actors/actorData';
import {heldRules} from '../rules/removeRule';
import {filePath, pathAt, refAt} from '../runtime/projectFiles';

import {isPicture} from './pictureFiles';

/** Two 32-bit FNV-1a hashes of `text`, as hex: short, and stable. */
export function hashText(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x5bd1e995);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return hex(a) + hex(b);
}

/** The images whose names the text says, by name and address. */
const imagesNamedIn = (source: MultiFileSource, text: string): string =>
  Object.values(source.files)
    .filter(file => file.url && !isPicture(file))
    .filter(file => text.includes(file.name))
    .map(file => `${file.name}=${file.url}`)
    .sort()
    .join('\n');

/** The rule a trait reference names, `Gravity#Falls` → `Gravity`. */
const ruleOfTrait = (trait: string): string | undefined => {
  const hash = trait.indexOf('#');
  return hash > 0 ? trait.slice(0, hash) : undefined;
};

const heldRuleFiles = new WeakMap<MultiFileSource, Map<string, string>>();

/** The project's rule files, by the name a trait reference uses. */
function ruleFilesByName(source: MultiFileSource): Map<string, string> {
  let byName = heldRuleFiles.get(source);
  if (!byName) {
    byName = new Map(heldRules(source).map(rule => [rule.name, rule.fileId]));
    heldRuleFiles.set(source, byName);
  }
  return byName;
}

/** The contents of the project rules whose traits these actors elect. */
function rulesElectedIn(source: MultiFileSource, actors: string[]): string {
  const byName = ruleFilesByName(source);
  const names = new Set(
    actors.flatMap(contents =>
      (actorDataOf(contents)?.traits ?? []).flatMap(
        trait => ruleOfTrait(trait) ?? [],
      ),
    ),
  );
  return [...names]
    .sort()
    .flatMap(name => {
      const id = byName.get(name);
      return id ? [source.files[id]?.contents ?? ''] : [];
    })
    .join('\n');
}

/**
 * An actor's: its file, the files it acts like, the project rules whose
 * traits they elect, and the images they name.
 */
function actorFingerprint(
  source: MultiFileSource,
  fileId: string,
  seen: Set<string>,
): string {
  const parts: string[] = [];
  for (let at: string | undefined = fileId; at && !seen.has(at); ) {
    seen.add(at);
    const contents: string = source.files[at]?.contents ?? '';
    parts.push(contents);
    const parent: string | undefined = actorDataOf(contents)?.actsLike;
    at = parent
      ? source.files[parent]
        ? parent
        : refAt(source, pathAt(source, parent))
      : undefined;
  }
  const text = `${parts.join('\n')}\n${rulesElectedIn(source, parts)}`;
  return hashText(`${text}\n${imagesNamedIn(source, text)}`);
}

/** A place's: its file, and the fingerprints of the kinds it places. */
function placeFingerprint(source: MultiFileSource, fileId: string): string {
  const contents = source.files[fileId]?.contents ?? '';
  let kinds: string[] = [];
  try {
    const actors = (JSON.parse(contents) as {actors?: Array<{type?: string}>})
      .actors;
    kinds = [
      ...new Set(
        (actors ?? []).flatMap(actor =>
          typeof actor.type === 'string' ? [actor.type] : [],
        ),
      ),
    ].sort();
  } catch {
    // Mid-edit: the contents alone.
  }
  const placed = kinds
    .map(kind => {
      const id = source.files[kind] ? kind : refAt(source, kind);
      return source.files[id]
        ? `${kind}:${actorFingerprint(source, id, new Set())}`
        : kind;
    })
    .join('\n');
  return hashText(`${contents}\n${placed}`);
}

/** The fingerprint of what the file `fileId`'s picture is drawn from. */
export function fingerprintOf(source: MultiFileSource, fileId: string): string {
  const path = filePath(source, fileId) ?? '';
  return path.endsWith('.actor')
    ? actorFingerprint(source, fileId, new Set())
    : placeFingerprint(source, fileId);
}
