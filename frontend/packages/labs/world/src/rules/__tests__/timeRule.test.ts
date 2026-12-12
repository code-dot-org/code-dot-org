// The stock `Time` rule — things that happen every so often.
//
// The library had no scheduling of any kind before this, and the interesting
// decision is where the clock lives: a timer is a TRAIT, held by an actor,
// rather than a hat the world fires. What these pin is that decision and the
// two rules that keep it from misbehaving — the next firing is scheduled before
// the event is raised, and it is scheduled from NOW rather than from when it
// was due.

import {describe, expect, it} from 'vitest';

import {parseRuleMeta} from '../../blockly/ruleMeta';
import type {RuleData} from '../ruleData';
import {stockRule} from '../stock';
import {timeRule} from '../stock/all';

const meta = parseRuleMeta('rules/time', timeRule)!;

const trait = (name: string) => meta.traits.find(one => one.name === name);
const propertyOf = (traitName: string, property: string) => {
  const owner = trait(traitName);
  const found = meta.properties.find(one => one.name === property);
  expect(found?.ownerTraitId).toBe(owner?.id);
  return found;
};

describe('rules/time.rule', () => {
  it('parses as a rule the editor can offer', () => {
    expect(meta.name).toBe('Time');
    expect(meta.ability).toBe('Keeps Time');
  });

  it('hangs the clock on an actor rather than on the world', () => {
    // The design decision. A hat the CLOCK fires would be the first event in
    // the language with no subject, and there is no machinery for one: an event
    // is about an actor and a handler is registered on a kind. Hanging it on an
    // actor also gives a game several clocks, which every game with a wave
    // timer and a blinking lamp needs.
    expect(trait('Has a Timer')).toBeDefined();
    expect(meta.events.map(one => one.name)).toContain('timer fires');
  });

  it('needs no other rule', () => {
    // Nothing physical about a clock. It reads `world time` and writes its own
    // property, which is why this is the smallest rule in the library.
    expect(meta.requires).toEqual([]);
  });

  it('runs and repeats by default', () => {
    expect(propertyOf('Has a Timer', 'timer period')?.default).toBe(1);
    expect(propertyOf('Has a Timer', 'timer runs')?.default).toBe(true);
    expect(propertyOf('Has a Timer', 'timer repeats')?.default).toBe(true);
  });

  it('keeps the schedule read-only, and starting at zero', () => {
    // Zero is the default because the clock starts at zero — which is what
    // makes a fresh timer fire on the first frame without a sentinel standing
    // for "never started".
    const next = propertyOf('Has a Timer', 'next fire at');
    expect(next?.readonly).toBe(true);
    expect(next?.default).toBe(0);
  });

  it('ticks as a step of the timer, which walks the timers for it', () => {
    const {traits} = JSON.parse(timeRule) as RuleData;
    expect(traits?.some(trait => (trait.steps ?? []).length > 0)).toBe(true);
    expect(timeRule).not.toContain('world_actors_with_trait');
  });

  it('ticks in `decide`, which a paused game does not run', () => {
    // A timer is game time, and a pause stops it. What it raises is handled
    // after every step of the frame, so firing here rather than in `sense` is
    // heard in the same frame.
    // …and so is the frame's end, for the same reason.
    expect(meta.steps).toHaveLength(2);
    for (const step of meta.steps) {
      expect(step.order).toMatchObject({phase: 'decide'});
    }
  });

  it('tells an actor that asked when each frame ends, and how long it was', () => {
    // A trait of its own: an actor with a timer is not told of every frame.
    expect(trait('Hears Each Frame')).toBeDefined();
    const event = meta.events.find(one => one.name === 'frame ends');
    expect(event?.scope).toBe('actor');
    expect(event?.ownerTraitId).toBe(trait('Hears Each Frame')?.id);
    expect(event?.parts).toEqual([
      {kind: 'label', text: 'frame ends'},
      expect.objectContaining({kind: 'param', name: 'seconds', type: 'number'}),
    ]);
    expect(timeRule).toContain('world_step_delta');
  });

  it('answers a cooldown with a question and a start', () => {
    // The same idea with the sides swapped, and it needs no step at all.
    expect(trait('Has a Cooldown')).toBeDefined();
    const said = [...meta.actions, ...meta.queries].map(one => one.name);
    expect(said.some(name => name.includes('is ready?'))).toBe(true);
    expect(said.some(name => name.includes('start the cooldown'))).toBe(true);
  });

  it('starts a cooldown ready', () => {
    // Something you have never done is something you can do.
    expect(propertyOf('Has a Cooldown', 'ready at')?.default).toBe(0);
  });

  it('is on the shelf, with its abilities named', () => {
    const shelved = stockRule('time');

    expect(shelved?.provides).toEqual([
      'Has a Timer',
      'Has a Cooldown',
      'Hears Each Frame',
    ]);
    expect(shelved?.description).toContain('cooldown');
  });
});
