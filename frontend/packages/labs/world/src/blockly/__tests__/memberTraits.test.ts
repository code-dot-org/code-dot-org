// A rule's block offers only the kinds that can take part in it, starts on
// the event's actor that can, and says so when it names one that cannot
// (specs/EVENT_TRAITS.md, "Blocks").

import {afterEach, describe, expect, it} from 'vitest';

import {inventoryRule} from '../../rules/stock/inventory';
import {jumpRule} from '../../rules/stock/jump';
import {registerKindFilter} from '../actorAbout';
import {registerSubjectTrait} from '../eventSubject';
import {registerFilterTrait} from '../extensions/eventTraits';
import {
  memberTraitProblem,
  registerMemberArg,
  registerMemberSubject,
  subjectKindOptions,
  subjectWearing,
} from '../memberTraits';
import {setKindNames, setKindTraits, setProjectActors} from '../moduleOptions';
import {parseRuleMeta} from '../ruleMeta';

const CARRIES = 'Inventory#CarriesTrait';
const CARRIED = 'Inventory#CanBeCarriedTrait';
const COLLECTS = 'Collection#CollectsTrait';

const SPENDS = 'world_do_test_spends';
const HAT = 'world_on_test_touches';

const project = () => {
  setProjectActors([
    ['Hero', 'actors/hero'],
    ['Key', 'actors/key'],
    ['Rock', 'actors/rock'],
  ]);
  setKindTraits({
    'actors/hero': [CARRIES, COLLECTS],
    'actors/key': [CARRIED],
    'actors/rock': [],
  });
  setKindNames({
    'actors/hero': 'Hero',
    'actors/key': 'Key',
    'actors/rock': 'Rock',
  });
  registerMemberSubject(SPENDS, CARRIES);
  registerMemberArg(SPENDS, 'VALUE', CARRIED);
  registerKindFilter(HAT, 'FILTER0');
  registerSubjectTrait(HAT, undefined);
  registerFilterTrait(HAT, 'FILTER0', undefined);
};

afterEach(() => {
  setProjectActors([]);
  setKindTraits({});
  setKindNames({});
});

type Fake = Record<string, unknown>;

/** `when ⟨subject⟩ touches ⟨object⟩`, as far as the checks read a hat. */
const hat = (subject: string, object: string): Fake => ({
  type: HAT,
  id: 'hat',
  workspace: {},
  getParent: () => null,
  getFieldValue: (name: string) =>
    name === 'SUBJECT' ? subject : name === 'FILTER0' ? object : null,
});

/** `spends a ⟨what⟩ on ⟨held⟩`, under `over` if given. */
const spends = (what: string, held?: Fake, over?: Fake): Fake => {
  const block: Fake = {
    type: SPENDS,
    id: 'spends',
    workspace: {},
    getParent: () => over ?? null,
    getRootBlock: () => over ?? block,
    getField: (name: string) => (name === 'VALUE' ? {} : null),
    getFieldValue: (name: string) => (name === 'VALUE' ? what : null),
    getInputTargetBlock: (name: string) =>
      name === 'ACTOR' ? (held ?? null) : null,
  };
  return block;
};

const every = (kind: string): Fake => ({
  type: 'world_actor_kind',
  getFieldValue: () => kind,
});

describe('what a stock block says its actors wear', () => {
  it('is the trait it belongs to, and the trait each argument wears', () => {
    const inventory = parseRuleMeta('rules/inventory', inventoryRule)!;
    const spendsA = inventory.actions.find(one => one.name === 'spends a')!;
    expect(spendsA.ownerTrait).toBe(CARRIES);
    expect(spendsA.params).toEqual([
      expect.objectContaining({type: 'kind', wears: CARRIED}),
    ]);
    const hasA = inventory.queries.find(one => one.name === 'has a')!;
    expect(hasA.params[0].wears).toBe(CARRIED);

    const jump = parseRuleMeta('rules/jump', jumpRule)!;
    const make = jump.actions.find(one => /jump/.test(one.name))!;
    expect(make.params[0]).toEqual(
      expect.objectContaining({type: 'actor', wears: 'Jumping#JumpsTrait'}),
    );
  });
});

describe('a block naming a kind that lacks what it needs', () => {
  it('says nothing of kinds that wear it', () => {
    project();
    expect(memberTraitProblem(spends('actors/key') as never)).toBe(undefined);
    expect(
      memberTraitProblem(spends('actors/key', every('actors/hero')) as never),
    ).toBe(undefined);
  });

  it('warns of the kind to spend', () => {
    project();
    expect(memberTraitProblem(spends('actors/rock') as never)).toMatch(
      /^Rock does not have “Can Be Carried”, which this needs/,
    );
  });

  it('warns of the kind whose bag it is', () => {
    project();
    expect(
      memberTraitProblem(spends('actors/key', every('actors/key')) as never),
    ).toMatch(/^Key does not have “Carries”/);
  });

  it('warns of the event’s actor, where its kind is said', () => {
    project();
    const over = hat('actors/key', 'actors/hero');
    const subject: Fake = {
      type: 'world_subject_actor',
      id: 'subject',
      workspace: {},
      getParent: () => over,
    };
    expect(
      memberTraitProblem(spends('actors/key', subject, over) as never),
    ).toMatch(/^Key does not have “Carries”/);
  });
});

describe('the actor a block starts on, inside an event', () => {
  const chosen = (subject: string, object: string) =>
    subjectWearing(
      spends('actors/key', undefined, hat(subject, object)) as never,
      'world_subject_actor',
    );

  it('is the subject, where the subject wears it', () => {
    project();
    expect(chosen('actors/hero', 'actors/key')).toBe('world_subject_actor');
    expect(chosen('actors/hero', 'actors/hero')).toBe('world_subject_actor');
  });

  it('is the object, where only the object does', () => {
    project();
    expect(chosen('actors/key', 'actors/hero')).toBe('world_object_actor');
  });

  it('stays the subject, where neither is known to', () => {
    project();
    expect(chosen('actors/key', 'actors/rock')).toBe('world_subject_actor');
    expect(chosen('', '')).toBe('world_subject_actor');
  });

  it('goes by what the event promises, where the hat names no kind', () => {
    project();
    registerFilterTrait(HAT, 'FILTER0', CARRIES);
    expect(chosen('', '')).toBe('world_object_actor');
    registerSubjectTrait(HAT, CARRIES);
    expect(chosen('', '')).toBe('world_subject_actor');
  });

  it('is left alone outside an event, and for a block that needs nothing', () => {
    project();
    expect(
      subjectWearing(spends('actors/key') as never, 'world_this_actor'),
    ).toBe('world_this_actor');
    registerMemberSubject(SPENDS, undefined);
    expect(chosen('actors/key', 'actors/hero')).toBe('world_subject_actor');
  });
});

describe('`every ⟨kind⟩` in a block’s subject socket', () => {
  it('offers only the kinds that block’s subject wears', () => {
    project();
    const held: Fake = {};
    const parent = spends('actors/key', held);
    Object.assign(held, {
      type: 'world_actor_kind',
      outputConnection: {targetBlock: () => parent},
    });
    const field = {getSourceBlock: () => held, getValue: () => 'actors/hero'};
    expect(subjectKindOptions(field).map(([, value]) => value)).toEqual([
      'actors/hero',
    ]);
    expect(subjectKindOptions().map(([, value]) => value)).toHaveLength(3);
  });
});
