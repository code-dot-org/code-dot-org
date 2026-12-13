// Giving a kind the trait another kind expects (specs/EXPECTS_PLAN.md): by
// the ability that gives it, where one does, so the kind gets what the
// ability brings as well; else the bare trait and its rule.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {projectRuleMetas} from '../../blockly/projectModules';
import {memberValue} from '../../blockly/ruleRegistry';
import {projectFiles} from '../../runtime/projectFiles';
import {STARTER_VERBS} from '../../starterMode';
import {isActorData} from '../actorData';
import {STOCK_ACTORS, type StockActor} from '../stock';

import {actorAt, editActor, importRules} from './actorPatch';
import {
  ENHANCEMENTS,
  enhanceWith,
  type Enhancement,
  type EnhanceTarget,
} from './enhancements';
import {electTraits, wears} from './patch';

/**
 * The traits a kind's file lists. Not what those require: a draft made to
 * try an ability may name stock rules whose contents are not loaded.
 */
const listedBy = (source: MultiFileSource, target: EnhanceTarget): string[] =>
  actorAt(source, target)?.traits ?? [];

/**
 * The traits that expect another actor to wear `trait`, among the rules
 * the project holds. A kind given one of these would itself be waiting.
 */
const waitingOn = (source: MultiFileSource, trait: string): Set<string> =>
  new Set(
    projectRuleMetas(projectFiles(source))
      .flatMap(rule => rule.traits)
      .filter(one => one.expects?.includes(trait))
      .map(one => memberValue(one.ref)),
  );

/**
 * The ability that gives `target` the trait `trait` and the least else:
 * one asking nothing, offered to it as the project stands. The starter
 * card's come first, being the ones a learner there could have picked.
 */
export function abilityGiving(
  source: MultiFileSource,
  target: EnhanceTarget,
  trait: string,
): Enhancement | undefined {
  const starter = new Set(STARTER_VERBS.map(spec => spec.id));
  const before = listedBy(source, target);
  const waiting = waitingOn(source, trait);
  let best: {one: Enhancement; extra: number; starter: boolean} | undefined;
  for (const one of ENHANCEMENTS) {
    if (
      one.subject !== 'actor' ||
      one.asks ||
      one.applied(source, target) ||
      one.refuse?.(source, target) ||
      !(one.offered?.(source, target) ?? true)
    ) {
      continue;
    }
    const after = listedBy(
      enhanceWith(source, target, {picked: [one.id], answers: {}}),
      target,
    );
    // Not one that makes the target the thing waiting: Goes in the Bag
    // hands a bag to every collector, and is the Key's ability, not theirs.
    if (
      !after.includes(trait) ||
      after.some(worn => waiting.has(worn) && !before.includes(worn))
    ) {
      continue;
    }
    const candidate = {
      one,
      extra: after.length - before.length,
      starter: starter.has(one.id),
    };
    if (
      !best ||
      (candidate.starter && !best.starter) ||
      (candidate.starter === best.starter && candidate.extra < best.extra)
    ) {
      best = candidate;
    }
  }
  return best?.one;
}

/** The project with `target` wearing `trait`, by its ability if it has one. */
export function withExpected(
  source: MultiFileSource,
  target: EnhanceTarget,
  trait: string,
): MultiFileSource {
  if (wears(actorAt(source, target), trait)) {
    return source;
  }
  const ability = abilityGiving(source, target, trait);
  if (ability) {
    return enhanceWith(source, target, {picked: [ability.id], answers: {}});
  }
  const rule = trait.split('#')[0];
  return editActor(rule ? importRules(source, [rule]) : source, target, data =>
    electTraits(data, [trait]),
  );
}

const listedTraits = (contents: string): readonly string[] => {
  try {
    const data = JSON.parse(contents) as unknown;
    return isActorData(data) ? (data.traits ?? []) : [];
  } catch {
    return [];
  }
};

/**
 * The stock game actors that wear `trait` as they come: a Ladder for Can
 * Be Climbed. By the traits each file lists, since a stock rule's contents
 * may not be loaded to ask what those require.
 */
export const stockActorsWearing = (trait: string): StockActor[] =>
  STOCK_ACTORS.filter(
    actor =>
      actor.for === 'game' && listedTraits(actor.contents).includes(trait),
  );
