// The default project's `rules/input.rule` — the keyboard, turned into events.
//
// It is the smallest rule in the stock library and the reason the Engine
// category exists: the World knows which keys changed since the last frame, and
// nothing else can. Everything above that — "a key is pressed", fanned out to
// every actor, carrying which key it was — is written in blocks now, so this
// checks the rule really declares those events and really emits them.

import {describe, expect, it} from 'vitest';

import {starterFile} from '../../constants';
import {resolveRuleContents} from '../../rules/ruleReference';
import {parseRuleMeta, ruleMetaToModule} from '../ruleMeta';

import {registerDefaultProjectRules} from './defaultProjectRules';

// Its `use rule`s name other rules of this project, which have to be registered
// before a module can be generated from it — the same call the editor makes.
registerDefaultProjectRules();

// Through the same resolution production uses: the starter holds a
// REFERENCE to the library's rule, not a copy of it (rules/ruleReference,
// specs/NEXT.md §2), and `projectFiles` is what resolves one everywhere
// else. What is asserted below is the rule, either way.
const source = resolveRuleContents(starterFile('inputRule').contents);
const meta = parseRuleMeta('rules/input', source)!;
const module_ = ruleMetaToModule(meta);

describe('rules/input.rule', () => {
  it('ships as a .rule, not a shim', () => {
    expect(starterFile('inputRule').name).toBe('input.rule');
    expect(source).not.toContain('world-lab');
  });

  it('declares the key events at rule level, so they are the world’s', () => {
    // A key press belongs to nobody, which is why these hang off the rule
    // rather than off a trait — and that is now what DECIDES they are the
    // world's: raised once a frame, and handled with no actor handed over.
    //
    // They used to be raised for every actor in the world, every frame a key
    // changed, purely so there was somebody to raise them for.
    expect(meta.name).toBe('Input');
    expect(meta.ability).toBe('Reads the Keyboard');
    const worldEvents = meta.events.filter(event => event.scope === 'world');
    expect(worldEvents.map(event => event.ref.exportName)).toEqual([
      'IsPressedEvent',
      'IsReleasedEvent',
      // …and what was TYPED, which is not a key at all: shift, a dead key, an
      // IME and a paste all make a character and no key edge, and `a` with
      // shift held is the key `a` and the character `A`
      // (specs/UI_ACTORS.md).
      'IsTypedEvent',
      // …and the game's action key, whichever key it is.
      'TheActionKeyIsPressedEvent',
      // …and its jump key, going down and coming up.
      'TheJumpKeyIsPressedEvent',
      'TheJumpKeyIsReleasedEvent',
    ]);
    expect(module_).toContain('export const IsPressedEvent = rule.addEvent(');
  });

  it('offers a trait for an actor that wants to hear them too', () => {
    // The other half. An actor still wants to know — a player jumps on space —
    // but that is a different statement, and one an actor ELECTS. Only the
    // actors that elected it are walked, which is one player rather than every
    // coin in the level.
    expect(meta.traits.map(trait => trait.name)).toEqual([
      'Takes Keyboard Input',
      // …and the action key's, for a lever or a pad to answer.
      'Uses the Action Key',
      'Uses the Jump Key',
    ]);
    const own = meta.events.filter(event => event.scope === 'actor');
    // The name is the LABELS of its designed phrasing; the key is a parameter,
    // so the hat reads `when ⟨actor⟩ presses ⟨space⟩`.
    // `repeats` sits beside `presses` rather than after the lot: the two are
    // read together — do it, and keep doing it while the key is held — and a
    // control that wants one press is untouched by the other.
    expect(own.map(event => event.name)).toEqual([
      'presses',
      'repeats',
      'releases',
      'types',
      'presses the action key',
      'presses the jump key',
      'releases the jump key',
    ]);
    expect(own[0].parts).toEqual([
      {kind: 'label', text: 'presses'},
      {kind: 'param', name: 'key', type: 'enum:Engine#Key'},
    ]);
    expect(own.map(event => event.ownerTraitId)).toEqual([
      'Takes_Keyboard_Input',
      'Takes_Keyboard_Input',
      'Takes_Keyboard_Input',
      'Takes_Keyboard_Input',
      'Uses_the_Action_Key',
      'Uses_the_Jump_Key',
      'Uses_the_Jump_Key',
    ]);
  });

  it('signs its events with the key, so a handler filters on one', () => {
    // The phrasing is "⟨a key⟩ is pressed" — a choice from `Engine#Key` and
    // then the wording — so the hat carries a dropdown and the handler it
    // generates runs for that key alone (specs/ENUMS.md).
    expect(meta.events[0].parts).toEqual([
      {kind: 'param', name: 'key', type: 'enum:Engine#Key'},
      {kind: 'label', text: 'is pressed'},
    ]);
    expect(meta.events[1].parts?.[1]).toEqual({
      kind: 'label',
      text: 'is released',
    });
  });

  it('senses, before anything decides on what it found', () => {
    // It reports and does not act, which used to be said by leaving it
    // unordered — and left it unordered against everything that READS the keys,
    // working only because this rule happened to load first. `sense` is the
    // first moment of the frame, so now it is said rather than relied upon.
    const [step] = meta.steps;
    expect(meta.steps).toHaveLength(1);
    expect(step.order.kind).toBe('phase');
    expect(step.order.phase).toBe('sense');
  });
});

describe('the emitted module', () => {
  // The body is generated from blocks by the headless generator, not here, so
  // what this file can check is the declarations the project references. The
  // emitting itself is checked in the browser (a key press reaching a handler).
  it('needs no other rule', () => {
    // Reading the keyboard is the World's, not a rule's: `rules/arrows` polls
    // it without requiring this, and this requires nothing to raise events.
    expect(meta.requires).toEqual([]);
  });
});
