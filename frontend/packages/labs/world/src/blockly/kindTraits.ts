// The traits each kind of actor wears, worked out from the project's files:
// those its file lists, those they require in turn, and those of the kind it
// acts like. What an event's dropdowns read to offer only the kinds that can
// take part (specs/EVENT_TRAITS.md), and what the gamepad reads to know which
// buttons a game uses.

import {isActorData} from '../actors/actorData';
import {pathFor, refFor} from '../runtime/fileIds';

import {projectOwnMetas, projectRuleMetas} from './projectModules';
import {memberValue} from './ruleRegistry';

const listed = (contents: string | undefined): string[] => {
  try {
    const data = JSON.parse(contents ?? '') as unknown;
    return isActorData(data)
      ? (data.traits ?? []).filter(
          (trait): trait is string => typeof trait === 'string',
        )
      : [];
  } catch {
    return [];
  }
};

/**
 * Each actor kind's traits, as `Rule#Trait`, by the ref its options name
 * and by its module path, which is how an actor's own file is known.
 */
export function projectKindTraits(
  files: Readonly<Record<string, string>>,
): Record<string, string[]> {
  const requires = new Map(
    projectRuleMetas({...files}).flatMap(rule =>
      rule.traits.map(trait => [memberValue(trait.ref), trait.requires]),
    ),
  );
  const parentOf = new Map(
    projectOwnMetas({...files}).flatMap(meta =>
      meta.actsLike && meta.modulePath
        ? [[meta.modulePath, pathFor(files, meta.actsLike)] as const]
        : [],
    ),
  );
  const own = (path: string, seen: Set<string>): Set<string> => {
    const worn = new Set<string>();
    const visit = (value: string) => {
      if (!worn.has(value)) {
        worn.add(value);
        requires.get(value)?.forEach(visit);
      }
    };
    listed(files[`${path}.actor`]).forEach(visit);
    const parent = parentOf.get(path);
    if (parent && !seen.has(parent)) {
      seen.add(parent);
      own(parent, seen).forEach(value => worn.add(value));
    }
    return worn;
  };
  return Object.fromEntries(
    Object.keys(files)
      .filter(path => path.startsWith('actors/') && path.endsWith('.actor'))
      .map(path => path.replace(/\.actor$/, ''))
      .flatMap(path => {
        const worn = [...own(path, new Set([path]))].sort();
        return [
          [refFor(files, path), worn],
          [path, worn],
        ];
      }),
  );
}
