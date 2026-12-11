// The game's gravity: the Gravity rule, held by the game. A starter level's
// game card lists it among the game's rules, with its strength.
//
// HELD WHENEVER THE PROJECT HAS THE RULE, however it came: given here, or
// brought by an actor's ability that falls or jumps. It cannot be taken away
// while an actor or another rule needs it, and taken away it is deleted, with
// what the game set it to; replaying it on a blank screen, as the game's
// other rules are taken away, cannot undo an import.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {authoredName} from '../../blockly/projectModules';
import {ruleDataOf} from '../../rules/ruleEdits';
import {isActorData} from '../actorData';

import {importRules} from './actorPatch';
import type {Enhancement} from './enhancements';
import {editScreen} from './screenPatch';

const RULE = 'Gravity';

/** The project's copies of the rule, by file id. */
const ruleFiles = (source: MultiFileSource): string[] =>
  Object.values(source.files)
    .filter(
      file =>
        file.name.endsWith('.rule') &&
        ruleDataOf(file.contents ?? '')?.name === RULE,
    )
    .map(file => file.id);

/**
 * The actors that need it, by name: those wearing one of its traits, or a
 * trait of a rule that uses it (the Hero, through Jumping).
 */
function needers(source: MultiFileSource): string[] {
  const rules = new Set([RULE]);
  for (const file of Object.values(source.files)) {
    if (file.name.endsWith('.rule')) {
      const rule = ruleDataOf(file.contents ?? '');
      if (rule?.uses?.includes(RULE)) {
        rules.add(rule.name);
      }
    }
  }
  const names: string[] = [];
  for (const file of Object.values(source.files)) {
    if (!file.name.endsWith('.actor')) {
      continue;
    }
    try {
      const data = JSON.parse(file.contents ?? '') as unknown;
      const wears = isActorData(data)
        ? (data.traits ?? []).some(trait => rules.has(trait.split('#')[0]))
        : false;
      if (wears) {
        names.push(
          authoredName(file.contents ?? '') ??
            file.name.replace(/\.actor$/, ''),
        );
      }
    } catch {
      // Not an actor document.
    }
  }
  return names.sort();
}

/** Names in a sentence: "Hero", "Hero and Wall", "Bat, Hero and Wall". */
const listed = (names: readonly string[]): string =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export const gameGravityEnhancement: Enhancement = {
  id: 'game-gravity',
  subject: 'game',
  name: 'Gravity',
  description:
    'Things that fall are pulled down, as hard as the game says. Every actor that falls or jumps needs it.',
  brings: ['Gravity'],
  applied: source => ruleFiles(source).length > 0,
  apply: source => importRules(source, [RULE]),
  requiredBy(source) {
    const names = needers(source);
    return names.length
      ? `${listed(names)} ${names.length === 1 ? 'needs' : 'need'} it`
      : undefined;
  },
  remove(source, target) {
    const gone = new Set(ruleFiles(source));
    const files = Object.fromEntries(
      Object.entries(source.files).filter(([id]) => !gone.has(id)),
    );
    return editScreen({...source, files}, target, screen =>
      screen.rules?.some(one => one.setter.startsWith(`world_set_${RULE}_`))
        ? {
            ...screen,
            rules: screen.rules.filter(
              one => !one.setter.startsWith(`world_set_${RULE}_`),
            ),
          }
        : screen,
    );
  },
};
