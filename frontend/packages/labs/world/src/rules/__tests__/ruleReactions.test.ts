// A trait's reactions on a page of their own (specs/RULE_EDITOR_PLAN.md,
// "Reactions").

import {describe, expect, it} from 'vitest';

import {buildDomainPalette} from '../../blockly/domainBlocks';
import {eventChoicesIn} from '../../blockly/eventChoices';
import {parseRuleMeta} from '../../blockly/ruleMeta';
import type {RuleData} from '../ruleData';
import {
  addReaction,
  reactionAtOf,
  reactionDocument,
  reactionId,
  reactionsOf,
  removeReaction,
  setReactionHat,
  withReactionDocument,
} from '../ruleReactions';
import {collectRule, inventoryRule} from '../stock/all';

const PRINT = {type: 'world_print'};

const bag = (): RuleData => ({
  type: 'rule',
  name: 'Bag',
  ability: 'Carries',
  traits: [
    {
      name: 'Carries',
      reactions: [
        {
          type: 'world_on_Collection_CollectsEvent',
          fields: {WHO: 'x'},
          next: {block: PRINT},
        },
      ],
    },
    {name: 'Shows'},
  ],
  variables: [{id: 'v1', name: 'left', type: 'Number'}],
});

describe('a reaction', () => {
  it('is found by its trait and its place', () => {
    const place = {trait: 'Carries', at: 0};
    expect(reactionAtOf(bag(), reactionId(place))).toEqual(place);
    expect(reactionAtOf(bag(), 'Carries#1')).toBeUndefined();
    expect(reactionAtOf(bag(), '#0')).toBeUndefined();
    expect(reactionAtOf(bag(), 'Shows#0')).toBeUndefined();
  });

  it('is added at the end, and removed with its list when last', () => {
    const made = addReaction(bag(), 'Shows', 'world_on_x');
    expect(made.place).toEqual({trait: 'Shows', at: 0});
    expect(reactionsOf(made.data, 'Shows')).toEqual([{type: 'world_on_x'}]);
    const gone = removeReaction(made.data, made.place);
    expect(gone.traits?.[1]).toEqual({name: 'Shows'});
  });

  it('keeps what it does when it answers another event', () => {
    const place = {trait: 'Carries', at: 0};
    const moved = setReactionHat(bag(), place, 'world_on_y');
    expect(reactionsOf(moved, 'Carries')).toEqual([
      {type: 'world_on_y', next: {block: PRINT}},
    ]);
    expect(
      setReactionHat(bag(), place, bag().traits![0].reactions![0].type!),
    ).toEqual(bag());
  });

  it('is written on a page as its hat, and read back from it', () => {
    const place = {trait: 'Carries', at: 0};
    const page = JSON.parse(reactionDocument(bag(), place));
    expect(page.blocks.blocks).toHaveLength(1);
    expect(page.blocks.blocks[0]).toMatchObject({
      type: 'world_on_Collection_CollectsEvent',
      x: 20,
      y: 20,
    });
    expect(page.variables).toEqual(bag().variables);

    page.blocks.blocks[0].next = {block: {type: 'world_stop'}};
    const saved = withReactionDocument(bag(), place, JSON.stringify(page));
    expect(reactionsOf(saved, 'Carries')[0]).toEqual({
      type: 'world_on_Collection_CollectsEvent',
      fields: {WHO: 'x'},
      next: {block: {type: 'world_stop'}},
    });
  });

  it('is kept when its page holds no hat', () => {
    const place = {trait: 'Carries', at: 0};
    const empty = JSON.stringify({blocks: {blocks: [PRINT]}});
    expect(withReactionDocument(bag(), place, empty)).toEqual(bag());
  });

  it('may answer what an actor’s file may, another rule’s events with it', () => {
    const rules = [
      parseRuleMeta('rules/collect', collectRule)!,
      parseRuleMeta('rules/inventory', inventoryRule)!,
    ];
    const palette = buildDomainPalette(rules, {
      ownRuleModule: 'rules/inventory',
      fileKind: 'actor',
    });
    const types = eventChoicesIn(palette.toolbox, palette.blocks).map(
      one => one.type,
    );
    expect(types).toContain('world_on_Collection_CollectsEvent');
    expect(types).toContain('world_on_Inventory_UsesAThingEvent');
    expect(types).not.toContain('world_on_scene_starts');
  });
});
