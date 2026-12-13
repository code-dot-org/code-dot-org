// What a kind of actor is waiting for: a trait it wears expects some OTHER
// kind to wear a trait of its own (`trait.expects`), and none does. A pad
// nothing can use, a coin nothing collects (specs/EXPECTS_PLAN.md).
//
// Counted over the kinds the project has, placed or not: a level is built
// before it is laid out, and every new actor would complain until then.

import {projectKindTraits} from './kindTraits';
import {projectRuleMetas} from './projectModules';
import {memberValue} from './ruleRegistry';

export interface UnmetExpectation {
  /** The kind that waits, by module path: `actors/pad`. */
  readonly kind: string;
  /** The trait it wears that expects, as `Rule#Trait`, and its name. */
  readonly trait: string;
  readonly traitName: string;
  /** The trait some other kind should wear, and its name. */
  readonly expects: string;
  readonly expectsName: string;
  /** What that other does for this one: "can collect this item". */
  readonly phrase: string;
  /** Which word asks for it: "Who can collect this item?". */
  readonly asks: 'Who' | 'What';
}

/**
 * "Uses Teleport Pads" as an ability: "use teleport pads". What a hint
 * with no phrase of its own is asked by.
 */
export const asAbility = (traitName: string): string =>
  traitName
    .toLowerCase()
    .replace(/^uses\b/, 'use')
    .replace(/^collects\b/, 'collect')
    .replace(/^climbs\b/, 'climb')
    .replace(/^carries\b/, 'carry')
    .replace(/^stomps\b/, 'stomp')
    .replace(/^deals\b/, 'deal')
    .replace(/^is\b/, 'be')
    .replace(/^can be\b/, 'be');

/** `Collection#CanBeCollectedTrait` spelled out, for a rule not in play. */
const spelled = (trait: string): string =>
  (trait.split('#').pop() ?? trait)
    .replace(/Trait$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2');

export function unmetExpectations(
  files: Readonly<Record<string, string>>,
): UnmetExpectation[] {
  const traits = projectRuleMetas({...files}).flatMap(rule => rule.traits);
  const nameOf = new Map(
    traits.map(trait => [memberValue(trait.ref), trait.name]),
  );
  const expectsOf = new Map(
    traits
      .filter(trait => trait.expects?.length)
      .map(trait => [memberValue(trait.ref), trait.expects!]),
  );
  const askedOf = new Map(
    traits.map(trait => [memberValue(trait.ref), trait.expectsAsked]),
  );
  if (expectsOf.size === 0) {
    return [];
  }
  // By path only: the table also keys each kind by its ref.
  const worn = Object.entries(projectKindTraits(files)).filter(([key]) =>
    Object.prototype.hasOwnProperty.call(files, `${key}.actor`),
  );
  const unmet: UnmetExpectation[] = [];
  for (const [kind, wears] of worn) {
    for (const trait of wears) {
      for (const expects of expectsOf.get(trait) ?? []) {
        const met = worn.some(
          ([other, theirs]) => other !== kind && theirs.includes(expects),
        );
        if (!met) {
          const expectsName = nameOf.get(expects) ?? spelled(expects);
          const asked = askedOf.get(trait)?.[expects];
          unmet.push({
            kind,
            trait,
            traitName: nameOf.get(trait) ?? spelled(trait),
            expects,
            expectsName,
            phrase: asked?.phrase ?? `can ${asAbility(expectsName)}`,
            asks: asked ? (asked.what ? 'What' : 'Who') : 'What',
          });
        }
      }
    }
  }
  return unmet;
}
