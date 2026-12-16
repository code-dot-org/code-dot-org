// Everything the blocks call on `world` has to exist wherever that block is
// allowed to sit.
//
// In a screen's setup the name `world` is a `WorldBuilder`; in an event
// handler or a rule step it is the live `World`. One block generates one call,
// so a method added to only one of them is a crash carrying the block's own
// name — `world.setLayerDepth is not a function` — at the moment a learner
// runs their game rather than at the moment anyone wrote the block. That has
// happened twice, which is what this file is for.
//
// Some methods ARE deliberately one-sided, and those are the two guarded
// families: placement and declaration belong to the builder, removal and input
// belong to the running world. Each is listed below with its reason, and
// anything not listed must exist on both. The default is therefore the safe
// one: a new method is assumed to need both sides until someone writes down why
// it does not.
//
// Since the builder became a call log the compiler catches most of this — a
// deferred method names a `keyof World`, so it cannot forward to something that
// is not there. What the compiler cannot see is a method MISSING from the
// builder entirely, because the call sites are generated strings. That is this
// file's remaining job, and it is the one that actually bit.

import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';

import {GENERATED_WORLD_CALLS} from '../../blockly/domainBlocks';
import {World, WorldBuilder} from '../index';

/**
 * Builder-only, because the live World cannot answer them after the fact.
 *
 * They throw through `requireNoActors`, which is why these are written down
 * rather than merely tolerated.
 */
// `define` and `loadScene` were here — "registering a template is part of
// describing a world", "placement instantiates templates" — and both moved to
// the World the day a scene had to be loaded while the game runs: `start scene` in a
// handler is a menu coming up over a game, and neither call could be made from
// one. The builder keeps its own registry and hands it over on the way
// past, so a description still says `define` before it says `start scene`.
const BUILDER_ONLY: Record<string, string> = {
  defineLayer: 'a layer cannot be spliced into a scene graph that exists',
  nameScene: 'the scenes are lent while the module that names them is imported',
  useAnimations: 'the animation registry is seeded once, at construction',
  useRules: 'rules decide trait membership for every actor, at construction',
};

/**
 * Runtime-only, because the question has no answer while a world is described.
 *
 * This list used to be longer. `removeActor` was on it — "nothing is placed
 * to remove" — which stopped being true once `loadScene` placed actors into a
 * world the builder holds. What is left is the three that need a world that
 * is RUNNING, not merely populated.
 */
const RUNTIME_ONLY: Record<string, string> = {
  emit: 'nothing can hear an event before a tick dispatches it',
  isKeyDown: 'there is no frame yet, so no key is down',
  typedCharacters:
    'nothing has been typed into a world that is still being described',
  isButtonDown: 'the same, for the mouse',
  mousePosition: 'the pointer is somewhere on a screen there is not one of yet',
  showHint: 'a hint is shown in a game being played, over an actor in it',
  playScreenEffect: 'the screen is only there in a game being played',
  query: 'a query reads a running world',
  gameCamera: 'a Viewport has its camera once the world is built',
  zoomCamera: 'the same: there is no camera yet to zoom',
  offerAction: 'an offer lasts one frame, and a world being described has none',
  placeFrom: 'a tile is the loaded scene’s, and none is loaded yet',
  firstActorAt: 'what stands on a tile is asked of a game being played',
  textWidth:
    'a world still being described has no canvas behind it — the driver lends ' +
    'the measuring tape once it is built (`World.useTextMetrics`)',
  captureKey:
    'there is no browser yet to take a key from, and nothing has been pressed',
  releaseKey: 'the same, at the other end',
  keyboardJustArrived:
    'a world being described is not on a screen anybody could have tabbed onto',
  valueNamed:
    'read by name from a scene or another screen, whose code runs once the ' +
    'world is built and the screen is shown (specs/SCREEN_STACK_PLAN.md)',
  setValueNamed: 'the same, to write one',
  placeEffectValue:
    'a description holds no settings to read back; an effect\u2019s knobs are ' +
    'read off the running world',
  mainScreenPlacement:
    'read from a handler in the game\u2019s code, which runs once the Main ' +
    'Screen has placed its actors (specs/ACTOR_SUBJECT_PLAN.md)',
  useChannel: 'which project this is arrives with the driver',
  type:
    'typing is read by the frame after the one that typed it, and a world ' +
    'still being described has no frames at all (specs/KEYBOARD_PLAN.md)',
  pressKey: 'the same, for the keys that type nothing',
  now:
    'the clock is lent by the driver once the world exists, exactly as the ' +
    'storage is \u2014 a world still being described would read the fixed ' +
    'moment a headless one reads, so "what day is it" belongs in a handler ' +
    '(specs/CLOCK_PLAN.md)',
  timePart: 'the same: it reads the zone the clock was lent with',
  timeText: 'the same again',
  wheelTurned:
    'what the hand did to THIS frame, and a world still being described has ' +
    'no frames and no hand \u2014 the same reason `now` is here',
  useWheel:
    'the Mouse rule sets it every frame from whatever is under the pointer ' +
    '(`rules/mouse`), so a world\u2019s body saying it once would be ' +
    'overwritten before anybody could turn a wheel',
  emitNamed:
    'a SCENE raises the world\u2019s event by name, and a scene is loaded into a ' +
    'world that already exists \u2014 there is no scene, and so no raising, ' +
    'while one is still being described (specs/SCENE_EVENTS_PLAN.md)',
  styleFor:
    'the same, and more so: it takes the ACTOR, and resolves the actor’s own ' +
    'theme, then its scene’s, then the world’s — none of which a world still ' +
    'being described has (specs/STYLES_PLAN.md)',
  styleNamed:
    'a drawing ASKS the theme what a role means, and a drawing runs against ' +
    'the live world by definition — a world still being described has ' +
    'painted nothing (specs/STYLES_PLAN.md)',
  canReach:
    'what covers what is a fact about the scenes that are LOADED, and a world ' +
    'still being described has loaded none of them \u2014 it is also a ' +
    "rule's question rather than a project's, which is why the block is in " +
    'the Engine drawer (specs/MODALITY_PLAN.md)',
  showsAtPointer:
    'there is no pointer yet, and nothing has been scrolled for it to miss',
};

/**
 * Every `world.<name>(` the block generators can emit.
 *
 * Two sources, because one is not enough. The regex finds the calls written
 * out literally; the FACTORIES cannot be found that way at all, since they emit
 * `world.set${slot.method}Repeat(…)` and the name never appears in the source.
 * Scanning alone reported a clean surface while `setBackgroundRepeat` was
 * missing from the builder — so the factories declare what they call, and both
 * sets are checked.
 */
const called = (): string[] => {
  // From the package root, which is vitest's cwd — `import.meta.url` is a
  // transformed module URL here, not a file path.
  const source = readFileSync(
    join(process.cwd(), 'src/blockly/domainBlocks.ts'),
    'utf8',
  );
  // Comments first. They are prose ABOUT the calls and full of examples —
  // "generate `world.get(…)` and fail at runtime" is a sentence explaining a
  // bug, not a call site. Scanning them made writing a comment about a method
  // fail this test, and the obvious way to make that green again is to weaken
  // the guard, which is exactly the wrong repair.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const names = new Set<string>();
  for (const match of code.matchAll(/\bworld\.(\w+)\(/g)) {
    names.add(match[1]);
  }
  for (const name of GENERATED_WORLD_CALLS) {
    names.add(name);
  }
  return [...names].sort();
};

/**
 * Whether `name` is a member of `target`, WITHOUT reading it.
 *
 * Descriptors rather than a property access, because some members are getters
 * (`WorldBuilder.actors`) and reading one off the prototype would run it with
 * `this` bound to the prototype — a test that asks "does this exist" would
 * build a world to find out, and throw.
 */
const has = (target: object, name: string): boolean => {
  const descriptor = Object.getOwnPropertyDescriptor(target, name);
  return Boolean(
    descriptor && (typeof descriptor.value === 'function' || descriptor.get),
  );
};

describe('the `world` surface the blocks generate against', () => {
  it('finds the call sites at all', () => {
    // A guard on the guard: a regex that quietly matched nothing would pass
    // every assertion below, for every possible engine.
    const names = called();

    expect(names.length).toBeGreaterThanOrEqual(25);
    expect(names).toContain('addActor');
    expect(names).toContain('setBackgroundColor');
    // A factory-generated one, which the regex alone cannot see.
    expect(names).toContain('setBackgroundRepeat');
  });

  it('exists on the WorldBuilder unless it is runtime-only', () => {
    const missing = called().filter(
      name => !RUNTIME_ONLY[name] && !has(WorldBuilder.prototype, name),
    );

    expect(missing).toEqual([]);
  });

  it('exists on the live World unless it is builder-only', () => {
    const missing = called().filter(
      name => !BUILDER_ONLY[name] && !has(World.prototype, name),
    );

    expect(missing).toEqual([]);
  });

  it('sees through the block FACTORIES, which no regex can', () => {
    // The hole this file had. A factory emits `world.set${slot.method}Repeat`,
    // so the name `setBackgroundRepeat` appears nowhere in the source, and the
    // scan reported a clean surface while seven builder methods were missing.
    // The factories declare what they call; this pins that they still do.
    const names = called();

    for (const name of [
      'setBackground',
      'setBackgroundOffset',
      'setBackgroundRepeat',
      'addLayerEffect',
      'removeBackgroundEffect',
    ]) {
      expect(names, name).toContain(name);
    }
  });

  it('does not excuse a method that is actually on both', () => {
    // The lists are exemptions, and an exemption nobody needs is a lie about
    // the design that would hide the next real one.
    const stale = [
      ...Object.keys(BUILDER_ONLY).filter(name => has(World.prototype, name)),
      ...Object.keys(RUNTIME_ONLY).filter(name =>
        has(WorldBuilder.prototype, name),
      ),
    ];

    expect(stale).toEqual([]);
  });
});
