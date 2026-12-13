// The world's window, over the rules a real project holds
// (specs/WORLD_RULE_FIELDS_PLAN.md).
//
// The pure surgery is tested with a world written by hand
// (`worldProperties.test`); this is the other half — that the properties
// offered are the ones the rules actually declare, and that a value typed
// into one lands in the Main Screen's data, which compiles to the row the
// engine reads (specs/SCREEN_SCENE_PLAN.md).

import {describe, expect, it} from 'vitest';

import {DEFAULT_PROJECT} from '../../constants';
import {WORLD_SCENARIOS} from '../../fixtures/scenarios';
import type {RuleData} from '../../rules/ruleData';
import {projectFiles} from '../../runtime/projectFiles';
import {readScreenHeader, writeScreenRuleValue} from '../screenProperties';
import {cameraTraitChoices, worldRuleProperties} from '../worldRuleProperties';

const files = projectFiles(DEFAULT_PROJECT.source);
const offered = worldRuleProperties(files);
const world = files['screens/main.screen'];
const header = (contents: string) => readScreenHeader(contents, offered)!;
const named = (contents: string, name: string) =>
  header(contents).properties.find(property => property.name === name);

describe('what the world’s window offers', () => {
  it('is every world-scoped property of every rule the project holds', () => {
    expect(
      offered.map(property => `${property.rule}: ${property.name}`),
    ).toEqual([
      'Gravity: direction of gravity',
      'Gravity: amount of gravity',
      // The game's one key for doing something where you stand.
      'Input: action key',
      // …and the one for jumping.
      'Input: jump key',
      // …and whether the game shows it over what it would act on.
      'Input: shows button prompts',
      'Solid Bodies: grip strength',
      'Scoring: score',
      'Scoring: target score',
    ]);
  });

  it('leaves out the ones a rule works out for itself', () => {
    // Scoring's `won` is the score against the target, and Collisions works
    // out its own biggest reach from what is in the world: a starting value
    // for either would be a number nothing reads.
    for (const name of ['won', 'biggest reach']) {
      expect(
        offered.some(property => property.name === name),
        name,
      ).toBe(false);
    }
  });

  it('names each by the block that sets it', () => {
    expect(
      offered.find(property => property.name === 'target score')!.setter,
    ).toBe('world_set_Scoring_TargetScoreProperty');
  });
});

describe('the starter’s world, through the window', () => {
  it('shows the target score the starter sets in a block', () => {
    // `constants.ts` sets it to 30 in the Main Screen's rule settings,
    // which is what the field reads.
    expect(named(world, 'target score')).toMatchObject({
      value: '30',
      rule: 'Scoring',
    });
  });

  it('shows a rule’s own value where the world says nothing', () => {
    expect(named(world, 'amount of gravity')).toMatchObject({value: '9'});
  });

  it('shows a vector as two numbers and a comma, and writes one back', () => {
    // Gravity's direction is `{x: 0, y: 1}` in the rule; `String` of that
    // is "[object Object]", which is what the window showed once.
    const direction = named(world, 'direction of gravity')!;
    expect(direction).toMatchObject({
      type: 'vector',
      rule: 'Gravity',
      value: '0,1',
    });
    const turned = writeScreenRuleValue(
      world,
      offered.find(each => each.setter === direction.setter)!,
      '0,-1',
    );
    expect(named(turned, 'direction of gravity')!.value).toBe('0,-1');
    expect(turned).toContain('"value": "0,-1"');
  });

  it('shows the world’s own properties first, then the rules’', () => {
    const {properties} = header(world);
    const first = properties.findIndex(property => property.setter);
    expect(first).toBeGreaterThan(-1);
    expect(properties.slice(0, first).every(p => !p.setter)).toBe(true);
    expect(properties.slice(first).every(p => p.setter)).toBe(true);
  });

  it('writes a typed value into the setting the starter already has', () => {
    const target = offered.find(property => property.name === 'target score')!;
    const written = writeScreenRuleValue(world, target, '45');
    expect(named(written, 'target score')!.value).toBe('45');
    expect(written.split(target.setter)).toHaveLength(2);
  });

  it('adds a setting for a rule value the screen had said nothing about', () => {
    const gravity = offered.find(
      property => property.name === 'amount of gravity',
    )!;
    expect(world).not.toContain(gravity.setter);
    const written = writeScreenRuleValue(world, gravity, '3');
    expect(written).toContain(gravity.setter);
    expect(named(written, 'amount of gravity')!.value).toBe('3');
  });
});

describe('the traits a camera may elect', () => {
  const flappy = projectFiles(WORLD_SCENARIOS.flappy.source);
  const choices = cameraTraitChoices(flappy);
  const choice = (name: string) => choices.find(each => each.name === name)!;

  it('say what each is for, from its own `define trait`', () => {
    // The tooltip on a camera's checkbox: a name like "Aimed" says little.
    expect(choice('Follows').description).toBe(
      'Keeps an actor in view as it moves about.',
    );
    expect(choice('Confined to the Scene').description).toBe(
      'Never shows past the edge of the scene.',
    );
  });

  it('fall back to the rule’s sentence in the library for one that says nothing', () => {
    // A project's copy of a rule written before traits had descriptions.
    const ruleFile = Object.keys(flappy).find(path =>
      path.endsWith('cameraFollow.rule'),
    )!;
    const rule = JSON.parse(flappy[ruleFile]) as RuleData;
    const old = {
      ...flappy,
      [ruleFile]: JSON.stringify({
        ...rule,
        traits: rule.traits?.map(trait => ({...trait, description: undefined})),
      }),
    };
    expect(
      cameraTraitChoices(old).find(each => each.name === 'Follows')
        ?.description,
    ).toMatch(/^Points a camera at an actor/);
  });
});
