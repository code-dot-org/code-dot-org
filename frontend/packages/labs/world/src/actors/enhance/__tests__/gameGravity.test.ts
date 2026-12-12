// The game's gravity: held whenever the project has the rule, kept while
// anything needs it, and its strength the game's own setting.

import {describe, expect, it} from 'vitest';

import {COLLECTOR_SOURCE} from '../../../fixtures/collector';
import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {ruleDataOf} from '../../../rules/ruleEdits';
import {
  starterVerbsFor,
  withoutStarterVerb,
  withStarterVerb,
  withStarterVerbSet,
} from '../../../sceneEditor/starterVerbs';
import {screenAt} from '../screenPatch';

const GAME = {kind: 'game' as const, path: 'screens/main', name: 'The game'};
const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const STRENGTH = 'world_set_Gravity_AmountOfGravityProperty';

const gravityOf = (source: typeof EMPTY_APP_PROJECT) =>
  starterVerbsFor(source, GAME).find(verb => verb.id === 'game-gravity');
const hasRule = (source: typeof EMPTY_APP_PROJECT) =>
  Object.values(source.files).some(
    file => ruleDataOf(file.contents ?? '')?.name === 'Gravity',
  );

describe('the game’s gravity', () => {
  it('is offered, and given brings the rule', () => {
    expect(gravityOf(EMPTY_APP_PROJECT)?.has).toBe(false);
    const given = withStarterVerb(EMPTY_APP_PROJECT, GAME, 'game-gravity');
    expect(hasRule(given)).toBe(true);
    expect(gravityOf(given)?.has).toBe(true);
  });

  it('is held when an actor’s ability brought the rule', () => {
    const falls = withStarterVerb(COLLECTOR_SOURCE, HERO, 'falls');
    const gravity = gravityOf(falls)!;
    expect(gravity.has).toBe(true);
    expect(gravity.required).toMatch(/needs? it$/);
  });

  it('stays while anything needs it', () => {
    const falls = withStarterVerb(COLLECTOR_SOURCE, HERO, 'falls');
    expect(withoutStarterVerb(falls, GAME, 'game-gravity')).toBe(falls);
  });

  it('is taken away, rule and setting, when nothing needs it', () => {
    let source = withStarterVerb(EMPTY_APP_PROJECT, GAME, 'game-gravity');
    source = withStarterVerbSet(source, GAME, STRENGTH, 18);
    const taken = withoutStarterVerb(source, GAME, 'game-gravity');
    expect(hasRule(taken)).toBe(false);
    expect(screenAt(taken, GAME)?.rules ?? []).toEqual([]);
  });

  it('keeps its strength on the Main Screen, by its words', () => {
    let source = withStarterVerb(EMPTY_APP_PROJECT, GAME, 'game-gravity');
    expect(gravityOf(source)?.set?.[STRENGTH]).toBe(9);
    expect(gravityOf(source)?.settings?.[0].choices.map(c => c.name)).toEqual([
      'weak',
      'normal',
      'strong',
    ]);
    source = withStarterVerbSet(source, GAME, STRENGTH, 18);
    expect(screenAt(source, GAME)?.rules).toEqual([
      {setter: STRENGTH, type: 'number', value: '18'},
    ]);
    expect(gravityOf(source)?.set?.[STRENGTH]).toBe(18);
  });
});
