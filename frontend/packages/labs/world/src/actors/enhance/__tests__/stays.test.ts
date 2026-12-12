// Staying inside the scene: the Boundaries rule's traits, as rows.

import {describe, expect, it} from 'vitest';

import {COLLECTOR_SOURCE} from '../../../fixtures/collector';
import {ruleDataOf} from '../../../rules/ruleEdits';
import {
  starterVerbsFor,
  withoutStarterVerb,
  withStarterVerb,
} from '../../../sceneEditor/starterVerbs';
import {actorAt} from '../actorPatch';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const ACROSS = 'Boundaries#StaysAcrossTrait';
const DOWN = 'Boundaries#StaysDownTrait';

const traits = (source: typeof COLLECTOR_SOURCE) =>
  actorAt(source, HERO)?.traits ?? [];

describe('staying inside the scene', () => {
  it('is offered on an actor’s card, both ways and across only', () => {
    const ids = starterVerbsFor(COLLECTOR_SOURCE, HERO).map(verb => verb.id);
    expect(ids).toEqual(
      expect.arrayContaining(['stays-inside', 'stays-across']),
    );
  });

  it('stops it at every edge, and brings the rule', () => {
    const inside = withStarterVerb(COLLECTOR_SOURCE, HERO, 'stays-inside');
    expect(traits(inside)).toEqual(expect.arrayContaining([ACROSS, DOWN]));
    expect(
      Object.values(inside.files).some(
        file => ruleDataOf(file.contents ?? '')?.name === 'Boundaries',
      ),
    ).toBe(true);
    expect(
      traits(withoutStarterVerb(inside, HERO, 'stays-inside')),
    ).not.toContain(ACROSS);
  });

  it('stops it at the sides alone, so it can still fall', () => {
    const sides = withStarterVerb(COLLECTOR_SOURCE, HERO, 'stays-across');
    expect(traits(sides)).toContain(ACROSS);
    expect(traits(sides)).not.toContain(DOWN);
  });

  it('is one choice: giving one replaces the other', () => {
    const inside = withStarterVerb(COLLECTOR_SOURCE, HERO, 'stays-inside');
    const held = (source: typeof inside) =>
      starterVerbsFor(source, HERO)
        .filter(verb => verb.has)
        .map(verb => verb.id);
    expect(held(inside)).toContain('stays-inside');
    expect(held(inside)).not.toContain('stays-across');
    const sides = withStarterVerb(inside, HERO, 'stays-across');
    expect(traits(sides)).not.toContain(DOWN);
    expect(held(sides)).toContain('stays-across');
    expect(held(sides)).not.toContain('stays-inside');
  });
});
