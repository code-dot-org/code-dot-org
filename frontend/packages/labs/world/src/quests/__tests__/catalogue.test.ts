// Every name a quest holds, looked up: a wrong one fails without a sound.

import {describe, expect, it} from 'vitest';

import {stockActorById} from '../../actors/stock';
import {callBlockType, eventBlockType} from '../../blockly/domainBlocks';
import {projectRuleMetas} from '../../blockly/projectModules';
import {memberValue} from '../../blockly/ruleRegistry';
import {stockEffect} from '../../effect/stock';
import {STOCK_RULES} from '../../rules/stock';
import {questPaying, QUESTS, questPayingEffect} from '../catalogue';
import {rewardPictures} from '../rewardWords';
import type {GameCondition, KindCondition, Quest} from '../types';

const RULES = projectRuleMetas(
  Object.fromEntries(
    STOCK_RULES.map(rule => [`rules/${rule.id}.rule`, rule.contents]),
  ),
);
const TRAITS = new Set(
  RULES.flatMap(rule => rule.traits.map(trait => memberValue(trait.ref))),
);
const RAN = new Set([
  'block world#add actor',
  'block world#remove actor',
  'block world#play effect',
  ...RULES.flatMap(rule => [
    ...rule.events.map(event => `event ${rule.id}#${event.id}`),
    // An action on a trait runs as the trait's, not the rule's.
    ...rule.actions.map(
      action => `block ${action.ownerTraitId ?? rule.id}#${action.id}`,
    ),
  ]),
]);
const BLOCKS = new Set(
  RULES.flatMap(rule => [
    ...rule.events.map(eventBlockType),
    ...rule.actions.map(callBlockType),
  ]),
);
/** Blocks that are not a rule's, which a quest may name. */
const BUILT_IN =
  /^(world_remove_actor|world_add_actor|world_play_effect(_then)?|controls_\w+)$/;

const traitsIn = (condition: KindCondition): string[] =>
  'wears' in condition
    ? [condition.wears]
    : 'all' in condition
      ? condition.all.flatMap(traitsIn)
      : 'any' in condition
        ? condition.any.flatMap(traitsIn)
        : 'not' in condition
          ? traitsIn(condition.not)
          : [];

const unlockNames = (
  condition: GameCondition,
): {traits: string[]; blocks: string[]} =>
  'kind' in condition
    ? {traits: traitsIn(condition.kind), blocks: []}
    : 'block' in condition
      ? {traits: [], blocks: [condition.block]}
      : ('all' in condition ? condition.all : condition.any)
          .map(unlockNames)
          .reduce(
            (sum, one) => ({
              traits: [...sum.traits, ...one.traits],
              blocks: [...sum.blocks, ...one.blocks],
            }),
            {traits: [], blocks: []},
          );

const blockExists = (type: string) => BLOCKS.has(type) || BUILT_IN.test(type);

describe.each(QUESTS.map(quest => [quest.id, quest] as [string, Quest]))(
  'the quest %s',
  (_id, quest) => {
    it('names traits, blocks and runs that exist', () => {
      const unlock = unlockNames(quest.unlock);
      for (const trait of [
        ...unlock.traits,
        ...Object.values(quest.roles).flatMap(traitsIn),
      ]) {
        expect(TRAITS.has(trait), trait).toBe(true);
      }
      unlock.blocks.forEach(type => expect(blockExists(type), type).toBe(true));
      for (const step of quest.steps) {
        if ('block' in step) {
          for (const type of [step.block.type].flat()) {
            expect(blockExists(type), type).toBe(true);
          }
          if (step.block.under) {
            expect(blockExists(step.block.under), step.block.under).toBe(true);
          }
        }
        if ('ran' in step) {
          const said = `${step.ran.what} ${step.ran.owner}#${step.ran.id}`;
          expect(RAN.has(said), said).toBe(true);
        }
      }
    });

    it('speaks only of its own roles, and says each step', () => {
      const roles = new Set(Object.keys(quest.roles));
      for (const step of quest.steps) {
        expect(step.says).not.toBe('');
        const named =
          'has' in step
            ? [step.has]
            : 'block' in step
              ? (step.block.names ?? [])
              : 'ran' in step
                ? (step.ran.on ?? []).filter(
                    (role): role is string => role !== null,
                  )
                : [];
        named.forEach(role => expect(roles.has(role), role).toBe(true));
      }
      expect(quest.title).not.toBe('');
      expect(quest.needs).not.toBe('');
    });

    it('pays in stock actors or effects that exist, and says how to use them', () => {
      expect(quest.reward.length).toBeGreaterThan(0);
      expect(quest.rewardSays).not.toBe('');
      for (const target of quest.reward) {
        expect(['actor', 'effect']).toContain(target.kind);
        if (target.kind === 'effect') {
          expect(stockEffect(target.id)?.fits, target.id).toBeDefined();
          expect(questPayingEffect(target.id)).toBe(quest);
        }
        if (target.kind === 'actor') {
          expect(stockActorById(target.id), target.id).toBeDefined();
          expect(questPaying(target.id)).toBe(quest);
        }
      }
    });

    it('does not end on a step that only reads the code', () => {
      const last = quest.steps[quest.steps.length - 1];
      // A scene's effect is not code, so it cannot be there and never run.
      expect('ran' in last || 'sceneEffect' in last).toBe(true);
    });
  },
);

it('has the stock rules to look names up in', () => {
  expect(TRAITS.has('Collection#CollectsTrait')).toBe(true);
  expect(RAN.has('event Collection#collects')).toBe(true);
  expect(BLOCKS.has('world_on_Collection_CollectsEvent')).toBe(true);
});

it('gives every quest its own id', () => {
  expect(new Set(QUESTS.map(quest => quest.id)).size).toBe(QUESTS.length);
});

describe('reward pictures', () => {
  it.each(QUESTS.map(quest => [quest.id, quest] as const))(
    'has one for each reward of %s',
    (_id, quest) => {
      const pictures = rewardPictures(quest.reward);
      expect(pictures).toHaveLength(quest.reward.length);
      for (const picture of pictures) {
        expect(picture.url).toMatch(/^data:image\//);
      }
    },
  );
});
