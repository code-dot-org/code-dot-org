// What a rule marks simple, and the words it gives a number: read from the
// project's rule, offered in a starter level's drawers and on its card.

import * as Blockly from 'blockly/core';
import {javascriptGenerator} from 'blockly/javascript';
import {describe, expect, it} from 'vitest';

import {importRules} from '../../actors/enhance/actorPatch';
import {EMPTY_APP_PROJECT} from '../../fixtures/scenarios';
import {projectFiles} from '../../runtime/projectFiles';
import {resolveSetting, settingSetter} from '../../sceneEditor/starterVerbs';
import {STARTER_BLOCKS, withSimpleBlocks} from '../../starterMode';
import {buildDomainPalette, simpleBlocksOf} from '../domainBlocks';
import {projectRuleMetas} from '../projectModules';

const SOURCE = importRules(EMPTY_APP_PROJECT, ['Gravity', 'Jumping']);
const RULES = projectRuleMetas(projectFiles(SOURCE));

const typeOf = (item: string | {type: string}) =>
  typeof item === 'string' ? item : item.type;

describe('a rule’s simple members', () => {
  it('are read from the project’s rule, words in order', () => {
    const gravity = RULES.find(rule => rule.name === 'Gravity')!;
    const scale = gravity.properties.find(p => p.name === 'gravity scale')!;
    expect(scale.simple).toBe(true);
    expect(scale.words).toEqual([
      ['slow', 0.5],
      ['medium', 1],
      ['fast', 2],
    ]);
    expect(gravity.events.find(e => e.name === 'starts falling')?.simple).toBe(
      true,
    );
    expect(
      gravity.properties.find(p => p.name === 'gravity scale')?.words?.length,
    ).toBe(3);
    expect(
      gravity.properties.find(p => p.name === 'direction of gravity')?.simple,
    ).toBeUndefined();
  });

  it('include every teleport event', () => {
    const teleport = projectRuleMetas(
      projectFiles(importRules(EMPTY_APP_PROJECT, ['Teleport'])),
    ).find(rule => rule.name === 'Teleport')!;
    expect(
      teleport.events.map(event => [event.name, event.simple]).sort(),
    ).toEqual([
      ['arrives', true],
      ['receives', true],
      ['sends', true],
      ['starts traveling', true],
    ]);
  });

  it('put places under Where and which actors under What', () => {
    const grid = projectRuleMetas(
      projectFiles(importRules(EMPTY_APP_PROJECT, ['Grid'])),
    );
    const simple = simpleBlocksOf(grid);
    const drawers = withSimpleBlocks(STARTER_BLOCKS, simple);
    const held = (name: string) =>
      drawers.find(drawer => drawer.name === name)!.blocks.map(typeOf);

    expect(held('Where')).toEqual([
      'world_move_to_place',
      'world_location_of',
      'world_vector_of',
      'world_step_from',
      'world_place_from',
      ...simple.where.map(typeOf),
    ]);
    expect(held('What')).toEqual(['world_actor_kind', 'world_actors_at']);
    for (const name of ['Do', 'Ask']) {
      const held = drawers.find(drawer => drawer.name === name)!.blocks;
      expect(held.map(typeOf)).not.toContain('world_location_of');
    }
  });

  it('are gathered by the drawer each belongs in', () => {
    const simple = simpleBlocksOf(RULES);
    expect(simple.when.map(typeOf)).toEqual(
      expect.arrayContaining([
        'world_on_Gravity_StartsFallingEvent',
        'world_on_Gravity_StopsFallingEvent',
        'world_on_Jumping_JumpsEvent',
      ]),
    );
    // Actions only.
    expect(simple.do.map(typeOf).sort()).toEqual([
      'world_do_Gravity_InvertGravityAction',
      'world_do_Jumping_MakeJumpAction',
    ]);
    expect(
      simple.change
        .map(typeOf)
        .filter(type => type.startsWith('world_set_'))
        .sort(),
    ).toEqual([
      'world_set_Gravity_AmountOfGravityProperty',
      'world_set_Gravity_GravityScaleProperty',
      'world_set_Jumping_JumpStrengthProperty',
      'world_set_Jumping_JumpsAllowedProperty',
    ]);
    expect(simple.ask.map(typeOf).sort()).toEqual([
      'world_query_Gravity_IsFallingQuery',
      'world_query_Gravity_IsOnTheGroundQuery',
      'world_query_Jumping_CanJumpQuery',
    ]);
    // A value is read where it is set: its getter follows its setter.
    const changes = simple.change.map(typeOf);
    expect(
      changes[changes.indexOf('world_set_Gravity_GravityScaleProperty') + 1],
    ).toBe('world_get_Gravity_GravityScaleProperty');
    // Machinery stays out, and `falling` is asked rather than got.
    expect(changes).not.toContain('world_get_Gravity_FallingProperty');
  });

  it('start their actor sockets on the subject, and a setting on its words', () => {
    const simple = simpleBlocksOf(RULES);
    const strength = simple.change.find(
      item => typeOf(item) === 'world_set_Jumping_JumpStrengthProperty',
    ) as {inputs: Record<string, {shadow: {type: string; fields?: object}}>};
    expect(strength.inputs.ACTOR.shadow.type).toBe('world_subject_actor');
    expect(strength.inputs.VALUE.shadow).toEqual({
      type: 'world_words_Jumping_JumpStrengthProperty',
      fields: {WORD: '5'},
    });
    const jump = simple.do.find(
      item => typeOf(item) === 'world_do_Jumping_MakeJumpAction',
    ) as {inputs: Record<string, {shadow: {type: string}}>};
    expect(jump.inputs.VALUE.shadow.type).toBe('world_subject_actor');
  });

  it('belong to a trait only while something wears it', () => {
    const rules = projectRuleMetas(
      projectFiles(importRules(EMPTY_APP_PROJECT, ['Stomping'])),
    );
    const none = simpleBlocksOf(rules, new Set());
    expect(none.when.map(typeOf)).not.toContain(
      'world_on_Stomping_StompsEvent',
    );
    expect(none.change).toEqual([]);

    const stomper = simpleBlocksOf(rules, new Set(['Stomping#StompsTrait']));
    expect(stomper.when.map(typeOf)).toContain('world_on_Stomping_StompsEvent');
    expect(stomper.when.map(typeOf)).not.toContain(
      'world_on_Stomping_IsStompedByEvent',
    );
    const changes = stomper.change.map(typeOf);
    expect(changes).toContain('world_set_Stomping_StompBounceProperty');
    expect(changes).not.toContain('world_set_Stomping_SpringinessProperty');
  });

  it('join a starter level’s drawers after their own, once each', () => {
    const drawers = withSimpleBlocks(STARTER_BLOCKS, simpleBlocksOf(RULES));
    const when = drawers.find(d => d.name === 'When')!.blocks.map(typeOf);
    expect(when).toContain('world_on_Jumping_JumpsEvent');
    expect(new Set(when).size).toBe(when.length);
    expect(drawers.find(d => d.name === 'Look')).toEqual(
      STARTER_BLOCKS.find(d => d.name === 'Look'),
    );
  });
});

describe('a number’s words', () => {
  it('are a block that reports the number its word stands for', () => {
    const palette = buildDomainPalette(RULES);
    const words = palette.blocks.find(
      block => block.type === 'world_words_Jumping_JumpStrengthProperty',
    );
    expect(words).toBeDefined();
    Blockly.common.defineBlocksWithJsonArray([words as never]);
    const workspace = new Blockly.Workspace();
    const block = workspace.newBlock(
      'world_words_Jumping_JumpStrengthProperty',
    );
    block.setFieldValue('6', 'WORD');
    javascriptGenerator.init(workspace);
    const generate = (
      words as unknown as {
        generator: {
          javascript: (
            block: Blockly.Block,
            generator: typeof javascriptGenerator,
          ) => [string, number];
        };
      }
    ).generator.javascript;
    expect(generate(block, javascriptGenerator)[0]).toBe('6');
    workspace.dispose();
  });

  it('are the card’s setting, with the property’s default', () => {
    const setting = {label: 'Jump', rule: 'Jumping', property: 'jump strength'};
    expect(resolveSetting(SOURCE, setting)).toEqual({
      label: 'Jump',
      setter: 'world_set_Jumping_JumpStrengthProperty',
      choices: [
        {name: 'low', value: 3.5},
        {name: 'medium', value: 5},
        {name: 'high', value: 6},
      ],
      unset: 5,
    });
    expect(settingSetter(setting)).toBe(
      'world_set_Jumping_JumpStrengthProperty',
    );
    expect(
      resolveSetting(EMPTY_APP_PROJECT, {...setting, rule: 'Nothing'}),
    ).toBeUndefined();
  });
});
