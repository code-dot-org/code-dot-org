// Describes a World and brings it to life: the rules in play, and the actors
// living under them.
//
// There used to be a Scene between these two halves — a World plus the Actors
// in it. It was removed because it never was a separate thing: every method on
// it opened by reaching for the world it held, so it was a partial application
// of world operations rather than an abstraction. What it really owned was the
// actor-type registry that `loadScene` needs, which lives here now.
//
// A builder is a DESCRIPTION, and the description is a call log. Everything a
// World can be told after it exists is recorded here and replayed into one —
// now, if the world is already built, and again from the top whenever another
// is made (`instantiate`). Only what a World must know AT CONSTRUCTION, because
// it derives something global from the whole set, is accumulated separately:
//
//   - `useRules`: rule membership resolves through a DependencySet, seeds every
//     world-scoped property default, and fixes the per-tick step order
//     (`new Scheduler(steps)`). None of those has an incremental form.
//   - `defineLayer`: declaration order IS draw order, so a layer arriving later
//     would have to be spliced into a scene graph the driver already made.
//
// Those two THROW when they arrive too late — silently dropping a rule a
// learner can see they asked for is worse. Everything else is a one-line
// `defer`, which is the point: there is no per-method decision to get wrong.
// A method that forwards to a World it does not have was this file's recurring
// bug (`world.setLayerDepth is not a function`), and `defer` makes the
// forwarding one piece of code with the method name checked by the compiler.
//
// "Too late" means AFTER THE ACTORS ARE PLACED, which is what the error says
// and now what it tests. The world existing is not itself a problem: reading a
// camera or the actor list builds one, and a declaration arriving after that
// but before any actor is placed simply rebuilds and replays. It is actors
// constructed under the old laws that cannot be undone.

import type {EffectDocument} from '../../effect/model/types';
import type {Actor} from '../core/Actor';
import type {ActorValue} from '../core/actorValue';
import type {Camera} from '../core/Camera';
import type {ColorValue} from '../core/color';
import type {EffectKnobValue, EffectPlaceKind} from '../core/effectKnobs';
import {DEFAULT_LAYER_ID, type LayerInit} from '../core/Layer';
import type {
  AppliedEffectSpec,
  EventHandler,
  GameEvent,
  Property,
  PropertyType,
  Rule,
  WorldAction,
  WorldEventHandler,
  WorldStorage,
} from '../core/types';
import type {Vector} from '../core/Vector';
import {World, type WorldScene} from '../core/World';
import {AnimationRule} from '../rules/animation';
import {BoxedRule} from '../rules/boxed';
import {CarryOverRule} from '../rules/carryOver';
import {ChannelsRule} from '../rules/channels';
import {ScrollingRule} from '../rules/scrolling';
import {SpatialRule} from '../rules/spatial';
import {StyledRule} from '../rules/styled';
import {ViewportRule} from '../rules/viewport';

import type {ActorBuilder} from './ActorBuilder';

/**
 * The rules every world has whether or not it says so — see `rulesInPlay`.
 *
 * Imported from their modules rather than through the engine's index, which
 * would be a cycle: the index re-exports this file.
 */
export const FOUNDATION_RULES: readonly Rule[] = [
  SpatialRule,
  AnimationRule,
  ViewportRule,
  // …and a box, which every interface actor has and which a resize handle in
  // the scene editor must be able to ask about without knowing what it is
  // looking at (specs/BOXES_PLAN.md).
  BoxedRule,
  // …and which theme an actor is painted out of, for the same reason: an
  // inspector cannot ask whether a project imported the rule that lets one
  // button be the red one (specs/STYLES_PLAN.md).
  StyledRule,
  // …and a window onto its own children, for the same reason: a Scroll
  // View's `use trait` resolves in every project (specs/ONE_WORLD_PLAN.md).
  ScrollingRule,
  // …and a channel, which the scene editor draws as a swatch and lines
  // (specs/CHANNELS_PLAN.md).
  ChannelsRule,
  // …and what goes to the next scene, which starting one asks about
  // (specs/SCENE_TRANSITIONS_PLAN.md).
  CarryOverRule,
];

// A Scene — the data a level is — is the World's now, because loading one is
// (`World.loadScene`). Re-exported because every caller here named it here.
export type {WorldScene};

/** Any method name on World — what a recorded call may name. */
type WorldOp = {
  [K in keyof World]: World[K] extends (...args: never[]) => unknown
    ? K
    : never;
}[keyof World];

/** The arguments that method takes. */
type OpArgs<K extends WorldOp> = Parameters<
  Extract<World[K], (...args: never[]) => unknown>
>;

/**
 * One recorded call, name and arguments together.
 *
 * Distributed over the union so the pair stays matched: a `{name, args}` here
 * is always some K's name beside that same K's arguments, never one method's
 * name beside another's.
 */
type OpCall<K extends WorldOp = WorldOp> = K extends WorldOp
  ? {name: K; args: OpArgs<K>}
  : never;

export class WorldBuilder {
  /**
   * Storage lent to every world a builder makes from here on.
   *
   * Static because a learner's module runs `when this screen loads` as it is
   * imported, before anything holds the builder it exports; the preview lends
   * this before the import (specs/SAVING_PLAN.md).
   */
  private static storage: WorldStorage | undefined;

  static lendStorage(storage: WorldStorage | undefined): void {
    WorldBuilder.storage = storage;
  }

  /**
   * The project's scenes, and its screens' placements, by id, lent while a
   * learner's module is imported: they travel beside the bundle, not in it
   * (specs/LAZY_SCENES_PLAN.md).
   */
  private static scenes: Readonly<Record<string, WorldScene>> | undefined;

  static lendScenes(
    scenes: Readonly<Record<string, WorldScene>> | undefined,
  ): void {
    WorldBuilder.scenes = scenes;
  }

  private readonly id: string;
  private readonly name: string;
  private rules: Rule[] = [];
  private readonly hidden = new Set<Rule>();
  // Layers as declared, back to front. Empty until something says otherwise;
  // the World fills in the default layer either way.
  private readonly layers: LayerInit[] = [];
  private readonly types = new Map<string, ActorBuilder>();
  /** The project's scenes by path — see {@link defineScene}. */
  private readonly scenes = new Map<string, WorldScene>();
  /** What each scene is called, by key (`defineScene`). */
  private readonly sceneNames = new Map<string, string>();
  /** The scenes the World can be, as `nameScene` registered them. */
  private readonly worldScenes = new Set<string>();
  /** State this WORLD carries, without a rule to carry it (specs/WORLD_STATE.md). */
  private readonly own: Array<Property<unknown>> = [];
  /**
   * Every call made on this description, in order.
   *
   * Order is the whole of the semantics — `add effect` then `remove effect`
   * leaves none, the other way round leaves one — so replay walks it forward
   * and never merges or de-duplicates. The World's own methods are already
   * idempotent where it matters (`addEffect` by path), so nothing here has to
   * be.
   */
  private readonly log: OpCall[] = [];
  /** The live world, once something has needed one. See `getWorld`. */
  private built: World | undefined;

  constructor(opts: {id: string; name: string}) {
    this.id = opts.id;
    this.name = opts.name;
  }

  /**
   * Record a call, and make it now if there is a world to make it on.
   *
   * The single point where the builder's surface meets the World's. `name` is
   * `keyof World`, so a method that does not exist there — or one whose
   * arguments do not match — is a compile error rather than a TypeError in a
   * learner's game, which is what the old hand-written `if (this.built)` pairs
   * kept producing.
   */
  private defer<K extends WorldOp>(name: K, ...args: OpArgs<K>): this {
    const call = {name, args} as OpCall;
    this.log.push(call);
    if (this.built) {
      apply(this.built, call);
    }
    return this;
  }

  /**
   * Refuse a declaration the actors already placed could not be given.
   *
   * Blocks can be reordered in the workspace, so `use rule` below `start scene` is
   * a mistake a learner can make by dragging.
   *
   * When the world exists but is EMPTY the declaration is still in time, and
   * the world is thrown away rather than refused — the log makes rebuilding it
   * exact. That matters because reading a camera or the actor list builds a
   * world (`camera`, `actors`), and a read has never been the thing that makes
   * a later declaration unsafe.
   */
  private requireNoActors(what: string): void {
    if (!this.built) {
      return;
    }
    if (this.built.actorCount() > 0) {
      throw new Error(
        `World '${this.id}': ${what} must come before the actors are placed ` +
          `(move it above "start scene" / "add actor").`,
      );
    }
    // Empty: nothing has been built under the old laws, so start over. Anything
    // holding the discarded world (a Camera read out of it) is now looking at a
    // world nothing else refers to — see `camera`.
    this.built = undefined;
  }

  useRules(rules: Rule[]): this {
    this.requireNoActors('use rule');
    this.rules = [...this.rules, ...rules];
    return this;
  }

  /** Mark a rule hidden in the simple view (still active at runtime). */
  hideRule(rule: Rule): this {
    this.hidden.add(rule);
    return this;
  }

  /** Whether a rule is marked hidden (for the interface layer). */
  isHidden(rule: Rule): boolean {
    return this.hidden.has(rule);
  }

  /**
   * Record how big the project's images are, by file name.
   *
   * No block says this, for the reason no block registers an animation file:
   * how big a picture is is not something a world opts into, it is a fact about
   * a file the project holds. The generated world states them all.
   *
   * Not guarded by `requireNoActors`: this is a measurement, not a law. An
   * actor placed before it hears about a size the moment one arrives, because
   * the size is looked up when asked rather than copied at placement.
   *
   * Deferred like everything else that is not a construction-time decision, so
   * it is replayed into any world rebuilt from this description — a size read
   * once and then lost on the next rebuild would be a rule that worked until
   * something unrelated touched the world.
   */
  useImageSizes(sizes: Record<string, {width: number; height: number}>): this {
    return this.defer('useImageSizes', sizes);
  }

  /**
   * Declare a layer, at the back of the stack as it stands.
   *
   * Declaration order IS draw order (core/Layer), so this is one of the calls
   * that must come before the actors: a layer added afterwards would have to be
   * spliced into a scene graph the driver has already made, and the ordering a
   * learner can see in their blocks would stop being the ordering they get.
   */
  defineLayer(layer: LayerInit): this {
    this.requireNoActors('defineLayer');
    this.layers.push(layer);
    return this;
  }

  /**
   * Register an actor template under the name a Scene refers to it by.
   *
   * Declarative — it records a template rather than placing anything — so it
   * may come before or after the world is built.
   */
  define(type: string, builder: ActorBuilder): this {
    this.types.set(type, builder);
    return this;
  }

  // The rest is the World's surface, deferred. Each is one line on purpose:
  // the doc comment says what the block means here, `World`'s says what the
  // call does, and there is no third thing to keep in step.

  /**
   * Handle a world event. See {@link World.on}.
   *
   * Deferred like everything else, so a `when ⟨space⟩ is pressed` hat at module
   * scope in the Main Screen's code registers on the world this describes — `world` is
   * this builder there, and the same call has to be right in a handler too.
   */
  on(event: GameEvent, handler: WorldEventHandler): this {
    return this.defer('on', event, handler);
  }

  /**
   * Perform a world action. See {@link World.act}.
   *
   * THE METHOD THAT WAS NOT HERE, and the reason `add ⟨1⟩ to the score` in a
   * screen's setup died at run time with `world.act is not a function`: a world
   * action generates `world.act(…)`, `world` is this builder in the Main
   * Screen's setup, and `worldContextExtension` saw a bound `world` and said
   * nothing. The palette offered a block that could not run where it offered it
   * (specs/PROGRESSION.md, "World actions in a world's setup").
   *
   * LOGGED ONLY WHEN THE WORLD IS NOT IN A FRAME, which is the same line `set`
   * draws by another route. The Main Screen's handler closes over this builder
   * too, so a score bumped on every click would otherwise append an entry per
   * click for the life of the game, and replay every one of them into the next
   * world made from this description. An action taken during a frame is a thing
   * that HAPPENED; one taken while the description is still being written is
   * part of what the world IS, and that is the one a fresh `instantiate()`
   * has to see again.
   */
  act(action: WorldAction, ...args: unknown[]): this {
    if (this.built?.ticking) {
      this.built.act(action, ...args);
      return this;
    }
    return this.defer('act', action, ...args);
  }

  /**
   * Raise a world event. See {@link World.emitToWorld}.
   *
   * Logged only outside a frame, as `act` is: `emit ⟨player arrived⟩` under
   * the Main Screen's `when this screen loads` is part of how the game starts.
   */
  emitToWorld(event: GameEvent, ...values: readonly unknown[]): this {
    if (this.built?.ticking) {
      this.built.emitToWorld(event, ...values);
      return this;
    }
    return this.defer('emitToWorld', event, ...values);
  }

  /**
   * Set a world-scoped property. See {@link World.set}.
   *
   * COLLAPSED IN THE LOG rather than appended to it, alone among the deferred
   * calls. Everything else here is an act whose order is its meaning — `add
   * effect` then `remove effect` leaves none — but a property has one value and
   * the last write wins, so replaying a hundred of them and replaying the last
   * are the same world. That matters now that the Main Screen's handler is the
   * ordinary place to keep a score: `world` is this builder there, so a counter
   * incremented on every click would otherwise grow the log by one entry per
   * click, for the life of the game (specs/WORLD_STATE.md).
   *
   * Replaced IN PLACE, so a value written during setup stays where it was
   * written relative to the declarations around it.
   */
  set<T>(property: Property<T>, value: T): this {
    const existing = this.log.find(
      call => call.name === 'set' && call.args[0] === property,
    );
    if (existing) {
      existing.args = [property, value] as OpArgs<'set'>;
      if (this.built) {
        apply(this.built, existing);
      }
      return this;
    }
    return this.defer('set', property as Property<unknown>, value);
  }

  /**
   * Read a world-scoped property. See {@link World.get}.
   *
   * Builds the world, because it hands back a value out of it rather than
   * telling it something — the same family as `camera`, `actors` and
   * `sceneBounds`. And it has to exist here at all because `world` in the Main
   * Screen's code IS this builder, including inside the event handlers written there:
   * `get score` in a click handler landed on the builder and threw
   * "world.get is not a function" (specs/WORLD_STATE.md).
   */
  get<T>(property: Property<T>): T {
    return this.getWorld().get(property);
  }

  /**
   * What is near a place. See {@link World.actorsNear}.
   *
   * Forwarded rather than deferred, like `get` and for the same reason: it
   * hands back a value out of the world instead of telling it something. And it
   * has to be here at all because the Main Screen's code may ask — `start scene`, then
   * "is anything solid where this door opens" — which is a question about the
   * actors the scene just placed.
   */
  actorsNear(
    at: {x: number; y: number},
    radius: number,
    only?: Parameters<World['actorsNear']>[2],
    sameSpaceAs?: Actor,
  ): Actor[] {
    return this.getWorld().actorsNear(at, radius, only, sameSpaceAs);
  }

  /**
   * Play an effect across the whole viewport. See {@link World.addEffect}.
   *
   * The World counterpart to `ActorBuilder.addEffect`: that one filters one
   * actor's own pixels, this one filters everything the camera has drawn — the
   * underwater distortion covering the whole view, rather than a wobble on one
   * fish. Same document, same parameters; only the surface it lands on differs.
   */
  addEffect(
    path: string,
    document: EffectDocument,
    values?: AppliedEffectSpec['values'],
  ): this {
    return this.defer('addEffect', path, document, values);
  }

  /** Stop an effect covering the whole view. See {@link World.removeEffect}. */
  removeEffect(path: string): this {
    return this.defer('removeEffect', path);
  }

  /** Play an effect across the whole screen. See {@link World.addScreenEffect}. */
  addScreenEffect(
    path: string,
    document: EffectDocument,
    values?: AppliedEffectSpec['values'],
  ): this {
    return this.defer('addScreenEffect', path, document, values);
  }

  /** Stop an effect across the screen. See {@link World.removeScreenEffect}. */
  removeScreenEffect(path: string): this {
    return this.defer('removeScreenEffect', path);
  }

  /** Draw an image behind everything (BACKGROUNDS.md). */
  setBackground(sprite: string | undefined, layer = DEFAULT_LAYER_ID): this {
    return this.defer('setBackground', sprite, layer);
  }

  /**
   * Play a sound once. See {@link World.playSound}.
   *
   * NOT deferred, alone among these, and that is the whole of "building a world
   * drops its sounds" (specs/SOUND.md). The log is replayed into every world
   * this description makes — a throwaway for a thumbnail, the `incoming` one a
   * rebuild is compared against — so a logged one-shot would sound again every
   * time the picker refreshed. It goes straight to the world instead, where the
   * driver's next drain finds it or nothing does.
   *
   * ONE EDGE, and it is written down rather than guarded. `requireNoActors`
   * DISCARDS a built world when a declaration arrives late and no actor has
   * been placed yet, so a `play sound` followed by a `use animations` in the
   * same setup body would queue into a world that is then thrown away. Not
   * reachable from blocks: the generator emits every declaration in the world
   * block's prologue and hoists the layers, so nothing in a body can precede
   * one. If that ever stops being true, the fix is a pending list on the
   * builder that `getWorld` flushes — deliberately not built now, because it is
   * a second queue for a case nobody can reach.
   */
  playSound(sound: string): this {
    this.getWorld().playSound(sound);
    return this;
  }

  /**
   * Stop everything making a noise. See {@link World.stopSounds}.
   *
   * Straight to the world and NOT logged, for the reason `playSound` gives: it
   * is a moment, and a moment in the log happens again every time this
   * description makes a world.
   *
   * The track it clears is the RUNNING world's. A `set music to` in the same
   * setup is logged and says what a world built from this description starts
   * with, which is what it should say — "the music this world has" is a
   * property of the description; "and now everything stops" is something that
   * happened.
   */
  stopSounds(): this {
    this.getWorld().stopSounds();
    return this;
  }

  /**
   * Pause, resume, and ask — the world's own (`World.pause`), reachable from
   * the builder because a block may say them under `when this screen loads` as
   * well as in a handler: a world that opens on its title screen starts paused.
   */
  pause(): this {
    this.getWorld().pause();
    return this;
  }

  resume(): this {
    this.getWorld().resume();
    return this;
  }

  isPaused(): boolean {
    return this.getWorld().isPaused();
  }

  /**
   * The world's memory (`World.save` and the rest), straight through: each
   * answers something a block under `when this screen loads` may branch on,
   * and a logged call has no answer to give.
   */
  save(name: string): boolean {
    return this.getWorld().save(name);
  }

  recall(name: string): boolean {
    return this.getWorld().recall(name);
  }

  forget(name: string): boolean {
    return this.getWorld().forget(name);
  }

  rememberActors(actors: Iterable<Actor>, name: string): boolean {
    return this.getWorld().rememberActors(actors, name);
  }

  recallActors(name: string, layer?: string): Actor[] {
    return this.getWorld().recallActors(name, layer);
  }

  /**
   * The world's spaces, forwarded (specs/VIEWPORT_PLAN.md): a scene registered by
   * id, a scene loaded into a Viewport or taken out of it, and the actor in
   * hand a generated loop keeps. All of them are said in handlers, where
   * `world` is the live World, and under `when this screen loads`, where it is
   * this.
   */
  defineScene(key: string, scene: WorldScene, name?: string): this {
    scene = this.lentScreen(key, scene);
    // Declarative, like `define`: recorded, and handed over with the
    // templates whenever the world is asked to load anything — so a world
    // that registers its scenes before it is built is not built early by it.
    this.scenes.set(key, scene);
    if (name !== undefined) {
      this.sceneNames.set(key, name);
    }
    if (this.built) {
      this.built.defineScene(key, scene, name, this.worldScenes.has(key));
    }
    return this;
  }

  /**
   * Register a scene the host supplies (`lendScenes`) under its id, with what it
   * is called and the script its module compiled. One not supplied is an
   * empty scene, so it still loads.
   */
  nameScene(key: string, name: string, script?: WorldScene['script']): this {
    const scene = WorldBuilder.scenes?.[key] ?? {actors: []};
    this.worldScenes.add(key);
    return this.defineScene(key, script ? {...scene, script} : scene, name);
  }

  /**
   * A screen with the placements the host lent under its id; as compiled,
   * its placements are cut to what its code names (`projectScenes`). One not
   * lent is as compiled.
   */
  lentScreen(key: string, scene: WorldScene): WorldScene {
    const lent = WorldBuilder.scenes?.[key];
    return lent ? {...scene, actors: lent.actors} : scene;
  }

  /** The World's scene, replaced — the scene a Main Screen says it starts with. */
  startScene(scene: WorldScene | string, layer?: string): Actor[] {
    return this.readyWorld().startScene(scene, layer);
  }

  /** See {@link World.startNextScene}. */
  startNextScene(): boolean {
    return this.readyWorld().startNextScene();
  }

  /** See {@link World.worldSceneIs}. */
  worldSceneIs(named: string): boolean {
    return this.readyWorld().worldSceneIs(named);
  }

  /** See {@link World.onLastWorldScene}. */
  onLastWorldScene(): boolean {
    return this.readyWorld().onLastWorldScene();
  }

  /** See {@link World.restartScene}. */
  restartScene(): boolean {
    return this.readyWorld().restartScene();
  }

  /** The screen's own placements. See {@link World.loadScreen}. */
  loadScreen(scene: WorldScene, layer?: string): Actor[] {
    return this.readyWorld().loadScreen(scene, layer);
  }

  enter(subject: Actor | Camera): void {
    this.getWorld().enter(subject);
  }

  leave(): void {
    this.getWorld().leave();
  }

  withActor<T>(subject: Actor | Camera, fn: () => T): T {
    return this.getWorld().withActor(subject, fn);
  }

  /**
   * Play a track. See {@link World.setMusic}.
   *
   * Deferred and COLLAPSED, like `set`: music has one value and the last write
   * wins, so replaying a hundred of them and replaying the last are the same
   * world.
   */
  setMusic(track: string | undefined): this {
    const existing = this.log.find(call => call.name === 'setMusic');
    if (existing) {
      existing.args = [track] as OpArgs<'setMusic'>;
      if (this.built) {
        apply(this.built, existing);
      }
      return this;
    }
    return this.defer('setMusic', track);
  }

  /**
   * Say which theme this world's interface is painted in.
   *
   * DEFERRED LIKE THE REST, because the Main Screen's theme is said as the
   * game is built, against the builder. It is also legal in a
   * handler, where it runs against the live World — which is how a project
   * could change theme mid-game if it wanted to, though nothing offers a
   * reason to yet (specs/STYLES_PLAN.md).
   */
  useTheme(document: unknown): this {
    return this.defer('useTheme', document);
  }

  /** Register a theme by path. See {@link World.defineTheme}. */
  defineTheme(path: string, document: unknown): this {
    return this.defer('defineTheme', path, document);
  }

  /** Register one of the world's own events by name. See {@link World.defineEvent}. */
  defineEvent(name: string, event: GameEvent): this {
    return this.defer('defineEvent', name, event);
  }

  /** Set the color behind the backdrop. See {@link World.setBackgroundColor}. */
  setBackgroundColor(color: ColorValue): this {
    return this.defer('setBackgroundColor', color);
  }

  /** The screen's own color, size and backgrounds, which its data says. */
  setScreenColor(color: ColorValue): this {
    return this.defer('setScreenColor', color);
  }

  setScreenSize(columns: number, rows: number): this {
    return this.defer('setScreenSize', columns, rows);
  }

  setScreenBackground(sprite: string | undefined): this {
    return this.defer('setScreenBackground', sprite);
  }

  setScreenBackgroundRepeat(repeat: boolean): this {
    return this.defer('setScreenBackgroundRepeat', repeat);
  }

  setScreenBackgroundOffset(offset: Vector): this {
    return this.defer('setScreenBackgroundOffset', offset);
  }

  /** Slide a layer's background. See {@link World.setBackgroundOffset}. */
  setBackgroundOffset(offset: Vector, layer = DEFAULT_LAYER_ID): this {
    return this.defer('setBackgroundOffset', offset, layer);
  }

  /** Tile a layer's background rather than stretching it. */
  setBackgroundRepeat(repeat: boolean, layer = DEFAULT_LAYER_ID): this {
    return this.defer('setBackgroundRepeat', repeat, layer);
  }

  /**
   * Play an effect on the backdrop's own pixels, not on the whole camera.
   *
   * @param path     the effect's module path (`effects/ripple`)
   * @param document the parsed `.effect` file, imported as JSON by the bundler
   * @param values   values for the effect's declared parameters, by parameter id
   * @param layer    which layer's background; the default is the one the
   *                 blocks address
   */
  addBackgroundEffect(
    path: string,
    document: EffectDocument,
    values?: AppliedEffectSpec['values'],
    layer = DEFAULT_LAYER_ID,
  ): this {
    return this.defer('addBackgroundEffect', path, document, values, layer);
  }

  /** Stop an effect on the backdrop. Removing one not playing is a no-op. */
  removeBackgroundEffect(path: string, layer = DEFAULT_LAYER_ID): this {
    return this.defer('removeBackgroundEffect', path, layer);
  }

  /** Play an effect on a whole layer. See {@link World.addLayerEffect}. */
  addLayerEffect(
    path: string,
    document: EffectDocument,
    values?: AppliedEffectSpec['values'],
    layer = DEFAULT_LAYER_ID,
  ): this {
    return this.defer('addLayerEffect', path, document, values, layer);
  }

  /** Stop an effect on a whole layer. Removing one not playing is a no-op. */
  removeLayerEffect(path: string, layer = DEFAULT_LAYER_ID): this {
    return this.defer('removeLayerEffect', path, layer);
  }

  /** Turn one knob of an effect on a place. See {@link World.setPlaceEffectValue}. */
  setPlaceEffectValue(
    place: EffectPlaceKind,
    path: string,
    knob: string,
    value: EffectKnobValue,
    layer?: string,
  ): this {
    return this.defer('setPlaceEffectValue', place, path, knob, value, layer);
  }

  /** How far from the camera a layer is. See {@link World.setLayerDepth}. */
  setLayerDepth(depth: number, layer?: string): this {
    return this.defer('setLayerDepth', depth, layer);
  }

  /** Move the screen's camera. See {@link World.setCameraPosition}. */
  setCameraPosition(position: Vector): this {
    return this.defer('setCameraPosition', position);
  }

  /** The screen's camera. See {@link World.camera}. */
  camera(): Camera {
    return this.getWorld().camera();
  }

  /** A Viewport's one camera. See {@link World.cameraOf}. */
  cameraOf(viewport: Actor | undefined): Camera | undefined {
    return this.getWorld().cameraOf(viewport);
  }

  /** Set up a Viewport's camera. See {@link World.setViewportCamera}. */
  setViewportCamera(
    viewport: Actor,
    init: Parameters<World['setViewportCamera']>[1],
  ): Camera {
    return this.getWorld().setViewportCamera(viewport, init);
  }

  /**
   * How big the world is. See {@link World.sceneBounds}.
   *
   * Builds the world, because it hands back a value out of it rather than
   * telling it something — the same family as `camera` and `actors`. Read
   * before any scene is loaded it is one screen, which is the truth about a world
   * with nothing placed in it.
   */
  sceneBounds(): Vector {
    return this.getWorld().sceneBounds();
  }

  /**
   * Say how big the world is, in tiles. See {@link World.setSceneSize}.
   *
   * The SAME NAME the live World uses, deliberately: a world's size is as
   * answerable while it runs as while it is described, so `set size of scene`
   * generates one call that works either side of the seam. A builder-only name
   * would have made the block throw the moment it appeared anywhere but a
   * screen's setup.
   *
   * Deferred, like every other statement about the world rather than about its
   * construction, so it replays into a world rebuilt from this description.
   * A size declared once and then lost on the next rebuild would be a camera
   * that stopped moving for no reason a learner could see.
   */
  setSceneSize(columns: number, rows: number): this {
    return this.defer('setSceneSize', columns, rows);
  }

  /**
   * Say how much of the world is on screen at once, in tiles. See
   * {@link World.setViewSize}.
   *
   * Deferred and same-named for the reasons above: it is a statement about the
   * world rather than about its construction, and one lost on the next rebuild
   * would be a level that fits the screen until the moment it is reloaded.
   */
  setViewSize(columns: number, rows: number): this {
    return this.defer('setViewSize', columns, rows);
  }

  /** Somewhere in the scene, at random. See {@link World.randomPlace}. */
  randomPlace(): Vector {
    return this.getWorld().randomPlace();
  }

  /**
   * Game seconds so far. See {@link World.time}.
   *
   * Zero while a world is being described, and honestly so: nothing has ticked
   * yet. Present rather than builder-forbidden because the block is a plain
   * reporter a learner may reasonably drop into the Main Screen's code, and answering
   * "no time has passed" is better than a method that is not there.
   */
  time(): number {
    return this.getWorld().time();
  }

  /** How big the view is. See {@link World.viewSize}. */
  viewSize(): Vector {
    return this.getWorld().viewSize();
  }

  /**
   * The actors in the world, as it stands. See {@link World.actors}.
   *
   * Builds the world for the reason `camera` does. Read before anything is
   * placed this is empty, which is the truth rather than an error: `first actor
   * of type ⟨Player⟩` above `start scene` finds none because at that point there
   * are none.
   */
  get actors(): World['actors'] {
    return this.getWorld().actors;
  }

  /**
   * The world this describes, built on first use and returned unchanged after.
   *
   * Memoized on purpose, and the preview depends on it: an unchanged project
   * re-imports to the same module instance, so the same builder hands back the
   * world that is already running, and the preview can tell there is nothing to
   * reload (worldPreviewWorkerManager, specs/EFFECTS_PLAN.md §13).
   */
  getWorld(): World {
    if (!this.built) {
      this.built = this.instantiate();
    }
    return this.built;
  }

  /**
   * Place one actor now, and hand it back so the caller can set values on it.
   *
   * `layer` names one declared by {@link defineLayer}; omitted, or naming one
   * that is not there, it is the default layer (see `World.addActor`).
   */
  addActor(
    builder: ActorBuilder,
    id?: string,
    type?: string,
    layer?: string,
  ): Actor {
    // Straight through: the live World does the whole job, so one block gets
    // the same behavior whichever it lands on (see `World.addActor`).
    return this.getWorld().addActor(builder, id, type, layer);
  }

  /** Move an actor onto another layer. See {@link World.moveToLayer}. */
  moveToLayer(actor: Actor, layer: string): boolean {
    return this.getWorld().moveToLayer(actor, layer);
  }

  /** Put an actor where another is, on its layer. See {@link World.moveTo}. */
  moveTo(actor: Actor, target: Actor): boolean {
    return this.getWorld().moveTo(actor, target);
  }

  /** The name of an actor's layer. See {@link World.layerOf}. */
  layerOf(actor: Actor): string {
    return this.getWorld().layerOf(actor);
  }

  /** Whether an actor is on a layer. See {@link World.isInLayer}. */
  isInLayer(actor: Actor, layer: string): boolean {
    return this.getWorld().isInLayer(actor, layer);
  }

  /** Every actor on a layer. See {@link World.actorsInLayer}. */
  actorsInLayer(layer: string): Actor[] {
    return this.getWorld().actorsInLayer(layer);
  }

  /**
   * Remove one actor. See {@link World.removeActor}.
   *
   * Direct, not logged, for the reason `addActor` is: actors are not part of
   * the description. `instantiate` replays the log into a world with nothing
   * placed in it, so a recorded removal would be a call about an actor that
   * world never had.
   */
  removeActor(actor: Actor | string): boolean {
    return this.getWorld().removeActor(actor);
  }

  /** Play a one-shot effect on placed actors. See {@link World.playEffectOn}. */
  playEffectOn(...args: Parameters<World['playEffectOn']>): void {
    this.getWorld().playEffectOn(...args);
  }

  /**
   * Place the actors a Scene describes. See {@link World.loadScene}.
   *
   * Named as the World names it, because one block calls whichever object it
   * lands on: `start scene` means the same under `when this screen loads` and in a
   * handler. What this adds is the REGISTRY — a builder's
   * `define` records templates before there is a world to record them in, so
   * they are handed over here, on the way past.
   */
  loadScene(scene: WorldScene, layer?: string): Actor[] {
    return this.readyWorld().loadScene(scene, layer);
  }

  /** Hear an actor's event through a subject. See {@link World.onSubject}. */
  onSubject(
    subject: (world: World) => ActorValue | undefined,
    event: GameEvent,
    handler: EventHandler,
  ): this {
    return this.defer('onSubject', subject, event, handler);
  }

  /** Put a screen on the stack. See {@link World.showScreen}. */
  showScreen(path: string): Actor[] {
    return this.readyWorld().showScreen(path);
  }

  /** Take the top screen off. See {@link World.goBack}. */
  goBack(): boolean {
    return this.readyWorld().goBack();
  }

  /**
   * The world, with every template and scene this builder was told about
   * handed over — what any load needs first.
   */
  private readyWorld(): World {
    const world = this.getWorld();
    for (const [type, builder] of this.types) {
      world.define(type, builder);
    }
    for (const [key, scene] of this.scenes) {
      world.defineScene(
        key,
        scene,
        this.sceneNames.get(key),
        this.worldScenes.has(key),
      );
    }
    return world;
  }

  /**
   * The rules this world runs under: what it asked for, over the foundation.
   *
   * Space and Appearance are not asked for. They are the two the engine
   * provides because a rule CANNOT provide them — a position is not something
   * a rule can invent, and animation reads sprite sheets the language cannot
   * see (builtinMeta) — so no world can meaningfully be without them, and
   * making a learner say `use rule Has Space` is asking them to affirm a
   * tautology before their game will run. `use rule` is left meaning what it
   * says: a mechanic in play, which is a choice.
   *
   * An explicit rule of the same id WINS. That is what keeps the foundation
   * from being a trap: eject Appearance into an authored `.rule` and name it,
   * and the world runs the learner's version rather than silently running the
   * built-in one it shadows.
   */
  private rulesInPlay(): Rule[] {
    const claimed = new Set(this.rules.map(rule => rule.id));
    return [
      ...FOUNDATION_RULES.filter(rule => !claimed.has(rule.id)),
      ...this.rules,
    ];
  }

  /**
   * Build a NEW World from this description: construct, then replay the log.
   *
   * Distinct from `getWorld`, which memoizes: this is for callers that want a
   * throwaway (the thumbnail renderer builds one per picker refresh, and tests
   * build many). Two worlds made this way are independent — the log holds the
   * arguments a call was given, and the World copies what it stores (a Vector,
   * a color), so replaying it twice shares nothing.
   */
  /**
   * Declare state this WORLD carries — a score, a level number, a flag.
   *
   * `ActorBuilder.defineProperty`'s exact sibling, and the same bargain one
   * level up: the shorthand for state that belongs to nothing shareable. A rule
   * is still the answer when the state IS a mechanic — something another
   * project would import — and this is for the case where it is one world's
   * business and a `.rule` file is more ceremony than the thing deserves.
   *
   * NO RULE IS INVENTED. The World's store is otherwise seeded from the rules
   * in play, and an earlier reading synthesized one per world to hold these.
   * That works, and it is wrong for the reason `ActorBuilder` gives about
   * traits: a rule is imported, shared, and named by `use rule`, and this is
   * none of those — it would put a rule the learner never wrote into
   * `activeRules()`, into the rules panel, and into the count on their world
   * block. So the World seeds these slots directly instead.
   */
  defineProperty<T>(
    id: string,
    type: PropertyType,
    defaultValue: T,
    opts: {readonly?: boolean; name?: string} = {},
  ): Property<T> {
    const property: Property<T> = {
      id,
      type,
      default: defaultValue,
      readonly: opts.readonly ?? false,
      name: opts.name,
      scope: 'world',
      // The world that declared it, which is what an error about a missing slot
      // needs to name. `ownerKind` says there is no rule to point at rather
      // than leaving a reader to infer it from the id.
      ownerId: this.id,
      ownerKind: 'world',
    };
    this.own.push(property as Property<unknown>);
    // A world already built keeps running: declaring a property is something a
    // module does as it loads, and the world may have been made by an earlier
    // line of it (`getWorld`).
    this.built?.defineOwnProperty(property, defaultValue);
    return property;
  }

  /** The state this world declared for itself, for the World to seed. */
  get ownProperties(): readonly Property<unknown>[] {
    return this.own;
  }

  instantiate(): World {
    const world = new World({
      id: this.id,
      name: this.name,
      rules: this.rulesInPlay(),
      layers: this.layers.map(layer => ({...layer})),
      ownProperties: this.own,
    });
    if (WorldBuilder.storage) {
      world.useStorage(WorldBuilder.storage);
    }
    // What was recorded before it existed — every template, every scene — so a
    // Viewport placed under `when this screen loads` finds its scene registered
    // on the first tick (`World.showHeldScene`).
    //
    // BEFORE THE LOG, which is the whole of why this is here rather than
    // around the call that builds the world. A deferred call may NEED one of
    // them: `show screen ⟨screens/home⟩` in a world's body shows a screen by
    // path, and `add actor ⟨Coin⟩` needs the template. Replayed
    // against a world that has not been told, each one quietly does nothing —
    // no throw, no empty scene, just a screen that never appears. That is how
    // the Notes fixture opened on a blank world (specs/APPS.md).
    for (const [type, builder] of this.types) {
      world.define(type, builder);
    }
    for (const [key, scene] of this.scenes) {
      world.defineScene(
        key,
        scene,
        this.sceneNames.get(key),
        this.worldScenes.has(key),
      );
    }
    for (const call of this.log) {
      apply(world, call);
    }
    return world;
  }
}

/** Make a recorded call on a world. */
function apply(world: World, call: OpCall): void {
  const method = world[call.name] as (...args: unknown[]) => unknown;
  method.apply(world, call.args as unknown[]);
}
