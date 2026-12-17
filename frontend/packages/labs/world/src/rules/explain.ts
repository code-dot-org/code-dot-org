// Where "How does it work?" opens: the rule, and the page in it, behind an
// ability on a simple-lab card or a block in the learner's code
// (specs/HOW_IT_WORKS.md).

import type {MultiFileSource} from '@code-dot-org/core/api';

import type {EnhanceTarget} from '../actors/enhance/enhancements';
import {projectKindTraits} from '../blockly/kindTraits';
import {projectRuleMetas} from '../blockly/projectModules';
import {designedName, pascal, type RuleMeta} from '../blockly/ruleMeta';
import {memberValue, pathSlug} from '../blockly/ruleRegistry';
import {MEMBER_TYPE} from '../files/renameThing';
import type {ScriptStep} from '../layout/trail';
import {projectFiles} from '../runtime/projectFiles';
import {withoutStarterVerb} from '../sceneEditor/starterVerbs';
import {STARTER_VERBS} from '../starterMode';

import {ruleDataOf} from './ruleEdits';
import {allMembers} from './ruleMembers';

/** A rule file, by module path, and the page to open in it (none: the rule's own). */
export interface Explained {
  rulePath: string;
  script: ScriptStep | null;
}

const traitPage = (meta: RuleMeta, value: string): Explained | undefined => {
  const trait = meta.traits.find(one => memberValue(one.ref) === value);
  return trait && meta.modulePath
    ? {rulePath: meta.modulePath, script: {kind: 'trait', id: trait.name}}
    : undefined;
};

/**
 * What an ability the target holds is made of: the traits it gives, read by
 * taking it off a copy and seeing what goes, or for the game's own abilities
 * the rules. A trait another of its traits requires is not the one to open.
 */
export function explainAbility(
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
): Explained | undefined {
  const files = projectFiles(source);
  const without = projectFiles(withoutStarterVerb(source, target, id));
  const metas = projectRuleMetas(files);
  if (target.kind === 'actor') {
    const had = projectKindTraits(files)[target.path] ?? [];
    const left = new Set(projectKindTraits(without)[target.path] ?? []);
    const given = had.filter(value => !left.has(value));
    const required = new Set(
      metas.flatMap(meta =>
        meta.traits
          .filter(trait => given.includes(memberValue(trait.ref)))
          .flatMap(trait => trait.requires),
      ),
    );
    // The trait the ability is named after, as "Uses teleport pads" is
    // Uses Teleport Pads; else one the others build on.
    const said = STARTER_VERBS.find(verb => verb.id === id)?.sentence;
    const named = given.find(value =>
      metas.some(meta =>
        meta.traits.some(
          trait =>
            memberValue(trait.ref) === value &&
            trait.name.toLowerCase() === said?.toLowerCase(),
        ),
      ),
    );
    const first =
      named ?? given.find(value => !required.has(value)) ?? given[0];
    for (const meta of first ? metas : []) {
      const page = traitPage(meta, first);
      if (page) {
        return page;
      }
    }
  }
  const gone = Object.keys(files).filter(
    path => path.startsWith('rules/') && !(path in without),
  );
  return gone.length
    ? {rulePath: gone[0].replace(/\.rule$/, ''), script: null}
    : undefined;
}

const SUFFIX: Readonly<Record<string, string>> = {
  event: 'Event',
  block: 'Action',
};

/**
 * The rule page a block in the learner's code comes from: an event or a
 * block's own page, a property's trait, or the rule. Undefined for a block
 * the language itself gives, which no rule declares.
 */
export function explainBlock(
  source: MultiFileSource,
  type: string,
): Explained | undefined {
  const match = MEMBER_TYPE.exec(type);
  if (!match) {
    return undefined;
  }
  const [, , slug, exportName] = match;
  const files = projectFiles(source);
  const meta = projectRuleMetas(files).find(
    one =>
      one.modulePath &&
      (pathSlug(one.modulePath) === slug ||
        pascal(one.name ?? '') === slug ||
        one.ref?.ruleName === slug),
  );
  if (!meta?.modulePath) {
    return undefined;
  }
  const rulePath = meta.modulePath;
  const data = ruleDataOf(files[`${rulePath}.rule`] ?? '');
  const member = data
    ? allMembers(data).find(({member: one}) => {
        const name = designedName(one.parts);
        return (
          name &&
          [SUFFIX[one.kind], 'Query'].some(
            suffix => `${pascal(name)}${suffix}` === exportName,
          )
        );
      })
    : undefined;
  if (member) {
    return {
      rulePath,
      script: {
        kind: 'member',
        id: member.member.id,
        ...(member.owner ? {trait: member.owner} : {}),
      },
    };
  }
  const property = meta.properties.find(
    one => one.ref.exportName === exportName,
  );
  const owner = property?.ownerTraitId;
  const trait = owner
    ? meta.traits.find(one => one.id === owner || one.name === owner)
    : undefined;
  return {
    rulePath,
    script: trait ? {kind: 'trait', id: trait.name} : null,
  };
}

const asked = new WeakMap<MultiFileSource, Map<string, Explained | null>>();

/** `explainAbility`, worked out once for each version of the project. */
export function explainAbilityOnce(
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
): Explained | undefined {
  let known = asked.get(source);
  if (!known) {
    known = new Map();
    asked.set(source, known);
  }
  const key = `${target.kind} ${target.path} ${id}`;
  if (!known.has(key)) {
    known.set(key, explainAbility(source, target, id) ?? null);
  }
  return known.get(key) ?? undefined;
}

const blocks = new WeakMap<MultiFileSource, Map<string, Explained | null>>();

/** `explainBlock`, worked out once for each version of the project. */
export function explainBlockOnce(
  source: MultiFileSource,
  type: string,
): Explained | undefined {
  let known = blocks.get(source);
  if (!known) {
    known = new Map();
    blocks.set(source, known);
  }
  if (!known.has(type)) {
    known.set(type, explainBlock(source, type) ?? null);
  }
  return known.get(type) ?? undefined;
}
