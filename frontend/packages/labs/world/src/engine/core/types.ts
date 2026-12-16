// Shared value-object shapes for the engine. These are pure data + function
// references, no behavior — the behavior lives on the World/Actor/Trait classes.
// Type-only imports keep this module free of runtime cycles.

import type {EffectDocument} from '../../effect/model/types';

import type {Actor} from './Actor';
import type {Trait} from './Trait';
import type {World} from './World';

/**
 * An effect applied to something that is drawn (specs/EFFECTS_PLAN.md §3).
 *
 * The engine carries this from the builder to `renderSnapshot` and does nothing
 * else with it: an effect declares no property, runs no step, and reads nothing
 * from the world. It is appearance-of-the-drawing, which is why it lives here
 * rather than as a Trait. Turning the graph into a shader happens in the driver,
 * where Phaser is — the `EffectDocument` import above is type-only and erased,
 * so the bundled engine never pulls in the compiler.
 */
export interface AppliedEffectSpec {
  /**
   * The effect's module path (`effects/ripple`), which is its identity.
   *
   * The driver registers one shader render node per path, so twenty actors
   * sharing an effect compile and upload one program. The document's `name` is
   * the learner's label and is not unique; the path is.
   */
  readonly path: string;
  readonly document: EffectDocument;
  /**
   * Values for the effect's declared parameters, keyed by `EffectParameter.id`.
   *
   * Absent or partial is normal: anything unsupplied falls back to the
   * parameter's own default when the driver builds the uniforms. Kept opaque
   * here like the document — the engine never reads a shader knob.
   */
  readonly values?: Readonly<
    Record<string, number | number[] | boolean | string>
  >;
  /** How many times it has been played from its start; the driver restarts it when this moves. */
  readonly plays?: number;
}

/**
 * The kinds a Property can hold. A `vector` (directional — velocity, force,
 * gravity's direction) and a `point` (an independent x/y pair — a scale, a size,
 * a position) are both stored as `Vector` instances; they differ only in how the
 * Blockly editor presents them (an arrow-grid field vs. two plain number inputs).
 */
export type PropertyType =
  | 'number'
  /**
   * A number that is a DIRECTION, in degrees — 0 points right, 90 points down.
   *
   * A number as far as the engine is concerned: `rotation` is set to one, read
   * as one, tweened as one, and every piece of arithmetic accepts it. What the
   * separate name buys is the same thing `color` buys — the two places that ask
   * what a property IS want a different answer for an angle. A call site's
   * socket starts with a dial you can point rather than four characters to
   * type, and the scene editor's inspector can show the same.
   *
   * The convention is the engine's own, so nothing converts: it is the angle
   * `Vector.angle()` reports and `Vector.fromAngle` takes.
   */
  | 'angle'
  | 'boolean'
  | 'string'
  /**
   * A color, held as `#rrggbb`.
   *
   * A string as far as the engine is concerned — `core/color` converts, and
   * every color block a learner meets produces exactly this spelling. It is
   * its own type anyway, because the two places that ask what a property IS
   * both want a different answer for a color than for words: a block's socket
   * takes a swatch rather than a text box, and the scene editor's inspector shows
   * a picker rather than six characters to type by hand.
   */
  | 'color'
  /**
   * One of the project's pictures, by file name (`player.png`).
   *
   * A string to the engine, as a color is, and its own type for the same
   * reason: a socket takes a picture rather than words, and an inspector
   * offers the project's pictures rather than a box to type a file name in.
   * What a drawn actor draws with `draw image` (specs/ACTORS_AS_DATA_PLAN.md,
   * step 4).
   */
  | 'picture'
  | 'vector'
  | 'point'
  /**
   * A vector a call site EDITS as an x and a y and accepts as a whole.
   *
   * Not a third two-number type — what arrives is a `Vector`, and every rule
   * that reads one reads it the same way. It is the drawing that differs, and
   * it is the only one of the three that gives up nothing: `vector`'s literal
   * is an arrow grid, which says direction rather than place, and `point` is
   * two independent number sockets that nothing reporting a vector can be
   * plugged into (`blockly/domainBlocks.typedValueInputs`).
   *
   * Authored only, by `let position` in a `define block`'s arguments row. No
   * engine rule declares one; they were written before there was a difference.
   */
  | 'position'
  /**
   * Actors — one, several, or none (`ActorValue`).
   *
   * The kind that is not plain data, and the only one a rule may hold another
   * actor in: a contact set, a group, whatever a rule works out about who is
   * where (specs/COLLISION.md). Two things follow, both on this type rather
   * than on any rule that uses it:
   *
   *   - it is NEVER snapshotted. `World.snapshot()` is compared by
   *     stringifying, an Actor holds the world and the world holds its actors,
   *     so this would throw — and a set of actors worked out this tick is
   *     scratch, not state a hot reload should carry across a rebuild.
   *   - it defaults to none, because "no actors yet" is the only sensible
   *     starting value for one.
   */
  | 'actors'
  /**
   * A list of plain values: numbers, words, or vectors (specs/LISTS.md).
   *
   * The types that let the language hold TWO of something. Everything above is
   * one of a thing, and `actors` is the one list there was — so a high score
   * table, a script's lines, and a stack of places each had to be spelled as a
   * fixed set of named slots, which is what `rules/history` is.
   *
   * THREE TYPES RATHER THAN ONE, and the difference is what a stored one holds
   * rather than what a socket takes: a socket says `List` and no more, because
   * a check cannot say "list of numbers" without generics and a lab that
   * promised it would be spending its complexity on a lie. What the type is for
   * is the two places a stored list has to say what it is — its default (an
   * empty list of the right shape) and the scene editor's inspector, which draws
   * a number differently from a word.
   *
   * SNAPSHOTTED, unlike `actors`, and that is the whole reason this is worth
   * having as state rather than only as a value. A list of plain data has no
   * cycle in it: it stringifies, so a hot reload carries it; it compares, so a
   * reload PATCHES it live; and it is authorable as data. An actor list can be
   * none of those (see `'actors'` above).
   */
  | 'numbers'
  | 'words'
  | 'vectors'
  /** Places, as `{x, y}`: a path's points, say. */
  | 'points'
  /**
   * ONE actor, or none.
   *
   * Stored exactly as `'actors'` is, a list, and different only in what it SAYS
   * — which is what the blocks around it are generated from. A contact set is a
   * list and gets `add … to` / `remove … from`; a camera's actor to follow is
   * not, and those blocks around it would offer a learner a second actor to
   * follow that nothing would ever read.
   *
   * Narrowed on the way in (`Traited.set`) rather than trusted: nothing stops
   * `set actor to follow to ⟨any Player⟩`, and in a game with one player that
   * is a reasonable thing to write, so taking one of them is the reasonable
   * answer. Readers still go through `WorldLab.one` for the paths that do not
   * come through the store.
   *
   * Never snapshotted, for `'actors'` reasons: an actor reaches the world.
   */
  | 'actor';

/**
 * The kinds an Action parameter or query argument can take. A superset of
 * {@link PropertyType}: it also admits `'actor'`, so a rule can declare a query
 * (or action) whose argument is another actor — e.g. Collision's "is a touching
 * b?" predicate. Properties never hold an actor, so {@link PropertyType} stays
 * the narrower kind for stored state.
 */
export type ArgType = PropertyType | 'actor';

/**
 * A typed slot of state on the World (scope 'world') or an Actor (scope
 * 'actor'). Identity is the object itself: the property store is keyed by the
 * Property reference, so `world.get(StrengthProperty)` needs no string lookup.
 * The generic `T` carries the value type through `get`/`set`.
 */
export interface Property<T = unknown> {
  readonly id: string;
  readonly type: PropertyType;
  readonly default: T;
  /** Writable only inside the owning rule's Step (advisory in the prototype). */
  readonly readonly: boolean;
  /** Localizable label for the Blockly surface; falls back to `id`. */
  readonly name?: string;
  /** A number an editor shows and takes as a percent: 1 is 100. */
  readonly unit?: 'percent';
  /** A `points` property the scene editor draws as a path from the actor. */
  readonly path?: {readonly loops?: string};
  readonly scope: 'world' | 'actor';
  /**
   * Rule id (world-scoped), Trait id (actor-scoped), or the id of the actor
   * KIND that declared it for itself (`ActorBuilder.defineProperty`).
   */
  readonly ownerId: string;
  /**
   * What kind of thing `ownerId` names, when it is not a rule or a trait.
   *
   * Absent for everything declared the ordinary way, which is why it reads as
   * "owned by a rule or trait" — the shape every property had before an actor
   * could declare one. Present only so an error about a missing slot can say
   * something true instead of asking whether a trait that does not exist has
   * been applied. `'world'` is the same shorthand one level up: state a WORLD
   * carries with no rule to carry it (specs/WORLD_STATE.md).
   */
  readonly ownerKind?: 'actor' | 'world';
}

/**
 * One argument an Action takes, described so the Blockly surface can generate a
 * typed value input for it (the action-block analogue of a {@link Property}'s
 * type). `apply`'s positional args line up with this list in order.
 */
export interface ActionParam {
  readonly name: string;
  readonly type: ArgType;
  /** Seed value for the block's input; falls back to a type zero when absent. */
  readonly default?: unknown;
}

/** A world-scoped method that mutates world state and returns nothing. */
export interface WorldAction {
  readonly id: string;
  readonly name?: string;
  readonly ownerId: string;
  /** The action's arguments, in `apply` order (empty/absent = no arguments). */
  readonly params?: readonly ActionParam[];
  readonly apply: (world: World, ...args: unknown[]) => void;
}

/** An actor-scoped method that mutates one actor's state. */
export interface ActorAction {
  readonly id: string;
  readonly name?: string;
  readonly ownerId: string;
  /** The action's arguments, in `apply` order (empty/absent = no arguments). */
  readonly params?: readonly ActionParam[];
  readonly apply: (actor: Actor, ...args: unknown[]) => void;
}

/** An actor-scoped read, typically a boolean ("is falling?"). */
export interface Query<T = unknown> {
  readonly id: string;
  readonly name?: string;
  readonly ownerId: string;
  /** The value kind this returns, so the Blockly surface can offer a block for
   * it (the query analogue of a {@link Property}'s type); absent = not surfaced. */
  readonly returns?: PropertyType;
  /** The arguments this query takes, in `evaluate` order (after `actor`) — the
   * actor-scoped analogue of a {@link WorldQuery}'s params. Absent/empty =
   * nullary. */
  readonly params?: readonly ActionParam[];
  readonly evaluate: (actor: Actor, ...args: unknown[]) => T;
}

/**
 * A world-scoped read a rule answers over the whole world — the query analogue
 * of {@link WorldAction}. Invoked via `world.query(query, ...args)`; e.g. the
 * Collision rule's "which actors is this one touching?" scans every actor and so
 * needs the world, which an actor-scoped {@link Query} does not receive.
 */
export interface WorldQuery<T = unknown> {
  readonly id: string;
  readonly name?: string;
  readonly ownerId: string;
  /** The value kind this returns, for the Blockly surface (absent = not
   * surfaced, e.g. Collision's `TouchingQuery` returns an actor list). */
  readonly returns?: PropertyType;
  /**
   * The arguments this query takes, in `evaluate` order (after `world`) — the
   * query analogue of a {@link WorldAction}'s params. Lets the Blockly surface
   * generate a typed socket per argument: e.g. the "is %1 touching %2?"
   * predicate declares two `actor` params. Absent/empty = a nullary query.
   */
  readonly params?: readonly ActionParam[];
  readonly evaluate: (world: World, ...args: unknown[]) => T;
}

/**
 * A signal a Step can raise; an Actor elects to respond via `actor.on`. Named
 * `GameEvent` to avoid colliding with the DOM `Event` in engine code and in the
 * generated `.d.ts`. Learners reference the value, not this type name.
 */
export interface GameEvent {
  readonly id: string;
  readonly name?: string;
  readonly ownerId: string;
  /**
   * The property whose changes this event says, for one the World raises
   * itself (`ActorBuilder.defineChange`); absent for every other event.
   */
  readonly watches?: Property;
  /**
   * What the actor it happened to is called in a handler's words, where
   * `subject actor` says less: `created` for `is created`.
   */
  readonly subjectName?: string;
  /**
   * How a hat says it, with the values it carries, for one written in the
   * engine: as a rule's designed event says its own (`EventMeta.parts`).
   */
  readonly parts?: readonly EventPart[];
}

/** One piece of an engine event's phrasing: words, or a value it carries. */
export type EventPart =
  | {readonly kind: 'label'; readonly text: string}
  | {
      readonly kind: 'param';
      readonly name: string;
      readonly type: string;
      /** Said after its choice, not before: `⟨(any)⟩ edge`. */
      readonly wordAfter?: boolean;
    };

/**
 * Somewhere a world can remember things between runs (specs/SAVING_PLAN.md).
 *
 * The three methods of the browser's `Storage` this needs, named as an
 * interface so the engine depends on the SHAPE and not on a browser: the
 * driver lends the real one, a test lends a Scene, and a headless world is lent
 * nothing at all.
 */
export interface WorldStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Handler an Actor registers for a GameEvent; runs after the tick.
 *
 * The values after the subject are what the event carries — one per value its
 * signature names, in its order (specs/EVENT_VALUES_PLAN.md). A handler
 * written for an event that carries one takes one, which is every handler the
 * rule library registers.
 */
export type EventHandler = (
  world: World,
  actor: Actor,
  ...values: readonly unknown[]
) => void;

/**
 * A handler for an event that is about the WORLD rather than about an actor.
 *
 * An event belongs to whatever it is about, the way a property does: declared
 * under a trait it is an actor's ("this actor started falling"), declared on
 * the rule it is the world's ("a key went down"). The second has no actor to
 * hand a handler, and pretending otherwise is what made `rules/input` raise its
 * key events once per actor per frame just to have somebody to raise them for.
 */
export type WorldEventHandler = (
  world: World,
  ...values: readonly unknown[]
) => void;

/**
 * Where a Step sits in the per-tick order. `before`/`after` anchor to another
 * rule's Step; `first`/`last` pin to the ends; `free` is unordered. The
 * Scheduler turns these constraints into a total order (and rejects cycles).
 */
export type StepOrder =
  | {readonly kind: 'first' | 'last' | 'free'}
  | {readonly kind: 'before' | 'after'; readonly anchor: Step}
  /**
   * In a named moment of the frame (core/phases).
   *
   * What a rule says when it knows what KIND of work it does — "this is a
   * force" — rather than who it runs next to. `before`/`after` name a
   * neighbor, which a rule can only do if it knows one; every stock rule but
   * two had to, and naming Physics to say you are gravity is the wrong
   * dependency for a learner to have to discover.
   */
  | {readonly kind: 'phase'; readonly phase: string};

export type StepFn = (world: World, delta: number) => void;

/** One per-tick routine contributed by a Rule. */
export interface Step {
  readonly id: string;
  readonly ownerId: string;
  readonly order: StepOrder;
  readonly run: StepFn;
}

/**
 * A built, immutable Rule — a law of the world. Produced by `RuleBuilder.build`.
 * The records are keyed by member id so both `rule.traits.movable` and a
 * directly-exported trait reference the same object.
 */
export interface Rule {
  readonly id: string;
  /** What the rule IS — "Gravity". Names its toolbox category, and identifies it. */
  readonly name: string;
  /**
   * What using it GIVES a world — "Has Gravity".
   *
   * A rule reads two ways round: as a thing ("open Gravity and change it") and
   * as something a world has ("this world has gravity"). The category wants the
   * first, `use rule` wants the second, and one string cannot be both without
   * reading badly in one of them.
   */
  readonly ability: string;
  readonly requires: readonly Rule[];
  readonly properties: Readonly<Record<string, Property>>;
  readonly actions: Readonly<Record<string, WorldAction>>;
  readonly queries: Readonly<Record<string, WorldQuery>>;
  readonly events: Readonly<Record<string, GameEvent>>;
  readonly traits: Readonly<Record<string, Trait>>;
  readonly steps: Readonly<Record<string, Step>>;
}
