// A World is the encapsulation of the laws (Rules) in play (GLOSSARY.md). The
// instance holds the reference-counted rule set, the world-scoped property
// store, the actors living under those laws, and the per-tick Scheduler and
// EventQueue. `tick(delta)` advances the simulation: run every Step in order,
// then flush the events those steps raised.

import {BOXED} from '../rules/boxed';
import {GoesToTheNextSceneTrait} from '../rules/carryOver';
import {
  ContentProperty,
  ScrollProperty,
  ScrollsTrait,
} from '../rules/scrolling';
import {PositionProperty} from '../rules/spatial';
import {STYLED} from '../rules/styled';
import {ViewportShowsSceneEvent, ViewportTrait} from '../rules/viewport';

import type {Actor} from './Actor';
import {all, type ActorValue} from './actorValue';
import {anchoredIn, isAnchor, type Anchor} from './anchors';
import type {FrameState} from './animationTypes';
import {
  DEFAULT_CAMERA_ID,
  makeCamera,
  Camera,
  seenAt,
  validRotation,
  validZoom,
} from './Camera';
import {
  isTimePart,
  NO_CLOCK,
  partOf,
  timeText as clockText,
  TIME_STYLES,
  type TimeStyle,
} from './clock';
import {rgba, type ColorValue, type Rgba} from './color';
import {
  CommandPen,
  drawingKey,
  type ActorDrawing,
  type DrawCommand,
} from './drawing';
import {effectContentHash, effectSlotId} from './effectIds';
import {
  effectValueIn,
  patchEffectValue,
  type EffectKnobValue,
  type EffectPlaceKind,
} from './effectKnobs';
import {EventQueue, type EventHolder} from './EventQueue';
import {valueAt, type Timeline} from './keyframes';
import {KEY_REPEAT_DELAY, KEY_REPEAT_INTERVAL, RESERVED_KEYS} from './keys';
import {
  DEFAULT_LAYER_ID,
  downTheView,
  layersFor,
  makeLayer,
  type Layer,
  type LayerInit,
  type LayerOrder,
  type LayerSlot,
  type SceneLayer,
  validDepth,
  validOrder,
} from './Layer';
import {dockedIds, isLayout, layoutBoxes, type LayoutNode} from './layout';
import {takeMine} from './learner';
import {asList, isListType} from './lists';
import {parentingKeys} from './parenting';
import {phaseIndex} from './phases';
import {onSquare, placeFrom} from './places';
import {ruleContentHash} from './ruleIds';
import {DEFAULT_SCENE_COLOR} from './sceneColor';
import {SceneStartsEvent} from './sceneEvents';
import {Scheduler} from './Scheduler';
import {ROOT_SPACE_ID, Space, WORLD_SPACE_ID} from './Space';
import {SpatialIndex} from './spatialIndex';
import {APPEARANCE, SPATIAL} from './spatialKeys';
import {text} from './textValue';
import {
  NO_THEME,
  resolveTheme,
  type ResolvedStyle,
  type ResolvedTheme,
} from './theme';
import type {Trait} from './Trait';
import {DependencySet} from './traits';
import type {
  AppliedEffectSpec,
  EventHandler,
  GameEvent,
  Property,
  Rule,
  Step,
  WorldAction,
  WorldEventHandler,
  WorldQuery,
  WorldStorage,
} from './types';
import {Vector, type VectorLike} from './Vector';
import {
  TILE_SIZE,
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
  fitToTile,
} from './viewport';

/**
 * How many rounds of creation handlers one `settleCreations` runs: an actor
 * made by a handler that was itself made is a second round, and so on. Past
 * this, the rest are set up on the next call.
 */
const CREATION_ROUNDS = 16;

/**
 * The steps a paused world still runs: the `sense` phase, where held keys
 * and buttons become events, and nothing else (`World.pause`). A step with
 * no phase — the Animation rule's frame advance is one — is work, and waits
 * with the rest; the only thing a paused world does is notice.
 */
const SENSE = phaseIndex('sense') ?? 0;
const whilePaused = (step: Step): boolean =>
  step.order.kind === 'phase' &&
  (phaseIndex(step.order.phase) ?? Infinity) <= SENSE;

/**
 * The part of an `ActorBuilder` that placing one needs.
 *
 * Structural rather than the class itself: `ActorBuilder` imports the engine
 * core, so naming it here would close a cycle for the sake of one type.
 */
/** Seconds a hint stays up (`World.showHint`). */
export const HINT_SECONDS = 2;
/** Seconds a hint takes to fade in, and again to fade out. */
const HINT_FADE = 0.25;

export interface ActorTemplate {
  readonly id: string;
  instantiate(id?: string, type?: string): Actor;
  /** The events that say this KIND's own properties changed (`defineChange`). */
  readonly ownChanges?: readonly GameEvent[];
  /**
   * How this KIND draws itself — see `ActorBuilder.defineDrawing`. Optional
   * because the shape is structural: a stand-in template in a test has none.
   */
  readonly ownDrawing?: ActorDrawing;
  /** This KIND's animations, by name — see `ActorBuilder.useAnimations`. */
  readonly ownAnimations?: Readonly<Record<string, Timeline>>;
  /** …and the effects they switch on, by path. */
  readonly animationEffects?: Readonly<Record<string, AnimationEffect>>;
}

/** An effect an animation can switch on: its graph, and its settings. */
export interface AnimationEffect {
  document: AppliedEffectSpec['document'];
  values?: AppliedEffectSpec['values'];
}

/**
 * A Scene: initial actor instances as data (GLOSSARY.md), loaded into a World.
 *
 * The only way a project expresses an arrangement of actors — a level, a menu,
 * a HUD. A world may load several.
 */
/**
 * How wide `text` is, drawn at `size` and in `weight` — lent by the driver.
 *
 * DECLARED HERE rather than beside the canvas that implements it, because the
 * engine is the one that asks: a type owned by the driver would have the
 * engine importing from it, which is the direction this lab keeps apart
 * (`runtime/driver/textMetrics`).
 */
export type TextMeasure = (
  text: string,
  size: number,
  weight?: 'bold',
) => number;

export interface WorldScene {
  /**
   * How big the scene is, in tiles, and how big one tile is.
   *
   * Already in every `.scene` file the editor writes — it is what the scene
   * editor's Width/Height set — and it used to stop there: `loadScene` took the
   * whole object and read only `actors`, so nothing downstream could ask how
   * big the level was. A camera that keeps the view inside the level is the
   * first thing that needs to (`World.sceneBounds`).
   *
   * Optional, because a scene block synthesises its placements without one.
   */
  size?: {width: number; height: number};
  tile?: {width: number; height: number};
  /**
   * The color behind the scene's placements. Shown as a screen
   * (specs/SCREEN_STACK_PLAN.md), it is that screen's: opaque, it covers the
   * screens under it, which are not drawn; partly clear, they show through.
   * Loaded into the World (`startScene`), it is the World's sky, which
   * every Viewport showing the World paints. Absent there, a Viewport shows
   * its own face.
   */
  backgroundColor?: ColorValue;
  /**
   * A screen's own values, which each screen on the stack holds a copy of,
   * seeded from their defaults when it is shown (specs/SCREEN_STACK_PLAN.md).
   */
  values?: readonly Property<unknown>[];
  /**
   * The theme this scene's controls are painted out of, by module path.
   *
   * THE MIDDLE OF THREE. A drawing names a class and never a file; which file
   * cascades — the world sets the base, this overrides it for everything the
   * scene places, and a placement overrides that. A scene that says nothing takes
   * the world's, which is every scene written before this
   * (specs/STYLES_PLAN.md).
   */
  theme?: string;
  /**
   * The grid layout its placements dock into, a tree of splits
   * (`core/layout`, specs/DOCKING_PLAN.md). A docked placement fills its
   * region, against the window it was loaded into; one not in it is placed
   * where the scene says, anchored or not.
   */
  layout?: unknown;
  actors: Array<{
    type: string;
    /** Stable instance id; a random unique one is assigned when omitted. */
    id?: string;
    /** Overrides keyed by owner id (rule or trait), then property id. */
    properties?: Record<string, Record<string, unknown>>;
    /**
     * The layer this placement is on, by id (specs/LAYERS_PLAN.md). Absent,
     * it is on the layer the load was given, which is the default's unless a
     * block said otherwise.
     */
    layer?: string;
    /**
     * Where this placement holds on, when the window is not the shape the scene
     * was drawn at — one of nine named places (`core/anchors`).
     *
     * A fact about the ARRANGEMENT and not about the kind, which is why it is
     * here and not a property: a Label is a Label wherever it is put
     * (specs/ANCHORS_PLAN.md). Absent means what it has always meant, which
     * is a position in the scene.
     */
    anchor?: string;
  }>;
  /**
   * What the scene says about the World's layers: each one's background while
   * it is loaded. The layers are the World's (specs/WORLD_LAYERS_PLAN.md).
   */
  layers?: SceneLayer[];
  /**
   * Where the space's camera looks once the scene is loaded: the entry id of
   * the placement it keeps in the middle (specs/SCENE_FIRST.md, "Camera-follow
   * is the level's property"). Read when the scene is loaded into a Viewport;
   * the world's own camera is the camera rules' to steer.
   */

  /**
   * What the scene DOES, run once per load — see {@link SceneLoad}.
   *
   * A `.scene` file's placements each carry a workspace of hats about that one
   * instance, and the scene one for its own events (specs/SCENE_FIRST.md, "What
   * a scene script looks like"). The generator compiles them to this function:
   * `placed` is the actors this load placed, by the id the scene gave each
   * entry, and `scene` is the load itself, for `unload this scene` and the hats
   * about it. Absent on a scene that says nothing, which is most of them.
   */
  script?: (
    world: World,
    placed: Record<string, Actor>,
    scene: SceneLoad,
  ) => void;
}

/** The index of the last item that answers yes, or -1 (ES2023's `findLastIndex`). */
const lastIndexWhere = <T>(items: readonly T[], test: (item: T) => boolean) => {
  for (let at = items.length - 1; at >= 0; at -= 1) {
    if (test(items[at])) {
      return at;
    }
  }
  return -1;
};

/**
 * One loading of a scene: what it placed, and the way to take it back.
 *
 * A scene loaded twice is two of these, each closed over its own actors, so a
 * pause menu's Resume closes its own menu and not the other one's. Nothing on
 * an Actor says which load placed it; the load holds the list, and that is
 * the whole record.
 */
export class SceneLoad {
  private readonly unloadHandlers: Array<(world: World) => void> = [];
  private readonly world: World;
  /**
   * The list this load is ON, so it can take itself off.
   *
   * A space keeps its loads oldest first and nothing used to come off that
   * list except by clearing the whole of it — which was harmless while the
   * only question asked of it was "unload everything", and is wrong the
   * moment anything asks which load is on TOP. `go back` asks exactly that
   * (specs/SCREENS_PLAN.md).
   */
  private readonly among: SceneLoad[];
  /**
   * The space this load was loaded into: the root, or a Viewport's. What
   * the scene's own script does — a background, a size, another load — is
   * done there (`World.here`).
   */
  readonly space: Space;
  /** Every actor this load placed, in placement order. */
  get actors(): readonly Actor[] {
    return this.placed;
  }
  private readonly placed: Actor[];
  /** The theme this scene named, or empty — see `WorldScene.theme`. */
  readonly theme: string;

  /**
   * Whether this load is a SCREEN on the stack, rather than a scene put up over
   * one (specs/SCREEN_STACK_PLAN.md). The Main Screen's is the bottom one.
   */
  readonly screen: boolean;

  /** A screen's own color, or none — see `WorldScene.backgroundColor`. */
  readonly color: Rgba | undefined;

  /** Which load this is, for the driver to keep a screen's color by. */
  readonly id: number;
  private static loaded = 0;

  /**
   * A screen's own values: this copy's, which its code reads and sets and
   * nothing else sees. Lost when the screen is taken off.
   */
  private readonly store = new Map<Property<unknown>, unknown>();
  /** …and the handlers its code hung on its own events. */
  private readonly handlers = new Map<GameEvent, WorldEventHandler[]>();

  constructor(
    world: World,
    actors: readonly Actor[],
    space: Space,
    theme = '',
    screen = false,
    color?: Rgba,
    values: readonly Property<unknown>[] = [],
  ) {
    this.world = world;
    this.placed = [...actors];
    this.space = space;
    this.among = space.loads;
    this.theme = theme;
    this.screen = screen;
    this.color = color;
    this.id = SceneLoad.loaded += 1;
    for (const property of values) {
      this.store.set(property, coerce(property, property.default));
    }
  }

  /** Whether this load is still where it was put. */
  get live(): boolean {
    return this.among.includes(this);
  }

  /** One of this screen's own values, as this copy holds it. */
  get<T>(property: Property<T>): T {
    if (!this.store.has(property as Property<unknown>)) {
      throw new Error(`This screen has no value '${property.id}'`);
    }
    return this.store.get(property as Property<unknown>) as T;
  }

  /** …and set it, for this copy alone. */
  set<T>(property: Property<T>, value: T): void {
    if (!this.store.has(property as Property<unknown>)) {
      throw new Error(`This screen has no value '${property.id}'`);
    }
    this.store.set(property as Property<unknown>, coerce(property, value));
  }

  /** Hear one of this screen's own events, raised by this copy. */
  on(event: GameEvent, handler: WorldEventHandler): void {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }

  handlersFor(event: GameEvent): readonly WorldEventHandler[] {
    return this.handlers.get(event) ?? [];
  }

  /**
   * Raise one of this screen's own events: its handlers run after the tick,
   * as every event's do, and only while it is still on the stack.
   */
  emit(event: GameEvent, ...values: readonly unknown[]): void {
    this.world.emitTo(this, event, ...values);
  }

  /**
   * Remove everything this load placed.
   *
   * Through `removeActor`, so a parent's children go with it and the
   * `is removed` events fire — the same removal a handler writes by hand —
   * and deferred to the end of the tick when asked mid-tick, as that is.
   * An actor already gone is skipped, not an error: a script that removed
   * the ball itself may still unload the level.
   */
  unload(): void {
    // OFF THE LIST FIRST, and before the handlers, because a handler is a
    // scene's own `when this scene unloads` and may unload another — a screen
    // that closes the one under it. Left on, it would still look like the
    // newest to whatever ran next.
    const at = this.among.indexOf(this);
    if (at >= 0) {
      this.among.splice(at, 1);
    }
    for (const handler of this.unloadHandlers) {
      handler(this.world);
    }
    for (const actor of this.actors) {
      this.world.removeActor(actor);
    }
  }

  /** Let go of an actor so unloading leaves it: one going to the next scene. */
  release(actor: Actor): void {
    const at = this.placed.indexOf(actor);
    if (at >= 0) {
      this.placed.splice(at, 1);
    }
  }

  /** Hear this load being unloaded — `when this scene unloads`. */
  onUnload(handler: (world: World) => void): void {
    this.unloadHandlers.push(handler);
  }
}

/**
 * A pristine, comparable view of a built world — its structure and every
 * property value, keyed by `${owner}.${id}` path. The driver diffs two of these
 * across a rebuild to decide hot-reload strategy (PLAN §9): if only `world`
 * values changed, patch the running world live; otherwise restart.
 */
export interface WorldSnapshot {
  ruleIds: string[];
  /**
   * What each rule's code says, hashed, by rule id (`ruleIds.ts`).
   *
   * Structural, like {@link handlerIds} and for the same reason: the running
   * world holds the Rule objects it was built with, and a patch cannot replace
   * a step the scheduler has already ordered. Separate from `ruleIds` because
   * the two answer different questions — which rules are in play, and whether
   * one of them was edited.
   */
  ruleCode: Record<string, string>;
  /**
   * In draw order rather than sorted: a reorder is a change, and the running
   * world cannot be patched into it.
   */
  actorIds: string[];
  /**
   * The layers, in stack order (core/Layer).
   *
   * Structural, and ORDERED rather than sorted: a layer cannot be spliced into
   * a live scene graph, and reordering two of them changes what is drawn on top
   * of what — both are reloads, not patches. Only the IDS, though: how a layer
   * responds to the camera is read every frame and builds nothing, so it is a
   * value ({@link layerMotion}) and a rule may turn it mid-game.
   */
  layers: string[];
  /** How each layer responds to the camera. A value, patched like a property. */
  layerMotion: Record<string, {depth: number; order: LayerOrder}>;
  /**
   * Which cameras exist, in declaration order.
   *
   * Structural for the reason layers are: a viewport is built to draw through
   * one, so gaining or losing a camera is a reload. Where each is LOOKING is
   * not here — see {@link cameraPositions}, which is written every tick by a
   * camera that follows something.
   */
  cameras: string[];
  /** Where each camera looks from, by id. A value, patched like a property. */
  cameraPositions: Record<string, {x: number; y: number}>;
  /**
   * Which effects are in play and what carries each — `[owner, path]` per
   * applied effect, across the world, its backdrops and every actor
   * (`effectIds.ts`).
   *
   * Structural: gaining or losing an effect restarts the game, because nothing
   * can patch an attachment. RETUNING one does not appear here — see
   * {@link effectValues}.
   */
  effectIds: string[];
  /**
   * Every event handler in the world — `<actorId>:<event>@<hash>` — in the
   * order each actor will run them (`Actor.handlerIds`).
   *
   * Structural, and it has to be: a handler is a closure the running actors
   * already hold, so there is no patch that removes one, replaces one, or
   * changes what one does. Nothing else here would notice — an actor's traits,
   * properties and effects are all unchanged by adding a `when` block — so
   * without this the reconciler patches, keeps the running actors, and their
   * copies of the handler go on firing after the block is gone.
   */
  handlerIds: string[];
  /**
   * Which traits each actor holds, by actor id, in dependency order.
   *
   * Structural, and it has to be for the reason {@link handlerIds} gives: a
   * trait is what puts an actor in a step's `where`, and the running actors
   * were made with the set they had. Nothing else here notices a `use trait`
   * row arriving — a trait that declares no property of its own (Gravity's
   * "Acts as Ground") changes no value at all, and one that does declares
   * SLOTS, which read as edited values rather than as a new membership. So the
   * reconciler patched, `setActorProperty` found no slot for the new paths and
   * silently returned false, and the game went on with a ground that was not
   * ground until something else forced a restart.
   */
  actorTraits: Record<string, string[]>;
  /**
   * Each applied effect's knob settings, by the same slot key.
   *
   * Values, not structure: a filter that is already running can be retuned in
   * place, and the driver does exactly that when it notices (effects.ts). So a
   * learner nudging a number on an `add effect` block sees it in the running
   * game instead of watching the game restart around them.
   */
  effectValues: Record<string, AppliedEffectSpec['values']>;
  /**
   * The graph behind each effect in play, hashed, by module path.
   *
   * Deliberately NOT part of the structure. A shader can be swapped underneath
   * a filter that is already running, so editing a `.effect` patches the live
   * game instead of restarting it — which is the difference between authoring a
   * shader and rebooting a game on every keystroke.
   */
  effectDocs: Record<string, string>;
  /**
   * What each layer's background draws, in stack order, named by layer.
   *
   * Values, not structure, and patched live like world properties: changing the
   * sky is the kind of edit a learner makes while watching the game, and it
   * would be a poor trade to restart for it. The layers' EFFECTS are not here —
   * they are in `effectIds` with everyone else's, so gaining or losing one is
   * structural exactly as it is on an actor.
   */
  backdrops: SlotValues[];
  /** …and the screen's, which is a value in the same way. */
  screenBackdrop: SlotValues;
  /**
   * The track this world is playing, or undefined for silence.
   *
   * A VALUE, patched like a backdrop and for the same reason: swapping the
   * music while the game runs should swap the music, not restart the game. It
   * is the half of sound that IS state — the other half already happened, and
   * is deliberately not here (specs/SOUND.md).
   */
  music?: string;
  /**
   * The color behind the World, or nothing while it says none and the
   * screen's shows through — a value, patched like the sky above.
   */
  clearColor: Rgba | undefined;
  /** The color behind the screen. */
  screenColor: Rgba;
  /** The screen's size, in pixels: fixed for a run, so a change restarts. */
  screenSize: {x: number; y: number};
  /** World-scoped property values, by `${ruleId}.${propId}`. */
  world: Record<string, unknown>;
  /** Per-actor property values, by actor id then `${traitId}.${propId}`. */
  actors: Record<string, Record<string, unknown>>;
}

/**
 * One image slot's values, as the snapshot carries them.
 *
 * All of it patchable. An offset is written every tick by a drifting layer, so
 * restarting the game for one would restart it sixty times a second.
 */
export interface SlotValues {
  layer: string;
  sprite?: string;
  offset: {x: number; y: number};
  repeat: boolean;
}

const slotValues = (layer: string, slot: LayerSlot): SlotValues => ({
  layer,
  ...(slot.sprite === undefined ? {} : {sprite: slot.sprite}),
  offset: {x: slot.offset.x, y: slot.offset.y},
  repeat: slot.repeat,
});

/**
 * A renderer-friendly view of one positional actor. The driver's Phaser binding
 * consumes these each frame; it needs no engine internals, only these numbers.
 */
export interface RenderState {
  actor: Actor;
  /**
   * The actor this one is carried by, and its transform IN THAT ACTOR'S
   * FRAME, for a driver that nests (specs/PARENTING.md). `x`, `y`, `scaleX`,
   * `scaleY` and `rotation` are the world values whether or not there is a
   * parent, for everything that does not nest.
   */
  parent?: Actor;
  local?: {
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
    rotation: number;
  };
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  /**
   * The box this actor draws its children inside and nowhere else, centred
   * on it in its own frame, for a Scroll View (`rules/scrolling`). `local`
   * on each child already carries the scroll.
   */
  clip?: {width: number; height: number};
  /** Degrees. */
  rotation: number;
  /** Vertical skew in degrees — a shear the driver applies about the actor's
   * center (0 = none). */
  skew: number;
  /**
   * How solid to draw it: 1 opaque, 0 invisible.
   *
   * 1 for an actor with no appearance trait, which is the honest answer — it
   * has no opacity, and the driver still has to be told a number.
   */
  opacity: number;
  /** Effects to play on this actor's image; empty for most actors. */
  effects: readonly AppliedEffectSpec[];
  /**
   * The Viewport's space this actor is in, by id, when it is not the root's
   * — the driver draws it inside that Viewport (specs/VIEWPORT_PLAN.md).
   */
  space?: string;
  /** The current appearance frame to draw; absent means draw a plain rectangle. */
  frame?: FrameState;
  /**
   * A kind's picture shown over this actor, and how solid it is now
   * (`World.showHint`). Absent when none is showing.
   */
  hint?: {kind: string; frame?: FrameState; opacity: number};
  /**
   * Where the actor's own picture is drawn against its transform: moved,
   * scaled and turned on top of it, as an animation leaves it
   * (specs/ANIMATION_PLAN.md). Absent is no change. Its children are placed
   * from the actor, not from its picture, and do not follow it.
   */
  drawn?: {x: number; y: number; scale: number; turn: number};
  /**
   * A picture the actor's kind describes for itself, which wins over `frame`
   * when both are there (specs/DRAWING.md).
   *
   * `key` is the identity of the commands: the driver rasterizes on a key it
   * has not seen and reuses the texture otherwise, which is why nine actors
   * drawn the same way cost one texture and a drawing that never changes costs
   * one rasterization.
   */
  drawing?: DrawingState;
  /**
   * Which layer draws this actor, as its DEPTH — the layer's position in the
   * stack, not its id. The driver wants a number to sort by and nothing else,
   * and resolving the id here keeps the layer list an engine concern.
   */
  layer: number;
  /**
   * How far down the view its foot is, on a layer ordered by `view` and with
   * no parent; a greater one is drawn in front.
   */
  order?: number;
}

/** A described picture, and the identity that says whether it is a new one. */
export interface DrawingState {
  key: string;
  width: number;
  height: number;
  commands: readonly DrawCommand[];
}

/**
 * One layer's background, as the driver draws it.
 *
 * The appearance half of an actor with none of the body: something to draw,
 * effects to draw it through, and nothing the simulation can reach — no
 * position, no traits, no place in the rules (BACKGROUNDS.md §1). One per
 * layer, drawn behind that layer's actors; the COLOR is the world's, since a
 * color on any layer but the bottom can never be seen.
 */
export interface BackdropState {
  /** An image file name, as a frame names one; absent means nothing drawn. */
  sprite?: string;
  /** Effects filtering this image's own pixels — not the whole camera. */
  effects: readonly AppliedEffectSpec[];
  /** Where it sits, in world pixels — author-driven motion (core/Layer). */
  offset: {x: number; y: number};
  /** Whether it tiles rather than stretching to the surface. */
  repeat: boolean;
}

/**
 * What a world draws behind everything until told otherwise.
 *
 * The color the preview has always cleared to, moved here so the driver reads
 * it off the world rather than carrying its own copy.
 */
export const DEFAULT_BACKDROP_COLOR = '#101020';

/** The data a WorldBuilder hands the World constructor. */
export interface WorldInit {
  id: string;
  name: string;
  /** Explicitly-used rules; their dependencies are pulled in implicitly. */
  rules: Rule[];
  /**
   * The World's layers, back to front (core/Layer), until a scene that names
   * its own is loaded into it.
   *
   * A world that names none still has one — the default — so there is never a
   * placed actor with nowhere to be. A world that names some gets exactly
   * those, in the order given, which IS the draw order.
   */
  layers?: LayerInit[];
  /**
   * State the WORLD declared for itself, with no rule to carry it
   * (specs/WORLD_STATE.md). Seeded like a rule's world-scoped properties, and
   * from a second source because a world's score is not a mechanic.
   */
  ownProperties?: readonly Property<unknown>[];
}

// `vector` and `point` are both stored as a `Vector` (see Actor's coerce), and
// a list is copied on the way in for the reason `core/lists` gives: a default
// held by reference is one array behind every holder of it.
const coerce = <T>(property: Property<T>, value: unknown): T => {
  if (property.type === 'vector' || property.type === 'point') {
    return Vector.from(value as Vector) as unknown as T;
  }
  if (isListType(property.type)) {
    return asList(property.type, value) as unknown as T;
  }
  return value as T;
};

/**
 * `world.cameras` — iterable, with the same trait filter the actors have.
 *
 * A rule's step walks the cameras that elected its trait, exactly as gravity's
 * step walks the actors that elected `Affected by Gravity`. That symmetry is
 * the whole point of a camera holding traits.
 */
class CameraCollection {
  private readonly list: Camera[];
  private readonly spaces: () => readonly Space[];

  /**
   * `list` is the screen's camera. `spaces` answers with the Viewport spaces,
   * whose cameras are theirs (`Space.camera`).
   *
   * BOTH, because a camera rule finds its subjects through here and a
   * Viewport's camera was never offered to one: the collection wrapped the
   * world's list alone, so following a subject had to be written a second time
   * in the engine (specs/SPACE_CAMERAS_PLAN.md).
   *
   * A function rather than the array, because Viewports are placed as a world
   * runs and a collection built once would answer about the spaces there were.
   */
  constructor(list: Camera[], spaces: () => readonly Space[]) {
    this.list = list;
    this.spaces = spaces;
  }

  /** Every camera in the world, the screen's first and then each Viewport's. */
  private all(): Camera[] {
    const found = [...this.list];
    for (const space of this.spaces()) {
      if (space.camera) {
        found.push(space.camera);
      }
    }
    return found;
  }

  /** Every camera with a trait — a copy, so a body may add one while walking. */
  with(trait: Parameters<Camera['has']>[0]): Camera[] {
    return this.all().filter(camera => camera.has(trait));
  }

  [Symbol.iterator](): Iterator<Camera> {
    return this.all()[Symbol.iterator]();
  }
}

/** `world.actors` — iterable, with a trait filter (`world.actors.with(t)`). */
class ActorCollection {
  private readonly list: Actor[];

  constructor(list: Actor[]) {
    this.list = list;
  }

  with(trait: Parameters<Actor['has']>[0]): Actor[] {
    return this.list.filter(actor => actor.has(trait));
  }

  /**
   * Every actor of a kind — the module a template was registered under
   * (`actors/coin`).
   *
   * What `any ⟨Coin⟩` means as a value: the coins there are, right now. (A
   * handler about `any ⟨Coin⟩` registers on the TEMPLATE instead, so that it
   * reaches the coins placed later too.)
   */
  ofType(type: string): Actor[] {
    return this.list.filter(actor => actor.type === type);
  }

  /**
   * Every actor drawn in a layer.
   *
   * A copy, like `ofType`, because a source is read once at the top of a loop —
   * a rule that adds actors while iterating them terminates. An unknown id
   * gives none rather than throwing, for the reason `addActor` gives about ids
   * that come from generated code naming a block.
   */
  inLayer(layer: string): Actor[] {
    return this.list.filter(actor => actor.layer === layer);
  }

  /**
   * A COPY, like the three above, and for the reason they give.
   *
   * This was the live array's iterator, which made the collection's one
   * un-copied exit the one a loop actually walks (`blockly/domainBlocks`'s
   * `actorSource` emits `world.actors` for a loop over `all actors`). Both ways
   * that goes wrong are reachable from blocks:
   *
   *   - a body that ADDS walks what it added, so `for each actor … do
   *     ⟨add actor⟩` never returns — a hung frame, not a wrong answer;
   *   - a body that REMOVES skips the next actor every time, because
   *     `removeActor` splices, so `for each actor … do ⟨remove actor⟩` removes
   *     half of them and says nothing.
   *
   * The second is the one worth the copy: "remove everything" is a sentence a
   * learner writes, and half-working is worse than failing.
   */
  [Symbol.iterator](): Iterator<Actor> {
    return [...this.list][Symbol.iterator]();
  }
}

/**
 * "Stop everything", as a thing that can sit in the sound queue.
 *
 * A SENTINEL and not a flag, so that a tick's sound keeps its order: whatever
 * was said after it still plays (`World.stopSounds`). A symbol rather than a
 * reserved name, because every other cue in the queue is a file name and a
 * project may name a file anything.
 */
export const STOP_ALL_SOUNDS: unique symbol = Symbol('stop all sounds');

/** One thing said about sound in a tick: play this, or stop everything. */
export type SoundCue = string | typeof STOP_ALL_SOUNDS;

/** That pressing the action key would make `by` act on `on` (`offerAction`). */
export interface ActionOffer {
  by: Actor;
  on: Actor;
}

/**
 * How often one thing ran this play, on which kinds: an event, or a block
 * of the learner's own code — a rule's action, `add actor`, `remove actor`
 * (`learner.ts`, specs/QUESTS_PLAN.md).
 */
export interface RunCount {
  what: 'block' | 'event';
  /** The rule, kind or `world` that declares it. */
  owner: string;
  id: string;
  /** The kinds it ran on: its subject, then each actor it was handed. */
  kinds: readonly string[];
  count: number;
}

/** What `World.countRun` is told ran: an action, an event, or a named block. */
export interface Ran {
  readonly id: string;
  readonly ownerId: string;
}

export const ADDED_ACTOR: Ran = {ownerId: 'world', id: 'add actor'};
export const REMOVED_ACTOR: Ran = {ownerId: 'world', id: 'remove actor'};
export const PLAYED_EFFECT: Ran = {ownerId: 'world', id: 'play effect'};

/**
 * How long a one-shot effect plays, or nothing for one that loops. The
 * engine's own reading of `effect/model/oneShot`, which it must not import:
 * the effect model is type-only here.
 */
function oneShotSeconds(
  document: AppliedEffectSpec['document'],
  values: AppliedEffectSpec['values'] = {},
): number | undefined {
  const seconds = document.oneShot?.seconds;
  if (seconds === undefined || typeof seconds === 'number') {
    return seconds;
  }
  const said =
    values[seconds.parameter] ??
    document.parameters.find(one => one.id === seconds.parameter)?.defaultValue;
  return typeof said === 'number' ? said : undefined;
}

export class World {
  readonly id: string;
  readonly name: string;
  readonly actors: ActorCollection;
  private readonly membership = new DependencySet<Rule>(
    rule => rule.requires,
    rule => rule.id,
  );
  private readonly store = new Map<Property, unknown>();
  private readonly actorList: Actor[] = [];
  /**
   * How many actors are in `actorList` under each id — the index that makes
   * {@link hasActor} a lookup rather than a scan.
   *
   * A COUNT and not the actor, because the list has never promised ids are
   * unique: `addActor(template, …)` goes through {@link resolveInstanceId} and
   * cannot collide, but the overload that places an actor somebody else built
   * takes whatever id it was given. A scene to the actor would have to choose
   * which of two duplicates it held, and deleting one would leave `hasActor`
   * lying about the other. A count cannot: it is `some(…)` with the scan taken
   * out, and it answers the same for every input.
   *
   * WHY IT IS WORTH AN INDEX AT ALL: every `add actor` block passes its own
   * block id, so placing n of them from one block probes `id`, `id#2`, `id#3` …
   * — n²/2 probes, each of which WAS a scan of the whole list. `repeat 1000
   * times` cost 636ms of arithmetic before a single frame was drawn, and the
   * lesson that asks a learner to find where their machine gives out
   * (`simulation/many`) was measuring this instead.
   */
  private readonly actorsById = new Map<string, number>();
  /**
   * The ordinal {@link resolveInstanceId} should try FIRST for a base id.
   *
   * Without it the n-th actor from one block counts up from 2 again, so a
   * `repeat` of n costs n²/2 probes. It is a hint and not an answer — the
   * candidate is still checked — so the only thing it changes is where the
   * counting starts, and the only thing it gives up is REUSING an ordinal
   * freed by a removal. `bullet#5` staying spent after `bullet#5` dies is the
   * better answer anyway: an id that comes back refers to two different things
   * over one run.
   */
  private readonly nextOrdinal = new Map<string, number>();
  private readonly scheduler: Scheduler;
  /** Every step the world runs: the rules', in the order they were given. */
  private readonly stepList: Step[] = [];
  /** Each kind's change events, by type (`ActorBuilder.defineChange`). */
  private readonly kindChanges = new Map<string, readonly GameEvent[]>();
  /** What each watched property was when last looked at, by actor. */
  private readonly changeSeen = new WeakMap<Actor, Map<Property, unknown>>();
  /** How each kind that describes its own picture draws itself, by type. */
  private readonly kindDrawings = new Map<string, ActorDrawing>();
  /** Each kind's animations, and the effects they switch on, by type. */
  private readonly kindAnimations = new Map<
    string,
    {
      timelines: Readonly<Record<string, Timeline>>;
      effects: Readonly<Record<string, AnimationEffect>>;
    }
  >();
  /** The properties this world declared for itself — see `defineOwnProperty`. */
  private readonly ownProperties: Array<Property<unknown>> = [];
  private readonly events = new EventQueue();
  /**
   * Actors made and not yet told so: `is created` runs for each once it
   * exists and before it is first drawn (specs/ACTORS_AS_DATA_PLAN.md,
   * step 1). See {@link settleCreations}.
   */
  private creating: Actor[] = [];
  /** Whether {@link settleCreations} is running, so it does not run inside itself. */
  private settling = false;
  /**
   * Handlers for the world's own events, by event.
   *
   * On the World rather than on some actor standing in for it. `rules/input`
   * used to raise its key events once per actor per frame purely to have a
   * subject, and every `.actor` that cared had to register on itself.
   */
  private readonly worldHandlers = new Map<GameEvent, WorldEventHandler[]>();
  /**
   * The world's spaces (specs/ONE_WORLD_PLAN.md): the root, which is the
   * screen; the World, which scenes fill; and one per Viewport placed, which
   * is that Viewport's camera and window onto the World. Every actor is in
   * the root or the World; see `Actor.space`.
   */
  private readonly rootSpace = new Space(
    ROOT_SPACE_ID,
    undefined,
    new Vector(VIEWPORT_WIDTH, VIEWPORT_HEIGHT),
    // No cameras of its own: the root's are the world's `cameraList`, which it
    // owns directly for want of a placement to own them for it
    // (specs/SPACE_CAMERAS_PLAN.md).
  );
  private readonly worldSpace = World.emptyWorld();
  /** Whether `set scene size` has said how big the World is, with no scene yet. */
  private worldSized = false;

  /** The World before any scene: the size of the standard window. */
  private static emptyWorld(): Space {
    const space = new Space(
      WORLD_SPACE_ID,
      undefined,
      new Vector(VIEWPORT_WIDTH, VIEWPORT_HEIGHT),
    );
    return space;
  }
  private readonly viewportSpaces: Space[] = [];

  /**
   * The actor IN HAND: the subject whose handler is running, the actor a
   * per-kind step or a loop is at, the candidate a predicate is asked about.
   * What the world is asked without an actor — the scene's size, the mouse's
   * place, what is near a point, where to put a spawn — is answered for this
   * actor's space, so a rule written before spaces existed keeps meaning
   * what it meant in each space (specs/VIEWPORT_PLAN.md).
   *
   * A SPACE in hand is a scene's script running: no actor, but a place — the
   * space the scene was loaded into (`withSpace`).
   */
  private readonly inHand: Array<Actor | Camera | Space> = [];

  /** The project's scenes by module path — see `defineScene`. */
  private readonly scenes = new Map<string, WorldScene>();
  /** What each registered scene is called, by key (`defineScene`). */
  private readonly sceneNames = new Map<string, string>();
  /** The scenes the World can be, in order; the screens are not among them. */
  private readonly worldScenes: string[] = [];

  /**
   * How much of the world is on screen at once, in pixels — the game's native
   * resolution. Ten tiles square unless the world says otherwise
   * (`setViewSize`).
   */
  private view = new Vector(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
  // Game seconds since the first tick — see `time`. Advanced by `tick` and by
  // nothing else, so a world nobody ticks stays at zero however long it exists.
  private elapsed = 0;
  // Animations known to this world, by id — seeded from the active rules' stock
  // animations. The Animation rule's step and renderSnapshot resolve ids here.
  /**
   * How big each of the project's images is, by file name.
   *
   * A fact about a file, not about any actor — which is why the world holds it
   * rather than an actor doing: two actors wearing one picture are the same
   * size, and neither of them is where that is written down.
   *
   * Here so a SINGLE-IMAGE actor can have an intrinsic size at all. The
   * Animation rule publishes one from a spritesheet's cells, and a plain
   * picture has no cells — so before this, everything not animated measured
   * zero, and every rule that asks how big an actor is fell back to a guess.
   */
  private readonly imageSizes = new Map<
    string,
    {width: number; height: number}
  >();
  // Effects played across the whole viewport, not on any one actor. Mutable for
  // the same reason an actor's list is: the driver re-reads it every frame.
  private readonly appliedEffects: AppliedEffectSpec[];
  // Effects played across the whole screen: every view and what is drawn over
  // and around them, the HUD included (specs/VIEWPORT.md, "Screen").
  private readonly screenEffectList: AppliedEffectSpec[] = [];
  // The one color behind everything. World-scoped, not per layer: a color on
  // any layer but the bottom is behind the layer under it and can never be
  // seen, so there is one sky (BACKGROUNDS.md).
  private clearColor: Rgba;
  // The layers actors are drawn in, back to front. Never empty: index 0 is the
  // default, which is where an actor placed without being told a layer goes.
  /** The World's layers when its scene names none (`WorldInit.layers`). */
  private readonly baseLayers: readonly LayerInit[];
  /** The SCREEN's one layer, as a list; the World's are `worldSpace.layers`. */
  private readonly layerList: Layer[];
  // The screen's one camera, in a list of one so the collection and the
  // snapshot read it as they read any camera. Each Viewport's is its space's.
  private readonly cameraList: Camera[];
  private readonly cameraCollection: CameraCollection;
  // Layer id -> its index, which is its depth. Built once; layers cannot be
  // added or removed while the world runs (they are structural — a layer cannot
  // be spliced into a live scene graph, see `snapshot`).
  private readonly layerIndex = new Map<string, number>();
  // Which load placed each actor, for `canReach`. A WeakMap because an actor
  // removed from the world should not be held alive by this, and because the
  // question is only ever asked of an actor somebody already has in hand.
  private readonly loadOf = new WeakMap<Actor, SceneLoad>();
  // The set of currently-pressed input keys, refreshed by the driver each frame
  // before `tick` (the engine is DOM-free, so input arrives as plain data).
  // Rule steps read it through `isKeyDown`; keys carry OUR names — 'left arrow',
  // 'a', 'space' — which the driver translates the DOM's into (core/keys).
  private keys: ReadonlySet<string> = new Set();
  // What the DRIVER last said, before anything the world pressed itself is
  // folded in. `keys` is the two together and is what everything reads; this
  // is kept apart so that a key the world pressed lasts one frame rather than
  // sticking until the driver next speaks (`pendingKeys`).
  private held: ReadonlySet<string> = new Set();
  /**
   * The characters TYPED since the last tick, in the order they were typed.
   *
   * A QUEUE, where the keys are a set, and the difference is the whole reason
   * this is separate. A key is held or it is not, so a set answers everything
   * anybody asks about one; typing is a sequence — "aa" is two characters and
   * "ab" is not "ba" — and a set loses both facts. It is also not the same
   * question: shift, a dead key, an IME and a paste all produce characters and
   * no key edge anybody could name (specs/UI_ACTORS.md).
   *
   * Drained by `tick`, so a frame sees exactly what was typed into it.
   */
  private typed: string[] = [];
  /**
   * What the WORLD typed, waiting for the next frame.
   *
   * A SEPARATE QUEUE FROM THE ONE ABOVE, because of when it is filled. The
   * driver adds to `typed` between frames, which is before the Input rule's
   * step reads it; a block adds here from a handler, and handlers run after
   * every step and before the drain — so a character added to `typed` from an
   * on-screen keyboard would be cleared at the end of the same tick without
   * ever having been read (specs/KEYBOARD_PLAN.md).
   *
   * Folded into `typed` at the top of the next `tick`, in FRONT of that
   * frame's own: an on-screen key was pressed a frame ago and a real keystroke
   * arrived since, so that is the order they happened in.
   */
  private pendingTyped: string[] = [];
  /**
   * Keys the world pressed, waiting for the next frame — same reasoning.
   *
   * Held for exactly one tick, which is what makes it a keystroke rather than
   * a key held down: the frame it is folded into is a rising edge against the
   * previous frame's set, and the frame after — with nothing pending — is a
   * falling edge. The Input rule turns both into events without knowing either
   * came from a button.
   */
  private pendingKeys = new Set<string>();
  /**
   * Keys the game has asked the browser to leave alone.
   *
   * THE BROWSER HAS ITS OWN USE FOR SOME KEYS, and which ones a game needs is
   * a fact about the game rather than a constant in the driver — where it has
   * been living (`PhaserBinding`'s `SCROLL_KEYS`, arrows and space, hard-coded
   * so a platformer does not scroll the page). Tab is the case that could not
   * be a constant: an interface actor holding the focus wants it, and a game
   * with nothing focused must NOT have it, or the canvas is somewhere a
   * keyboard user can enter and not leave (specs/UI_ACTORS.md).
   *
   * So the world says, and the driver reads. Escape is never in here — see
   * `RESERVED_KEYS`.
   */
  private captured = new Set<string>();
  /**
   * Whether the game window took the keyboard since the last tick.
   *
   * ONE FRAME, drained by `tick` like the typed characters, because it is the
   * same kind of thing: a moment rather than a state. It is how a rule tells
   * an arrival from an ordinary keypress — tabbing ONTO the game and pressing
   * Tab INSIDE it both look like a Tab edge, and they mean opposite things
   * (one comes in, the other goes on or leaves).
   */
  private keyboardArrived = false;
  /**
   * How wide a line of text is, or nothing when nobody has said.
   *
   * THE ONE MEASUREMENT THE ENGINE CANNOT MAKE. Everything else about a
   * picture is arithmetic on numbers the project stated; a letter's width is a
   * fact about a font, and this half has no font and no canvas by design
   * (specs/DRAWING.md). `draw paragraph` avoids the question by handing its
   * column down and letting the painter break the lines.
   *
   * A CARET IS THE CASE THAT COULD NOT BE AVOIDED. It belongs after the last
   * letter, and it MOVES on a click — which is a handler, not a paint, so an
   * answer published by the last frame's drawing arrives too late to place it.
   * So the tape is lent the other way: a driver that has a canvas hands one
   * over (`runtime/driver/textMetrics`), built from the same font string the
   * painter sets, and `textWidth` is what blocks ask through.
   *
   * Undefined is the headless case and answers zero rather than guessing.
   */
  private measure: TextMeasure | undefined;
  /**
   * What time it is out there, and which zone that is — lent by the driver.
   *
   * THE THIRD THING THE ENGINE CANNOT KNOW, beside the width of a letter and
   * the browser's storage, and lent the same way and for the same reason: this
   * half has no machine and no locale by design, and `time` answers a
   * different question — seconds since the world STARTED, which is what a
   * cooldown is measured in (specs/CLOCK_PLAN.md).
   *
   * Undefined is the headless case and answers a FIXED moment rather than the
   * real one (`core/clock`, NO_CLOCK). A test, a rule demo and a check all run
   * headless, and a clock that answered the real time there would make every
   * one of them differ between runs.
   */
  private clock: (() => number) | undefined;
  private zoneOffset = 0;
  /**
   * The moment this frame is at, sampled once at the top of `tick`.
   *
   * For the same reason `elapsed` is advanced there: every step and handler in
   * one frame should read ONE value, or two blocks a line apart could land on
   * opposite sides of a second and a project that compared them would see time
   * run backwards within a frame.
   */
  private moment = NO_CLOCK;
  /** Actor templates by the module path a scene names them with (`define`). */
  private readonly types = new Map<string, ActorTemplate>();
  // The previous tick's pressed set, so a rule step can detect rising/falling
  // edges (a key *just* pressed or released) rather than only the held state.
  // Advanced at the end of each `tick`.
  private previousKeys: ReadonlySet<string> = new Set();
  // The mouse, on the same terms: held buttons, the previous tick's for edges,
  // and where the pointer is. Buttons carry OUR names — 'left', 'middle',
  // 'right' (core/pointer).
  private buttons: ReadonlySet<string> = new Set();
  private previousButtons: ReadonlySet<string> = new Set();
  // IN VIEWPORT PIXELS, measured from the top left of the window onto the
  // world — which is what the driver can actually report, since that is where
  // the pointer is. Turning it into a place in the WORLD needs the camera, and
  // the camera is here (`mousePosition`).
  private pointer = new Vector(0, 0);

  constructor(init: WorldInit) {
    this.id = init.id;
    this.name = init.name;
    this.actors = new ActorCollection(this.actorList);

    for (const rule of init.rules) {
      this.membership.add(rule);
    }
    const rules = this.membership.items();

    // Seed world-scoped properties from every present rule's defaults. A world
    // that wants other values is TOLD them, by the same `set` an event handler
    // calls — see WorldBuilder's note on the call log.
    for (const rule of rules) {
      for (const property of Object.values(rule.properties)) {
        this.store.set(property, coerce(property, property.default));
      }
    }
    // …and the world's OWN, which belong to no rule. After the rules, so a
    // world declaring a name one of its rules also uses gets its own value:
    // the file in front of the learner wins over one they imported.
    for (const property of init.ownProperties ?? []) {
      this.defineOwnProperty(property, property.default);
    }

    this.appliedEffects = [];
    this.clearColor = rgba(DEFAULT_BACKDROP_COLOR);

    // Layers, back to front, with the default guaranteed. A world told nothing
    // has exactly one, which is every world today — so an actor always has
    // somewhere to be and nothing has to special-case its absence.
    this.baseLayers = init.layers ?? [];
    this.worldSpace.layers = this.worldLayersFor(undefined);
    // The screen is flat: one layer, which its actors and background are on
    // (specs/ONE_WORLD_PLAN.md).
    this.layerList = [makeLayer({id: DEFAULT_LAYER_ID})];
    this.layerIndex.set(DEFAULT_LAYER_ID, 0);
    this.cameraList = [makeCamera({id: DEFAULT_CAMERA_ID})];
    this.cameraCollection = new CameraCollection(
      this.cameraList,
      () => this.viewportSpaces,
    );
    for (const camera of this.cameraList) {
      camera.world = this;
    }

    // The per-tick order is the active rules' steps.
    for (const rule of rules) {
      this.stepList.push(...Object.values(rule.steps));
    }
    this.scheduler = new Scheduler(this.stepList);
  }

  get<T>(property: Property<T>): T {
    if (!this.store.has(property)) {
      throw new Error(
        `World '${this.id}' has no property '${property.id}' ` +
          `(is rule '${property.ownerId}' in use?)`,
      );
    }
    return this.store.get(property) as T;
  }

  set<T>(property: Property<T>, value: T): void {
    this.store.set(property, coerce(property, value));
  }

  /**
   * Give the world a slot for a property no rule declared.
   *
   * The world's counterpart to the overrides an Actor is built with, and the
   * whole of what `WorldBuilder.defineProperty` needs from here: `get` and
   * `set` already take any property, and the only thing they insist on is that
   * the slot exists.
   *
   * Idempotent-by-overwrite on purpose. A world module declares its properties
   * as it loads, and a hot reload replays that module against a world that may
   * already be running; re-seeding a slot to the value the file now states is
   * what "the default changed" should mean.
   */
  defineOwnProperty<T>(property: Property<T>, value: T): void {
    if (!this.store.has(property)) {
      this.ownProperties.push(property as Property<unknown>);
    }
    this.store.set(property, coerce(property, value));
  }

  act(action: WorldAction, ...args: unknown[]): void {
    if (takeMine()) {
      this.countRun('block', action, undefined, args);
    }
    action.apply(this, ...args);
  }

  /**
   * Play a one-shot effect on an actor from its start, take it off when it
   * is over, and then run `then` (specs/SIMPLE_EFFECTS_PLAN.md). An effect
   * that says no length is added and stays, and `then` runs at once.
   */
  playEffect(
    actor: Actor,
    path: string,
    document: AppliedEffectSpec['document'],
    values?: AppliedEffectSpec['values'],
    then?: () => void,
  ): void {
    this.playEffectOn([actor], path, document, values, then);
  }

  /**
   * The same on several actors at once, followed once: `then` waits for the
   * first of them, and runs at once where there is none.
   */
  playEffectOn(
    actors: readonly Actor[],
    path: string,
    document: AppliedEffectSpec['document'],
    values?: AppliedEffectSpec['values'],
    then?: () => void,
  ): void {
    const own = takeMine();
    const seconds = oneShotSeconds(document, values);
    for (const actor of actors) {
      if (own) {
        this.countRun('block', PLAYED_EFFECT, actor, []);
      }
      // Played again before it is over, it is ignored: it neither starts
      // over nor follows twice, so a door bumped twice spends one key.
      if (this.oneShots.some(one => one.actor === actor && one.path === path)) {
        continue;
      }
      actor.playEffect(path, document, values);
      if (seconds !== undefined) {
        this.oneShots.push({
          actor,
          path,
          left: seconds,
          then: actor === actors[0] ? then : undefined,
        });
      }
    }
    if (seconds === undefined || actors.length === 0) {
      then?.();
    }
  }

  /**
   * Play a one-shot effect over the whole screen from its start, take it off
   * when it is over, and then run `then`, as {@link playEffect} does for an
   * actor. It goes on across a scene change.
   */
  playScreenEffect(
    path: string,
    document: AppliedEffectSpec['document'],
    values?: AppliedEffectSpec['values'],
    then?: () => void,
  ): void {
    if (takeMine()) {
      this.countRun('block', PLAYED_EFFECT, undefined, []);
    }
    if (this.oneShots.some(one => !one.actor && one.path === path)) {
      return;
    }
    const at = this.screenEffectList.findIndex(effect => effect.path === path);
    const spec: AppliedEffectSpec = {
      path,
      document,
      ...(values ? {values} : {}),
      plays: (at >= 0 ? (this.screenEffectList[at].plays ?? 0) : 0) + 1,
    };
    if (at >= 0) {
      this.screenEffectList[at] = spec;
    } else {
      this.screenEffectList.push(spec);
    }
    const seconds = oneShotSeconds(document, values);
    if (seconds === undefined) {
      then?.();
      return;
    }
    this.oneShots.push({path, left: seconds, then});
  }

  private advanceOneShots(delta: number): void {
    if (this.oneShots.length === 0) {
      return;
    }
    const over = this.oneShots.filter(one => (one.left -= delta) <= 0);
    this.oneShots = this.oneShots.filter(one => one.left > 0);
    for (const one of over) {
      // Played again since: the later play takes it off.
      const again = this.oneShots.some(
        other => other.actor === one.actor && other.path === one.path,
      );
      if (!again) {
        if (one.actor) {
          one.actor.removeEffect(one.path);
        } else {
          this.removeScreenEffect(one.path);
        }
      }
      one.then?.();
    }
  }

  /** Answer a rule's world-scoped query (e.g. Collision's `TouchingQuery`). */
  query<T>(query: WorldQuery<T>, ...args: unknown[]): T {
    return query.evaluate(this, ...args);
  }

  /**
   * Actors asked to leave while a tick was in progress; swept when it ends.
   * See {@link removeActor}.
   */
  private readonly leaving = new Set<Actor>();
  /** One-shot effects still playing, and what each is followed by. */
  private oneShots: Array<{
    /** None for one played on the screen. */
    actor?: Actor;
    path: string;
    left: number;
    then?: () => void;
  }> = [];
  /** Whether a tick is running, which is what makes removal deferred. */
  private inTick = false;
  /** Whether the game is paused — see {@link pause}. */
  private paused = false;

  /**
   * Whether the world is inside a frame right now.
   *
   * Which is the same as "a handler is running": handlers are flushed inside
   * `tick`. `WorldBuilder.act` asks, to tell an action that is part of what the
   * world IS from one that merely happened while it ran.
   */
  get ticking(): boolean {
    return this.inTick;
  }
  /** Sounds raised since the driver last drained, in the order raised. */
  private readonly queuedSounds: SoundCue[] = [];
  /** What the action key would act on this frame, and for whom. */
  private offers: ActionOffer[] = [];
  /** Pictures of kinds shown over actors, until a moment (`showHint`). */
  private hints: {on: Actor; kind: string; from: number; until: number}[] = [];
  /** One unplaced actor per kind, for its picture (`showHint`). */
  private readonly kindSamples = new Map<string, Actor | null>();
  /** What has run, by the thing and then by the kinds it ran on. */
  private readonly runs = new Map<Ran, Map<string, RunCount>>();
  private runsVersion = 0;
  /** The track playing, or undefined for silence (specs/SOUND.md). */
  private track: string | undefined;

  /**
   * Place an actor, in `layer` or in the default one.
   *
   * An unknown layer id is the default rather than an error: the id comes from
   * a scene or a dropdown naming a layer, and a layer deleted while something
   * still names it should put its actors somewhere visible
   * rather than take the world down. The same reasoning as a `use rule` naming
   * a rule that has gone.
   */
  addActor(actor: Actor, layer?: string): Actor;
  addActor(
    template: ActorTemplate,
    id?: string,
    type?: string,
    layer?: string,
  ): Actor;
  /**
   * Place an actor, or make one from a template and place that.
   *
   * TWO shapes because one BLOCK reaches both. `add actor` generates
   * `world.addActor(Template, id, type, layer)`, and under `when this screen
   * loads` that lands on `WorldBuilder`; in a rule step or an event handler —
   * spawning a bullet, splitting an asteroid — it lands here. A method that
   * existed on one of them only is a crash carrying the block's own name at the
   * moment a learner runs their game (`builderSurface.test`), so the two agree.
   *
   * The template form is told apart by duck-typing rather than by importing
   * `ActorBuilder` for an `instanceof`: that import would be a cycle, and the
   * same trade is already made in `Traited`'s coercion.
   */
  addActor(
    subject: Actor | ActorTemplate,
    idOrLayer?: string,
    type?: string,
    layer?: string,
  ): Actor {
    const own = takeMine();
    if (typeof (subject as ActorTemplate).instantiate !== 'function') {
      return this.place(subject as Actor, idOrLayer);
    }
    const template = subject as ActorTemplate;
    const actor = template.instantiate(
      this.resolveInstanceId(template, idOrLayer),
      type,
    );
    // The kind's own per-frame steps, if it declared any. After instantiate so
    // the type is settled: `Actor.type` falls back to the instance id when the
    // caller named none, and that is the type the step has to walk.
    this.useActorKind(actor.type, template);
    if (own) {
      this.countRun('block', ADDED_ACTOR, actor, []);
    }
    return this.place(actor, layer);
  }

  /**
   * A free id for a new instance.
   *
   * A block's id is stable and unique in a WORLD, which is what makes it the
   * right name for something placed once while describing one. It is neither
   * once the same block runs again — a spawn in a step fires every frame — so a
   * taken id gains an ordinal. An id nobody asked for gets a random one, since
   * there is no name to keep.
   */
  private resolveInstanceId(
    template: ActorTemplate,
    explicitId?: string,
  ): string {
    const base = explicitId ?? template.id;
    if (!this.hasActor(base)) {
      return base;
    }
    if (explicitId === undefined) {
      return `${template.id}-${crypto.randomUUID()}`;
    }
    let ordinal = this.nextOrdinal.get(base) ?? 2;
    while (this.hasActor(`${base}#${ordinal}`)) {
      ordinal += 1;
    }
    this.nextOrdinal.set(base, ordinal + 1);
    return `${base}#${ordinal}`;
  }

  /**
   * Take what an actor KIND declares for all of its actors: its drawing, its
   * animations and its change events. Once per type, however many of the
   * kind there are. Called where the template and the TYPE it is placed
   * under are both in hand: `addActor` here and `loadScene` on the builder.
   */
  useActorKind(type: string, template: ActorTemplate): void {
    // A kind's picture, remembered against the same type its steps are bound
    // to, and independently of them: a Label declares a drawing and no steps,
    // which is the commonest shape an interface actor has (specs/UI_ACTORS.md).
    if (template.ownDrawing && !this.kindDrawings.has(type)) {
      this.kindDrawings.set(type, template.ownDrawing);
    }
    // …and its animations, the same way: by the type, once.
    if (
      template.ownAnimations &&
      Object.keys(template.ownAnimations).length &&
      !this.kindAnimations.has(type)
    ) {
      this.kindAnimations.set(type, {
        timelines: template.ownAnimations,
        effects: template.animationEffects ?? {},
      });
    }
    if (template.ownChanges?.length && !this.kindChanges.has(type)) {
      this.kindChanges.set(type, template.ownChanges);
    }
  }

  /**
   * The `intrinsic size` property, resolved through the membership rather than
   * imported.
   *
   * `renderSnapshot` reaches Space's properties the same way and for the same
   * reason: the World holds rules it was given, and importing one of them here
   * would make the core depend on a rule it is supposed to merely run.
   */
  private intrinsicSizeProperty(): Property<Vector> | undefined {
    return this.positionalProperty(SPATIAL.intrinsicSize);
  }

  /** …and `scale`, which is the other half of how big a thing is drawn. */
  private scaleProperty(): Property<Vector> | undefined {
    return this.positionalProperty(SPATIAL.scale);
  }

  /**
   * The `Has a Style` trait's `theme`, if this world's rules declare it.
   *
   * Asked of the RULES rather than imported, exactly as the positional
   * properties above are: the rule is a foundation one, but a world that
   * shadowed it with one of its own should be answered from the rule that is
   * actually in play.
   */
  private styleThemeProperty(): Property<string> | undefined {
    const styled = this.membership.items().find(r => r.id === STYLED.rule);
    const trait: Trait | undefined = styled?.traits[STYLED.trait];
    return trait?.properties[STYLED.theme] as Property<string> | undefined;
  }

  private positionalProperty(id: string): Property<Vector> | undefined {
    const spatial = this.membership.items().find(r => r.id === SPATIAL.rule);
    const positional: Trait | undefined = spatial?.traits[SPATIAL.trait];
    return positional?.properties[id] as Property<Vector> | undefined;
  }

  private place(
    actor: Actor,
    layer: string = DEFAULT_LAYER_ID,
    space?: Space,
  ): Actor {
    // The back-reference an actor-scoped action or query reads to reach the
    // world (see `Actor.world`). Set here because placement is what makes it
    // true, and cleared when it leaves (`detach`) for the same reason.
    actor.world = this;
    // The zero its age counts from. Placement is what starts the clock, so a
    // template instantiated and placed twice gives two actors of different ages.
    actor.bornAt = this.elapsed;
    // Into the space asked for; else a Viewport onto the screen, which is
    // the only place one means anything; else the World
    // (specs/ONE_WORLD_PLAN.md). Against that space's layers: the root's
    // own, the World's scene's (specs/LAYERS_PLAN.md).
    const target =
      space ?? (actor.has(ViewportTrait) ? this.rootSpace : this.here().space);
    const known =
      target === this.rootSpace
        ? this.layerIndex.has(layer)
        : target.layers.some(held => held.id === layer);
    actor.layer = known ? layer : DEFAULT_LAYER_ID;
    actor.space = target;
    // A drawn actor's size is DECLARED, so it is known the moment the actor
    // exists and never measured. Everything that asks how big an actor is
    // reads `intrinsic size` — the click box (rules/mouse), the collision box,
    // "Stays in the Scene" — so a Button is the size of the picture it draws
    // without anything looking at pixels (specs/DRAWING.md).
    const drawing = this.kindDrawings.get(actor.type);
    if (drawing) {
      const property = this.intrinsicSizeProperty();
      if (property) {
        // ASKED OF THIS ACTOR, because the size is per-instance: two Buttons
        // of one kind may be two widths (`ActorDrawing.size`). It is asked
        // again wherever the drawing runs, so a size that CHANGES is followed
        // rather than frozen here — see `renderSnapshot`.
        const {width, height} = drawing.size(actor, this);
        actor.set(property, new Vector(width, height));
      }
    }
    this.actorList.push(actor);
    this.actorsById.set(actor.id, (this.actorsById.get(actor.id) ?? 0) + 1);
    // A Viewport gets a space of its own, seen through a camera of its own
    // that starts at the middle of what it shows (`rules/viewport`). After
    // its size is known, since the space is as big as the window at first.
    if (actor.has(ViewportTrait) && !this.viewportSpaceOf(actor)) {
      const space = new Space(
        `${ROOT_SPACE_ID}/${actor.id}`,
        actor,
        this.worldSpace.bounds,
      );
      // Every Viewport shows the World (specs/ONE_WORLD_PLAN.md), which
      // until a scene says otherwise is as big as the first Viewport's window.
      space.mirrorOf = this.worldSpace;
      this.viewportSpaces.push(space);
      if (this.worldSpace.loads.length === 0) {
        // One in the World is part of a scene still loading, whose size wins.
        if (!this.worldSized && actor.space !== this.worldSpace) {
          this.worldSpace.bounds = this.worldFloor();
        }
      } else {
        // …and one placed after the World has its scene is shown it at once,
        // so `when ⟨Viewport⟩ shows a scene` means the same for either.
        this.emit(ViewportShowsSceneEvent, actor, this.worldSpace.shown ?? '');
      }
      space.bounds = this.worldSpace.bounds;
      // THE VIEWPORT'S ONE CAMERA, at the middle of its window, looking at
      // the World (specs/ONE_WORLD_PLAN.md). What it elects is said by
      // `setViewportCamera`, from what its placement stores.
      const view = this.viewSizeOf(actor);
      const camera = makeCamera({
        id: `${actor.id}:${DEFAULT_CAMERA_ID}`,
        position: new Vector(view.x / 2, view.y / 2),
      });
      camera.space = this.worldSpace;
      camera.window = actor;
      camera.world = this;
      space.camera = camera;
    }
    // …and the actor will hear that it exists, which is the one event every
    // actor gets without electing anything (`rules/spatial`). NOT HERE, so a
    // handler that adds ANOTHER actor — the commonest thing to do in one — is
    // not growing this list while somebody is walking it; and not on the
    // general queue either, which would leave the actor drawn once before it
    // had been set up. See `settleCreations`.
    this.creating.push(actor);
    return actor;
  }

  /**
   * Run `is created` for every actor made and not yet told, and for the
   * actors those handlers make, before anything is drawn.
   *
   * An actor's creation handler is where what it does on being made lives:
   * the definitional work that is not a value (specs/ACTORS_AS_DATA_PLAN.md).
   * So it runs ONCE THE ACTOR EXISTS AND BEFORE IT IS FIRST DRAWN, which can
   * be the tick that made it. Called at the start of a tick, before the
   * steps, so an actor placed while the world was built is set up before
   * anything moves it; at the end of one, after the handlers, so an actor a
   * handler made is set up in the tick that made it; and at the start of
   * `renderSnapshot`, so nothing is drawn unannounced — the driver's first
   * frame, a thumbnail and a play check alike.
   *
   * Never inside the call that placed the actor, which is why there is a
   * list: placing from a handler is ordinary, and the list being walked
   * here is this one, not the world's. A handler that makes actors makes
   * another round, up to a bound, past which they wait for the next call —
   * so an actor that makes another of itself costs a frame each, rather
   * than hanging this one.
   */
  private settleCreations(): void {
    if (this.settling || this.creating.length === 0) {
      return;
    }
    // Looked up by id rather than imported: core cannot reach the rule
    // layer, and this is the same door `renderSnapshot` opens for the
    // transform. A world without that rule has nobody to tell.
    const created = this.spatialEvent(SPATIAL.created);
    if (!created) {
      this.creating = [];
      return;
    }
    this.settling = true;
    try {
      for (
        let round = 0;
        round < CREATION_ROUNDS && this.creating.length > 0;
        round++
      ) {
        const batch = this.creating;
        this.creating = [];
        for (const actor of batch) {
          // Gone before it was told, by a handler or a step: there is no
          // actor left to set up.
          if (actor.world !== this || this.leaving.has(actor)) {
            continue;
          }
          for (const handler of actor.handlersFor(created)) {
            this.withActor(actor, () => handler(this, actor));
          }
        }
      }
    } finally {
      this.settling = false;
    }
  }

  /**
   * One of the Spatial rule's events, if that rule is in play.
   *
   * Absent for a world built without the foundation, which is a world with no
   * positions in it — nothing to raise the event on and nothing to hear it.
   */
  private spatialEvent(id: string): GameEvent | undefined {
    const spatial = this.membership
      .items()
      .find(one => one.id === SPATIAL.rule);
    return spatial?.events?.[id];
  }

  /** The cameras this world holds. Never empty; the default is among them. */
  get cameras(): CameraCollection {
    return this.cameraCollection;
  }

  /** A Viewport's one camera, or nothing for an actor that is not one. */
  cameraOf(viewport: Actor | undefined): Camera | undefined {
    return viewport ? this.viewportSpaceOf(viewport)?.camera : undefined;
  }

  /**
   * Set up a Viewport's camera: the traits it elects, how much it magnifies,
   * and where it starts. What a placement's stored camera compiles to
   * (`blockly/placementCameras`), which runs in the placement's own code where
   * `actor` is the Viewport.
   *
   * THROWS FOR ANYTHING THAT IS NOT A VIEWPORT: a camera set up on a Panel can
   * never look at anything, and holding it in silence is the failure this lab
   * keeps meeting.
   */
  setViewportCamera(
    viewport: Actor,
    init: {
      traits?: readonly Trait[];
      zoom?: number;
      rotation?: number;
      position?: Vector;
    },
  ): Camera {
    const camera = this.cameraOf(viewport);
    if (!camera) {
      throw new Error(
        `world-lab: “${viewport.id}” is not a Viewport, so it has no camera ` +
          `to set up`,
      );
    }
    for (const trait of init.traits ?? []) {
      if (!camera.has(trait)) {
        camera.addTrait(trait);
      }
    }
    if (init.zoom !== undefined) {
      camera.zoom = validZoom(init.zoom);
    }
    if (init.rotation !== undefined) {
      camera.rotation = validRotation(init.rotation);
    }
    if (init.position) {
      camera.position = new Vector(init.position.x, init.position.y);
    }
    return camera;
  }

  /**
   * The camera the game is seen through: the first Viewport's, or the
   * screen's in a World with no Viewport.
   */
  gameCamera(): Camera {
    return this.viewportSpaces[0]?.camera ?? this.activeCamera();
  }

  /** Set how much a camera magnifies; anything but a size above zero is 1. */
  zoomCamera(camera: Camera | undefined, zoom: number): void {
    if (camera) {
      camera.zoom = validZoom(zoom);
    }
  }

  /** The screen's camera, which the view of the screen is taken through. */
  activeCamera(): Camera {
    return this.cameraList[0];
  }

  /** The screen's camera. */
  camera(): Camera {
    return this.cameraList[0];
  }

  /**
   * Move the screen's camera, in screen pixels.
   *
   * Copied rather than adopted, like a slot's offset and for the same reason:
   * sharing one Vector with the world would let a later mutation move the view
   * with no call.
   */
  setCameraPosition(position: Vector): this {
    this.cameraList[0].position = new Vector(position.x, position.y);
    return this;
  }

  /** How far from the camera a layer is (core/Layer); 1 if not drawable. */
  setLayerDepth(depth: number, layer?: string): this {
    this.layerHere(layer).depth = validDepth(depth);
    return this;
  }

  /** How a layer's actors are ordered, `list` or `view` (core/Layer). */
  setLayerOrder(order: LayerOrder, layer?: string): this {
    this.layerHere(layer).order = validOrder(order);
    return this;
  }

  /** The World's layers, back to front. Index is draw order. */
  get layers(): readonly Layer[] {
    return this.worldSpace.layers;
  }

  /** A layer of the World by id, or undefined. */
  layer(id: string): Layer | undefined {
    return this.worldSpace.layers.find(held => held.id === id);
  }

  /** Where a layer is in a space's draw order — the World's when none is named. */
  drawIndexOf(layer: string, space?: Space): number {
    if (space === this.rootSpace) {
      return this.layerIndex.get(layer) ?? 0;
    }
    const at = (space ?? this.worldSpace).layers.findIndex(
      held => held.id === layer,
    );
    return at < 0 ? 0 : at;
  }

  /**
   * The World's layers for a scene: the ones the world was described with
   * (`WorldInit.layers`), the default among them, and any the scene uses that
   * it was not, with the scene's backgrounds (specs/WORLD_LAYERS_PLAN.md).
   */
  private worldLayersFor(scene: WorldScene | undefined): Layer[] {
    return layersFor(this.baseLayers, scene);
  }

  /** A space's layers, back to front. */
  private layersOf(space: Space): readonly Layer[] {
    return space === this.rootSpace ? this.layerList : space.layers;
  }

  /**
   * The layer of `space` that `named` names: by name, then by id, then by
   * name ignoring case and surrounding space. A name no layer has is an
   * error, naming the layers there are.
   */
  layerNamed(named: string, space: Space = this.here().space): Layer {
    const layers = this.layersOf(space);
    const folded = String(named).trim().toLowerCase();
    const found =
      layers.find(layer => layer.name === named) ??
      layers.find(layer => layer.id === named) ??
      layers.find(layer => layer.name.trim().toLowerCase() === folded);
    if (!found) {
      throw new Error(
        `There is no layer called “${named}”. The layers are ` +
          `${layers.map(layer => `“${layer.name}”`).join(', ')}.`,
      );
    }
    return found;
  }

  /** The name of the layer an actor is on — `layer of ⟨actor⟩`. */
  layerOf(actor: Actor): string {
    const space = actor.space ?? this.worldSpace;
    const layers = this.layersOf(space);
    return (
      layers.find(layer => layer.id === actor.layer)?.name ??
      actor.layer ??
      DEFAULT_LAYER_ID
    );
  }

  /** Whether an actor is on the layer `named` names in its own space. */
  isInLayer(actor: Actor, named: string): boolean {
    return (
      actor.layer === this.layerNamed(named, actor.space ?? this.worldSpace).id
    );
  }

  /** Every actor on the layer `named` names, in the space the code is in. */
  actorsInLayer(named: string): Actor[] {
    const space = this.here().space;
    const id = this.layerNamed(named, space).id;
    return this.actors
      .inLayer(id)
      .filter(actor => (actor.space ?? this.worldSpace) === space);
  }

  /**
   * Move an actor, and what it carries, onto another of its space's layers,
   * named as `layerNamed` reads a name.
   *
   * Immediate even mid-tick: nothing is spliced, so a loop walking the world
   * is undisturbed. The running game draws it in front of what is already on
   * the new layer.
   */
  moveToLayer(actor: Actor, layer: string): boolean {
    if (!this.actorList.includes(actor)) {
      return false;
    }
    const id = this.layerNamed(layer, actor.space ?? this.worldSpace).id;
    const move = (one: Actor) => {
      one.layer = id;
      one.children().forEach(move);
    };
    move(actor);
    return true;
  }

  /**
   * Put an actor where another is, and on its layer — `move ⟨a⟩ to ⟨b⟩`.
   * Both must be in one space; a layer means nothing across two.
   */
  moveTo(actor: Actor, target: Actor): boolean {
    if (!this.actorList.includes(actor) || !this.actorList.includes(target)) {
      return false;
    }
    if (
      (actor.space ?? this.worldSpace) !== (target.space ?? this.worldSpace)
    ) {
      throw new Error(
        `“${actor.id}” cannot move to “${target.id}”: one is in the World ` +
          'and the other on the screen.',
      );
    }
    actor.set(PositionProperty, target.get(PositionProperty));
    return this.moveToLayer(actor, target.layer ?? DEFAULT_LAYER_ID);
  }

  /**
   * Take an actor out of the world.
   *
   * The other half of `addActor`, and a thing a learner asks for directly:
   * "when the player touches a coin, remove the coin". Takes the actor or its
   * id, and says whether there was one to remove.
   *
   * DEFERRED while a tick is running, and immediate otherwise. A removal
   * almost always comes from inside the tick that noticed it — an event
   * handler, a rule's step — where the world is being walked by whatever is
   * running, and splicing the list underneath a `for each` would skip the
   * actor after the one removed. The sweep happens after the steps and their
   * events, still before the frame is drawn, so the coin is gone from the
   * picture the learner sees.
   */
  removeActor(actor: Actor | string): boolean {
    const target =
      typeof actor === 'string'
        ? this.actorList.find(candidate => candidate.id === actor)
        : actor;
    const own = takeMine();
    if (!target || !this.actorList.includes(target)) {
      return false;
    }
    if (own) {
      this.countRun('block', REMOVED_ACTOR, target, []);
    }
    if (this.inTick) {
      this.leaving.add(target);
      return true;
    }
    this.detach(target);
    return true;
  }

  /** Actually take it out: off the list, and no longer pointing at this world. */
  private detach(actor: Actor): void {
    // Its children first: a parent's children are part of what it is, so
    // they go with it and hear `is removed` themselves (specs/PARENTING.md).
    // Nobody hears a loss — there is no actor left to have lost anything.
    for (const child of this.childrenOf(actor)) {
      this.detach(child);
    }
    // …and the actor hears that it is going. Here rather than in
    // `removeActor`, because that has two paths — straight out, or added to
    // the set swept at the end of a tick — and this is the one moment both of
    // them pass through.
    const removed = this.spatialEvent(SPATIAL.removed);
    if (removed && this.actorList.includes(actor)) {
      this.emit(removed, actor);
    }
    const index = this.actorList.indexOf(actor);
    if (index >= 0) {
      this.actorList.splice(index, 1);
      const left = (this.actorsById.get(actor.id) ?? 1) - 1;
      if (left > 0) {
        this.actorsById.set(actor.id, left);
      } else {
        this.actorsById.delete(actor.id);
      }
    }
    // The back-references `addActor` set; an actor that is nowhere should not
    // be able to reach the world it used to be in, nor claim a layer in it.
    actor.world = undefined;
    actor.layer = undefined;
    // A Viewport removed takes its camera and window with it. The World it
    // showed is not its, and stays.
    const space = this.viewportSpaceOf(actor);
    if (space) {
      this.viewportSpaces.splice(this.viewportSpaces.indexOf(space), 1);
    }
    actor.space = undefined;
  }

  /**
   * The actors carried by `actor`, in placement order — asked here rather
   * than stored on the parent, so a `parent` set anywhere is the one answer
   * (specs/PARENTING.md).
   */
  childrenOf(actor: Actor): Actor[] {
    return this.actorList.filter(candidate => candidate.parent() === actor);
  }

  /**
   * Stop the game moving, and keep it listening.
   *
   * A paused world still ticks: the clock runs, the driver draws, and the
   * `sense` phase runs — key and mouse edges become events, so a pause menu's
   * buttons still hear a click and Tab still walks the focus — and every
   * event handler runs, since handlers are how a menu answers. What stops is
   * every step after `sense`: nothing decides, moves, collides, settles or
   * animates until {@link resume}. That is what "paused" means to a player,
   * and it needs no rule to know it is paused (specs/UI_ACTORS.md).
   *
   * The interface actors that DO something each frame — a slider following
   * the pointer, a field sliding its caret — are steps too, and stop with
   * the rest; a pause menu is buttons, and buttons are events.
   */
  pause(): void {
    this.paused = true;
  }

  /** The other end of {@link pause}. */
  resume(): void {
    this.paused = false;
  }

  isPaused(): boolean {
    return this.paused;
  }

  /** Whether an actor with `id` is already in this world. */
  hasActor(id: string): boolean {
    return this.actorsById.has(id);
  }

  /** The index, and the moment it was built for. */
  private index?: SpatialIndex;
  private indexAt = -1;
  private indexMark = -1;
  private indexCount = -1;

  /**
   * Which STEP is running, counted from the start of the world.
   *
   * The stamp the spatial index is kept against, and the reason it is a step
   * rather than a frame: a step is exactly the unit of "somebody may have moved
   * things". Two questions inside one step get one index — which is what makes
   * a search affordable, since a flood asks hundreds in a row — and the first
   * question in the next step gets a fresh one, which is what makes a collision
   * test right, since it runs after everything has moved.
   */
  private stepMark = 0;

  /** Called by the {@link Scheduler} as each step begins. */
  beginStep(): void {
    this.stepMark += 1;
  }

  /**
   * Every actor whose middle is within `radius` of a place.
   *
   * The world's own spatial question, answered through a grid of buckets
   * (`core/spatialIndex`) rather than by measuring every actor. From a PLACE
   * rather than from an actor, which is the whole reason it is here and not a
   * list operation: a search asking whether a square is clear has no actor to
   * ask about, and neither has "what is near where I am going".
   *
   * REBUILT ONCE PER STEP THAT ASKS, and only for the steps that ask. A step is
   * the unit of "somebody may have moved things", so a question asked after a
   * step that moved everything gets a fresh answer, and four hundred questions
   * inside one step get one index — which is the difference between a search
   * being affordable and being a frozen frame.
   *
   * It costs a rebuild per querying step, which is an O(n) pass: measured at a
   * tenth of a millisecond for a thousand actors, against the O(n²) it exists
   * to replace. Two consumers asking in two different phases are not building
   * the same index twice — they are asking about two different moments, and one
   * shared answer would be wrong for one of them.
   *
   * BEFORE THE FIRST STEP there is no such moment, so the stamp falls back to
   * the clock and the population — a world being described is one where nothing
   * is running, and the questions asked there are about what has been placed.
   *
   * An empty list if nothing has a position: a world with no Spatial rule is a
   * world where "near" has no meaning, which is not an error to raise at a
   * learner mid-game.
   */
  actorsNear(
    at: {x: number; y: number},
    radius: number,
    only?: {type?: string; trait?: Trait},
    /**
     * Whose space and layer `at` is a point in: this actor's, else the actor
     * in hand's, else the root's and any layer. What is near it in another
     * space or on another layer is not near it at all (specs/VIEWPORT_PLAN.md).
     */
    sameSpaceAs?: Actor,
  ): Actor[] {
    const found = this.positional();
    if (!found) {
      return [];
    }
    const {trait, position} = found;
    const positionOf = (actor: Actor) => actor.get(position);
    if (
      !this.index ||
      this.indexMark !== this.stepMark ||
      this.indexAt !== this.elapsed ||
      this.indexCount !== this.actorList.length
    ) {
      const index = new SpatialIndex();
      for (const actor of this.actorList) {
        if (actor.has(trait)) {
          index.add(actor, positionOf(actor));
        }
      }
      this.index = index;
      this.indexMark = this.stepMark;
      this.indexAt = this.elapsed;
      this.indexCount = this.actorList.length;
    }
    const subject = sameSpaceAs ?? this.inHand.at(-1);
    const space = this.spaceOf(subject);
    // What is on another layer is as far away as what is in another space:
    // it is not touched and not near (specs/LAYER_DEPTH_PLAN.md).
    const layer =
      subject && !(subject instanceof Camera) && !(subject instanceof Space)
        ? subject.layer
        : undefined;
    const near = this.index
      .near(at?.x ?? 0, at?.y ?? 0, radius, positionOf)
      .filter(
        actor =>
          actor.space === space &&
          (layer === undefined || (actor.layer ?? DEFAULT_LAYER_ID) === layer),
      );
    // NARROWED HERE rather than by the caller, so a kind with two of it in a
    // world of a thousand allocates one short list instead of two long ones —
    // and so the block that asks for `the ⟨any Coin⟩ within ⟨80⟩` is one call.
    if (only?.type !== undefined) {
      return near.filter(actor => actor.type === only.type);
    }
    if (only?.trait) {
      return near.filter(actor => actor.has(only.trait!));
    }
    return near;
  }

  /**
   * The positional trait and its `position`, resolved through the membership
   * the way `renderSnapshot` resolves them — core speaking the Spatial rule's
   * vocabulary without importing it (`core/spatialKeys`).
   */
  private positional(): {trait: Trait; position: Property<Vector>} | undefined {
    const spatial = this.membership.items().find(r => r.id === SPATIAL.rule);
    const trait: Trait | undefined = spatial?.traits[SPATIAL.trait];
    const position = trait?.properties[SPATIAL.position] as
      | Property<Vector>
      | undefined;
    return trait && position ? {trait, position} : undefined;
  }

  /**
   * How many actors are in the world.
   *
   * Asked by `WorldBuilder.requireNoActors` to tell "the world exists" from
   * "the world has been populated" — only the second makes a late declaration
   * (a rule, an animation, a layer) impossible to honour.
   */
  actorCount(): number {
    return this.actorList.length;
  }

  /**
   * Raise an event for `actor`; dispatched after the current tick's steps.
   *
   * AS MANY VALUES AS THE EVENT'S SIGNATURE NAMES, in its order. One is the
   * ordinary case and every rule in the library makes that call; a designed
   * event may carry several, and a handler reads each by the name its author
   * gave it (specs/EVENT_VALUES_PLAN.md).
   */
  emit(event: GameEvent, actor: Actor, ...values: readonly unknown[]): void {
    this.events.enqueue(event, actor, ...values);
  }

  /**
   * Raise an event that is about the WORLD — a key went down, a level was
   * cleared — with no actor it happened to.
   *
   * A separate method rather than an optional argument, because the two say
   * different things and `emit(event, value)` would read as an actor with the
   * value in its place. Which of the two a rule uses is decided by where it
   * declared the event: under a trait it is an actor's, on the rule it is the
   * world's.
   *
   * Dispatched with the actor ones, after this tick's steps.
   */
  emitToWorld(event: GameEvent, ...values: readonly unknown[]): void {
    this.events.enqueue(event, undefined, ...values);
  }

  /** Queue a screen's own event for that screen alone (`SceneLoad.emit`). */
  emitTo(
    holder: EventHolder,
    event: GameEvent,
    ...values: readonly unknown[]
  ): void {
    this.events.enqueueTo(holder, event, ...values);
  }

  /**
   * One of the Main Screen's values, by the name it was declared with, or
   * undefined for a name it did not declare.
   *
   * BY NAME, as its events are (`emitNamed`): another screen, a scene, a
   * placement or a kind reads the game's values without importing the Main
   * Screen, which shows them and so cannot be imported back
   * (specs/SCREEN_STACK_PLAN.md).
   */
  valueNamed(name: string): unknown {
    const property = this.ownPropertyNamed(name);
    return property ? this.get(property) : undefined;
  }

  /** …and set it, saying whether there was one by that name. */
  setValueNamed(name: string, value: unknown): boolean {
    const property = this.ownPropertyNamed(name);
    if (property) {
      this.set(property, value);
    }
    return property !== undefined;
  }

  private ownPropertyNamed(name: string): Property<unknown> | undefined {
    return this.ownProperties.find(
      property => property.id === name || property.name === name,
    );
  }

  /**
   * Register one of the world's own events under the name it reads by.
   *
   * WHY A REGISTRY AND NOT AN IMPORT. A scene raises the world's events, and a
   * scene's module cannot import the world's: the world LOADS the scene, so that
   * is a cycle, and a `.scene` is meant to be loadable by several worlds, so it
   * cannot name one anyway (specs/SCENE_EVENTS_PLAN.md).
   *
   * So the world says what it holds and the scene names one — the third time a
   * name arriving as DATA has needed this, beside `define` for actor kinds and
   * `defineTheme` for themes. The preamble emits one call per declared event.
   */
  defineEvent(name: string, event: GameEvent): void {
    this.namedEvents.set(name, event);
  }

  private readonly namedEvents = new Map<string, GameEvent>();

  /**
   * Raise one of the world's events, by name.
   *
   * BY NAME, because a scene cannot import the world that loads it: the world
   * registers what it declares and the scene says the word
   * (specs/SCENE_EVENTS_PLAN.md).
   *
   * A name that names nothing raises nothing and says so, which is the
   * emptiest correct answer rather than a guard against anything reachable. A
   * project has one world, and a scene's `emit` is a block type that exists only
   * because that world declared the event — so the name is always one the
   * preamble registered. Nothing calls this with a name of its own invention.
   */
  emitNamed(name: string, ...values: readonly unknown[]): boolean {
    const event = this.namedEvents.get(name);
    if (!event) {
      return false;
    }
    this.events.enqueue(event, undefined, ...values);
    return true;
  }

  /**
   * Handle a world event. The counterpart of `Actor.on`, and the reason a world
   * event needs no actor to be raised for: the world holds the handlers.
   */
  on(event: GameEvent, handler: WorldEventHandler): void {
    const list = this.worldHandlers.get(event);
    if (list) {
      list.push(handler);
    } else {
      this.worldHandlers.set(event, [handler]);
    }
    // Hung by a screen's code as it was shown, it goes when the screen does,
    // so showing it again does not hear the event twice
    // (specs/SCREEN_STACK_PLAN.md).
    if (this.scriptLoad?.screen) {
      this.scriptLoad.onUnload(() => this.off(event, handler));
    }
  }

  /** Stop handling a world event with this handler. */
  private off(event: GameEvent, handler: WorldEventHandler): void {
    const list = this.worldHandlers.get(event);
    const at = list?.indexOf(handler) ?? -1;
    if (list && at >= 0) {
      list.splice(at, 1);
    }
  }

  /** The load whose script is running, while it runs. */
  private scriptLoad: SceneLoad | undefined;

  /**
   * Hear an actor's event for whichever actors `subject` answers when it
   * happens: how a kind is heard from a screen's own code, so the actors
   * already in the World hear it too. Hung while a screen's script runs, it
   * goes when that load does.
   */
  onSubject(
    subject: (world: World) => ActorValue | undefined,
    event: GameEvent,
    handler: EventHandler,
  ): void {
    const entry = {subject, event, handler};
    this.subjectHandlers.push(entry);
    this.scriptLoad?.onUnload(() => {
      const at = this.subjectHandlers.indexOf(entry);
      if (at >= 0) {
        this.subjectHandlers.splice(at, 1);
      }
    });
  }

  private readonly subjectHandlers: Array<{
    subject: (world: World) => ActorValue | undefined;
    event: GameEvent;
    handler: EventHandler;
  }> = [];

  /**
   * The subject handlers for `event` whose subject holds `actor` now; used
   * by the EventQueue on flush, after the actor's own.
   */
  subjectHandlersFor(event: GameEvent, actor: Actor): EventHandler[] {
    return this.subjectHandlers
      .filter(
        entry =>
          entry.event === event &&
          // A removed actor is nobody.
          actor.world === this &&
          all(entry.subject(this) ?? []).includes(actor),
      )
      .map(entry => entry.handler);
  }

  /** Handlers registered for a world event; used by the EventQueue on flush. */
  handlersFor(event: GameEvent): readonly WorldEventHandler[] {
    return this.worldHandlers.get(event) ?? [];
  }

  /**
   * How big the world is, in world pixels — the largest scene loaded into it.
   *
   * The LARGEST rather than the first or the last, because a world may load
   * several (a level and a HUD) and the honest answer to "how big is this
   * world" is as big as the biggest thing in it. A HUD the size of the viewport
   * must not shrink the level.
   *
   * The viewport's own size until a scene says otherwise, so a world with no scene
   * is one screen big rather than zero.
   *
   * Safe to hand out directly: a Vector is immutable.
   */
  sceneBounds(actor?: Actor | Camera): Vector {
    return this.spaceOf(actor ?? this.inHand.at(-1)).bounds;
  }

  /**
   * Somewhere in the scene, picked at random — uniform over the whole rectangle.
   *
   * Here rather than in the block that offers it, because "the scene" is the
   * world's own idea and the block would otherwise have to ask for the bounds
   * and then do arithmetic on them in generated code. It also means the builder
   * can answer it (`WorldBuilder.randomPlace`), so scattering asteroids while
   * describing a world reads the same as spawning one mid-game.
   *
   * NOT seeded, so two runs differ. That is what a learner means by random, and
   * a repeatable game is a bigger idea than this block should smuggle in.
   */
  randomPlace(): Vector {
    const bounds = this.sceneBounds();
    return new Vector(Math.random() * bounds.x, Math.random() * bounds.y);
  }

  /**
   * Seconds the world has been running.
   *
   * The sum of every `delta` it has been ticked by, NOT a reading of the wall
   * clock. Three things follow, and all three are the point:
   *
   * A world that is not RUNNING does not age. A world nobody ticks does not,
   * and neither does a paused one — `tick` leaves this alone while the game is
   * paused, though it still runs the `sense` steps so the menu that paused it
   * can be clicked. That is what a learner means by "two seconds later": two
   * seconds of game, not two seconds of sitting in a menu.
   *
   * It is why `the time now` is a separate block. Everything measured in this
   * — a cooldown, a lifetime, a delay — should wait while the game does, and
   * the wall clock should not (specs/CLOCK_PLAN.md).
   *
   * It agrees exactly with anything integrated from `delta`. A bullet that has
   * traveled `speed × 2` has an age of exactly 2, because the same numbers
   * added up both times. Sampling a clock here would let the two disagree by
   * however long the frame took to draw.
   *
   * And it is stamped ONCE per frame, before any step runs, so every step in a
   * frame reads the same value. That is what lets steps sharing a moment
   * commute: two steps that both ask the time get the same answer whichever
   * order the scheduler happens to run them in (core/phases).
   */
  time(): number {
    return this.elapsed;
  }

  /**
   * How big the window onto the world is, in world pixels.
   *
   * Fixed today (core/viewport). A method rather than the constant so a rule
   * reads it the way it reads everything else about the world, and so making it
   * settable later changes nothing that asks.
   */
  viewSize(actor?: Actor | Camera): Vector {
    const subject = actor ?? this.inHand.at(-1);
    const window = this.windowSize(subject);
    // What a camera takes in is its window over its zoom, so a rule that
    // keeps a view inside the scene, or ignores small moves, measures what is
    // seen (specs/MIRRORING_PLAN.md, step 7).
    return subject instanceof Camera
      ? new Vector(window.x / subject.zoom, window.y / subject.zoom)
      : window;
  }

  /**
   * The screen's own size, in pixels: what the canvas is. Not `viewSize()`,
   * which with nothing in hand is the World's window, a docked Viewport's.
   */
  screenSize(): Vector {
    return new Vector(this.view.x, this.view.y);
  }

  /** The rectangle a subject's view is drawn into, in screen pixels. */
  private windowSize(subject: Actor | Camera | Space | undefined): Vector {
    // A camera a Viewport owns is seen through that Viewport's window, and for
    // a mirror that is not the window of the space it looks at
    // (`Camera.window`, specs/MIRRORING_PLAN.md).
    if (subject instanceof Camera && subject.window) {
      return this.viewSizeOf(subject.window);
    }
    return this.windowOf(this.spaceOf(subject));
  }

  /**
   * The window a space is seen through: a Viewport's own, the first
   * Viewport's for the World, and the screen's for the root.
   */
  private windowOf(space: Space): Vector {
    if (space.owner) {
      return this.viewSizeOf(space.owner);
    }
    return space === this.worldSpace
      ? this.worldWindow()
      : new Vector(this.view.x, this.view.y);
  }

  /** How big a Viewport is on screen: its drawn size. */
  private viewSizeOf(viewport: Actor): Vector {
    const size = this.intrinsicSizeProperty();
    const scale = this.scaleProperty();
    const intrinsic = size ? viewport.get(size) : new Vector(0, 0);
    const scaled = scale ? viewport.get(scale) : new Vector(1, 1);
    return new Vector(
      (intrinsic.x > 0 ? intrinsic.x : this.view.x) * Math.abs(scaled.x),
      (intrinsic.y > 0 ? intrinsic.y : this.view.y) * Math.abs(scaled.y),
    );
  }

  // ── Spaces (specs/VIEWPORT_PLAN.md) ──────────────────────────────────────

  /**
   * The space `subject` is in: an actor's own, a camera's own, a space
   * itself; nothing is in the root.
   */
  spaceOf(subject: Actor | Camera | Space | undefined): Space {
    if (subject instanceof Space) {
      return subject;
    }
    if (subject instanceof Camera) {
      // The world's own cameras hold no space: they are the screen's.
      return subject.space ?? this.rootSpace;
    }
    return subject?.space ?? this.here().space;
  }

  /**
   * What a world block acts on: the World, and the layer of the World actor
   * in hand if there is one (specs/ONE_WORLD_PLAN.md).
   *
   * THE WORLD FROM ANY CODE, the screen's included: `add actor`, `set
   * background` and `start scene` mean the game. The screen is acted on only
   * through the calls its own module makes for it (`loadScreen`,
   * `setScreenColor` and the rest), which hold the root while they run.
   */
  here(): {space: Space; layer?: string} {
    const subject = this.inHand.at(-1);
    // The screen while its own module holds it, and while one of the world's
    // own cameras runs, which are the screen's.
    if (
      subject === this.rootSpace ||
      (subject instanceof Camera && this.spaceOf(subject) === this.rootSpace)
    ) {
      return {space: this.rootSpace};
    }
    const space = this.worldSpace;
    return subject &&
      !(subject instanceof Space) &&
      !(subject instanceof Camera) &&
      subject.space === space
      ? {space, layer: subject.layer}
      : {space};
  }

  /** Run `fn` acting on the screen rather than the World — see `here`. */
  private onScreen<T>(fn: () => T): T {
    return this.withSpace(this.rootSpace, fn);
  }

  /**
   * Place a screen on the stack: the Main Screen's placements, or a screen
   * shown over them (`showScreen`). What a Viewport it places shows is the
   * World, which the Main Screen's module has loaded first.
   */
  loadScreen(scene: WorldScene, layer?: string): Actor[] {
    return this.onScreen(() => this.placeOnScreen(scene, layer, true));
  }

  /**
   * Put a screen the project holds on top of the stack, by its id — `show
   * screen ⟨…⟩` (specs/SCREEN_STACK_PLAN.md). The same screen shown twice is
   * two screens. A key nothing registered shows nothing.
   */
  showScreen(key: string): Actor[] {
    const held = this.scenes.get(key);
    return held ? this.loadScreen(held) : [];
  }

  /**
   * Take the top screen off, with whatever was put up over it, and say
   * whether there was one to take — `go back`. The Main Screen is never
   * taken off.
   */
  goBack(): boolean {
    const loads = this.rootSpace.loads;
    const screens = loads.filter(load => load.screen);
    if (screens.length < 2) {
      return false;
    }
    for (const load of loads.slice(loads.indexOf(screens.at(-1)!)).reverse()) {
      load.unload();
    }
    return true;
  }

  /** The screens on the stack, the Main Screen first. */
  screens(): readonly SceneLoad[] {
    return this.rootSpace.loads.filter(load => load.screen);
  }

  /**
   * The actor the Main Screen placed under `id`, as a list of it or of none:
   * `the ⟨placement⟩` in the game's code, which runs outside the Main
   * Screen's script and so has no `placed` of its own. None before the Main
   * Screen is loaded, which is where the editor's pictures are made.
   */
  mainScreenPlacement(id: string): Actor[] {
    const found = this.screens()[0]?.actors.find(actor => actor.id === id);
    return found ? [found] : [];
  }

  /** How big the screen is, in tiles: its own bounds, beside `setViewSize`. */
  setScreenSize(columns: number, rows: number): void {
    this.onScreen(() => this.setSceneSize(columns, rows));
  }

  /** The color behind the screen, which the Main Screen's data says. */
  setScreenColor(color: ColorValue): this {
    return this.onScreen(() => this.setBackgroundColor(color));
  }

  /** The screen's background, which the Main Screen's data says. */
  setScreenBackground(sprite: string | undefined): this {
    return this.onScreen(() => this.setBackground(sprite));
  }

  /** …and whether it tiles. */
  setScreenBackgroundRepeat(repeat: boolean): this {
    return this.onScreen(() => this.setBackgroundRepeat(repeat));
  }

  /** …and where it sits. */
  setScreenBackgroundOffset(offset: Vector): this {
    return this.onScreen(() => this.setBackgroundOffset(offset));
  }

  /** The space a Viewport owns, or nothing for an actor that is not one. */
  viewportSpaceOf(actor: Actor): Space | undefined {
    return this.viewportSpaces.find(space => space.owner === actor);
  }

  /** Every space a Viewport owns, in the order the Viewports were placed. */
  get spaces(): readonly Space[] {
    return this.viewportSpaces;
  }

  /**
   * Take `subject` in hand for the length of `fn` — see the field. Nested,
   * so a loop inside a handler is at its own actor and the handler is back
   * at its subject after.
   */
  withActor<T>(subject: Actor | Camera, fn: () => T): T {
    this.inHand.push(subject);
    try {
      return fn();
    } finally {
      this.inHand.pop();
    }
  }

  /** Hold `space` for the length of `fn`, with no actor in hand — see the field. */
  private withSpace<T>(space: Space, fn: () => T): T {
    this.inHand.push(space);
    try {
      return fn();
    } finally {
      this.inHand.pop();
    }
  }

  /** The two halves of `withActor`, for a generated loop's body. */
  enter(subject: Actor | Camera): void {
    this.inHand.push(subject);
  }

  leave(): void {
    this.inHand.pop();
  }

  /** The actor in hand, if any — for what asks after it by name. */
  actorInHand(): Actor | Camera | undefined {
    const subject = this.inHand.at(-1);
    return subject instanceof Space ? undefined : subject;
  }

  /**
   * Register a scene under the id the project names it by, with what it is
   * called, so it can be loaded by a reference held in a property — a
   * Viewport's `scene` — or by name. The world module registers every scene and
   * screen the project holds (specs/VIEWPORT_PLAN.md, specs/KIND_IDS_PLAN.md).
   */
  defineScene(
    key: string,
    scene: WorldScene,
    name?: string,
    ofTheWorld = false,
  ): void {
    this.scenes.set(key, scene);
    if (name !== undefined) {
      this.sceneNames.set(key, name);
    }
    if (ofTheWorld && !this.worldScenes.includes(key)) {
      this.worldScenes.push(key);
    }
  }

  /**
   * Make the scene after the World's the World — `start the next scene`. The
   * order is the one the scenes were registered in. After the last there is
   * none, and nothing is loaded; the answer says whether one was.
   */
  startNextScene(): boolean {
    const at = this.worldScenes.indexOf(this.worldSpace.shown ?? '');
    const next = at < 0 ? undefined : this.worldScenes[at + 1];
    if (next === undefined) {
      return false;
    }
    this.startScene(next);
    return true;
  }

  /** Whether the World's scene is the one `named` names — `the current scene is`. */
  worldSceneIs(named: string): boolean {
    return this.worldSpace.shown === this.sceneKeyFor(named);
  }

  /** What the World's scene is called, or empty for one given by value. */
  worldSceneName(): string {
    const key = this.worldSpace.shown;
    return key ? (this.sceneNames.get(key) ?? key.split('/').pop() ?? key) : '';
  }

  /** Whether no scene comes after the World's — `this is the last scene?`. */
  onLastWorldScene(): boolean {
    const at = this.worldScenes.indexOf(this.worldSpace.shown ?? '');
    return at >= 0 && at === this.worldScenes.length - 1;
  }

  /**
   * Load the World's scene again, as it was placed — `restart the current scene`.
   * A World given its scene by value, not by id, has none to load again.
   */
  restartScene(): boolean {
    const shown = this.worldSpace.shown;
    if (shown === undefined) {
      return false;
    }
    this.startScene(shown);
    return true;
  }

  /** A registered scene, by the key it was registered under. */
  sceneNamed(key: string): WorldScene | undefined {
    return this.scenes.get(key);
  }

  /**
   * The key of the scene `named` names: the key itself, or what the scene is
   * called, or the last part of its key, ignoring case and spaces, so
   * "Level Two" finds the scene called Level Two. A name no scene has is an
   * error, naming the scenes there are.
   */
  sceneKeyFor(named: string): string {
    if (this.scenes.has(named)) {
      return named;
    }
    const fold = (text: string) => text.replace(/\s+/g, '').toLowerCase();
    const wanted = fold(String(named));
    const keys = [...this.scenes.keys()];
    const called = (key: string) =>
      this.sceneNames.get(key) ?? key.split('/').pop() ?? key;
    const found =
      keys.find(key => fold(called(key)) === wanted) ??
      keys.find(
        key =>
          fold(key) === wanted || fold(key.split('/').pop() ?? '') === wanted,
      );
    if (found === undefined) {
      throw new Error(
        `There is no scene called “${named}”. The scenes are ` +
          `${keys.map(key => `“${called(key)}”`).join(', ') || 'none'}.`,
      );
    }
    return found;
  }

  /**
   * Replace what the World holds with `scene` — by value, or by an id or name
   * (`sceneKeyFor`) — and say so to every Viewport onto it. What it held is
   * unloaded first, so the World holds one scene at a time; its bounds start
   * over at the scene's size, and each Viewport's camera at the middle of its
   * window.
   */
  startScene(scene: WorldScene | string, layer?: string): Actor[] {
    const path =
      typeof scene === 'string' ? this.sceneKeyFor(scene) : undefined;
    const world = this.worldSpace;
    // Starting the same scene again is a restart, and a restart takes
    // everything back to how the scene placed it.
    const carried =
      path !== undefined && path === world.shown ? [] : this.carriedFrom(world);
    for (const actor of carried) {
      this.loadOf.get(actor)?.release(actor);
    }
    this.unloadSpace(world);
    // What followed a one-shot belonged to the scene that is going, unless
    // it was on something that goes along.
    this.oneShots = this.oneShots.filter(
      one => !one.actor || carried.includes(one.actor),
    );
    this.carrying = carried;
    const held =
      path !== undefined ? this.scenes.get(path) : (scene as WorldScene);
    world.shown = path;
    // The World's layers, with the scene's backgrounds and none of the last
    // scene's effects, made before anything is placed.
    world.layers = this.worldLayersFor(held);
    world.bounds = this.worldFloor();
    for (const space of this.viewportSpaces) {
      space.bounds = world.bounds;
      if (space.camera && space.owner) {
        const view = this.viewSizeOf(space.owner);
        space.camera.position = new Vector(view.x / 2, view.y / 2);
      }
    }
    // The sky is the scene's, set before its script runs so the script may
    // change it.
    world.clearColor =
      held?.backgroundColor !== undefined
        ? rgba(held.backgroundColor)
        : held
          ? rgba(DEFAULT_SCENE_COLOR)
          : undefined;
    if (!held) {
      return [];
    }
    let added: Actor[];
    try {
      added = this.loadInto(world, held, layer);
    } finally {
      this.carrying = [];
    }
    if (path !== undefined) {
      this.emitToWorld(SceneStartsEvent, path);
    }
    // A scene that says no size leaves the World one window big rather than
    // nowhere.
    if (world.bounds.x === 0 && world.bounds.y === 0) {
      world.bounds = this.worldWindow();
    }
    for (const space of this.viewportSpaces) {
      space.bounds = world.bounds;
      // …and each Viewport hears that the scene has landed, with the path as
      // the value when there is one. AFTER the load and queued, so a handler
      // that aims the Viewport's camera finds the scene's actors already there
      // — which an `on create` handler does not (`ViewportShowsSceneEvent`).
      if (space.owner?.has(ViewportTrait)) {
        this.emit(ViewportShowsSceneEvent, space.owner, world.shown ?? '');
      }
    }
    return added;
  }

  /**
   * How big the World is before a scene says: the first Viewport's window, or
   * nothing for a World no Viewport shows yet, which a scene then sizes.
   */
  private worldFloor(): Vector {
    const first = this.firstWindow();
    return first ? this.viewSizeOf(first) : new Vector(0, 0);
  }

  /** The window the World is seen through: the first Viewport's, or the screen's. */
  private worldWindow(): Vector {
    const first = this.firstWindow();
    const view = first ? this.viewSizeOf(first) : this.view;
    return new Vector(view.x, view.y);
  }

  /**
   * The first Viewport onto the World from outside it. One placed IN the
   * World is a picture in the picture, not the window the World is sized by.
   */
  private firstWindow(): Actor | undefined {
    return this.viewportSpaces.find(
      space => space.owner && space.owner.space !== this.worldSpace,
    )?.owner;
  }

  /**
   * The actors in `space` that go to the next scene, without a parent: a
   * child goes or stays with what holds it.
   */
  private carriedFrom(space: Space): Actor[] {
    return this.actorList.filter(
      actor =>
        actor.space === space &&
        actor.has(GoesToTheNextSceneTrait) &&
        !actor.parent(),
    );
  }

  /**
   * Put a carried actor where `entry` would have stood: its position only, so
   * what it carries — health, a bag — is its own and not the scene's.
   */
  private standAt(actor: Actor, entry: WorldScene['actors'][number]): void {
    const position = this.positionalProperty(SPATIAL.position);
    if (!position) {
      return;
    }
    const at = entry.properties?.[position.ownerId]?.[position.id];
    if (at !== undefined) {
      actor.set(position, at as never);
    }
  }

  /** What the scene being started may place instead of making anew. */
  private carrying: Actor[] = [];

  private unloadSpace(space: Space): void {
    for (const load of space.loads.splice(0)) {
      load.unload();
    }
  }

  /**
   * Keep each Viewport's bounds the World's, which a scene loaded into it may
   * have grown since (`growSpaceToFit`). Where its camera looks is the
   * camera rules' (specs/SPACE_CAMERAS_PLAN.md). Run at the end of every tick.
   */
  private settleSpaces(): void {
    for (const space of this.viewportSpaces) {
      space.bounds = this.worldSpace.bounds;
    }
  }

  /**
   * Measure what each Scroll View holds and keep its scroll inside it
   * (`rules/scrolling`). At the end of the tick, after whatever handler set
   * the scroll, so what is drawn and what a project reads next are where it
   * actually stopped.
   *
   * THE CONTENT IS MEASURED FROM THE WINDOW'S TOP LEFT, in the parent's
   * frame and before the scroll: each child's stored position plus half its
   * drawn size, and never less than the window.
   */
  private settleScrolling(): void {
    const size = this.intrinsicSizeProperty();
    const position = this.positionalProperty(SPATIAL.position);
    const scale = this.scaleProperty();
    if (!size || !position || !scale) {
      return;
    }
    for (const actor of this.actorList) {
      if (!actor.has(ScrollsTrait)) {
        continue;
      }
      const window = actor.get(size);
      let right = window.x;
      let bottom = window.y;
      for (const child of this.childrenOf(actor)) {
        const at = child.local(position);
        const drawn = child.get(size);
        const scaled = child.local(scale);
        right = Math.max(
          right,
          at.x + window.x / 2 + (drawn.x * Math.abs(scaled.x)) / 2,
        );
        bottom = Math.max(
          bottom,
          at.y + window.y / 2 + (drawn.y * Math.abs(scaled.y)) / 2,
        );
      }
      const content = new Vector(right, bottom);
      const known = actor.get(ContentProperty) as VectorLike;
      if (known.x !== content.x || known.y !== content.y) {
        actor.set(ContentProperty, content);
      }
      const asked = actor.get(ScrollProperty) as VectorLike;
      const settled = new Vector(
        Math.min(Math.max(asked.x, 0), content.x - window.x),
        Math.min(Math.max(asked.y, 0), content.y - window.y),
      );
      if (asked.x !== settled.x || asked.y !== settled.y) {
        actor.set(ScrollProperty, settled);
      }
    }
  }

  /**
   * The World's space and every Viewport's, for the driver: whose each is,
   * where its camera looks, how much of it is shown, and how big it is.
   *
   * THE WORLD FIRST, with no owner: the driver holds its actors and layers
   * and draws them only through the Viewports onto it, each of which says
   * `mirrors` with the World's id. Its camera and view are the first
   * Viewport's, which is what its layers' depth is drawn against.
   */
  spaceSnapshot(): ReadonlyArray<{
    id: string;
    owner: string;
    mirrors: string | undefined;
    camera: {x: number; y: number; zoom: number; rotation: number};
    view: {x: number; y: number};
    bounds: {x: number; y: number};
    /** The color behind the World, or none for a see-through box. */
    clearColor: Rgba | undefined;
    /** The World's layers, back to front, as `layerSnapshot` gives the root's. */
    layers: ReadonlyArray<{
      id: string;
      depth: number;
      background: BackdropState;
      /** On the layer's container: its actors and background together. */
      effects: readonly AppliedEffectSpec[];
    }>;
  }> {
    const world = this.worldSpace;
    const sky = world.clearColor ? ([...world.clearColor] as Rgba) : undefined;
    // …and the Viewports on one, which leaves the World undrawn when no
    // Viewport onto it is.
    const covered = this.coveredLoads();
    const windows = this.viewportSpaces.flatMap(space => {
      if (
        !space.owner ||
        !space.camera ||
        this.isCovered(space.owner, covered)
      ) {
        return [];
      }
      const view = this.viewSizeOf(space.owner);
      return [
        {
          id: space.id,
          owner: space.owner.id,
          mirrors: world.id,
          camera: {
            x: space.camera.position.x,
            y: space.camera.position.y,
            zoom: space.camera.zoom,
            rotation: space.camera.rotation,
          },
          view: {x: view.x, y: view.y},
          bounds: {x: space.bounds.x, y: space.bounds.y},
          clearColor: sky,
          layers: [],
        },
      ];
    });
    const first = windows[0];
    const view = this.worldWindow();
    return [
      {
        id: world.id,
        owner: '',
        mirrors: undefined,
        camera: first?.camera ?? {
          x: view.x / 2,
          y: view.y / 2,
          zoom: 1,
          rotation: 0,
        },
        view: first?.view ?? {x: view.x, y: view.y},
        bounds: {x: world.bounds.x, y: world.bounds.y},
        clearColor: sky,
        layers: world.layers.map(layer => ({
          id: layer.id,
          depth: layer.depth,
          background: layer.background,
          effects: layer.effects,
        })),
      },
      ...windows,
    ];
  }

  /** Whether the game has run a frame, after which its size is fixed. */
  private ticked = false;

  /**
   * Say how much of the world is on screen at once, in TILES.
   *
   * The view was a constant — ten tiles square, the size the first levels were
   * built at — and the constant is still the default, so a world that says
   * nothing looks exactly as it did. What it could not say was the other kind
   * of level: a room 26 by 16 that is meant to be taken in at a glance, where
   * a camera panning over it would be hiding the puzzle rather than following
   * the action.
   *
   * TILES, for the reason `setSceneSize` gives: a level is authored in tiles and
   * read in pixels, so each end uses its own unit and the conversion happens
   * here.
   *
   * IT IS THE NATIVE RESOLUTION, not a zoom. The driver sizes its canvas to
   * this and the pane scales that up, so a bigger view is more of the world at
   * the same tile size rather than the same world drawn smaller.
   */
  setViewSize(columns: number, rows: number): void {
    // The Main Screen's size, said once by its module before the game runs
    // (`BlocklyGenerator.screenSize`). A game's screen does not change size
    // under it: every screen, anchor and layout is arranged against this.
    if (this.ticked) {
      throw new Error(
        'The screen is the Main Screen’s size, set before the game starts.',
      );
    }
    const was = this.view;
    this.view = new Vector(
      Math.max(0, Math.round(columns)) * TILE_SIZE || VIEWPORT_WIDTH,
      Math.max(0, Math.round(rows)) * TILE_SIZE || VIEWPORT_HEIGHT,
    );
    // A camera resting in the middle of the OLD view would be looking a
    // quarter of a level away from where it was, so the ones that are still
    // where they were declared follow the view they rest in. One that has been
    // moved — by a block, or by Camera Follow — is left where it was put.
    const middle = new Vector(this.view.x / 2, this.view.y / 2);
    for (const camera of this.cameraList) {
      if (camera.position.x === was.x / 2 && camera.position.y === was.y / 2) {
        camera.position = middle;
      }
    }
    this.reanchor();
    this.relayout();
  }

  /**
   * Place every anchored placement again, against the window as it is now.
   *
   * ANCHORS ARE MEASURED AT LOAD, so a size said after a load would leave
   * them fitted to the old one. The Main Screen's module says its size first,
   * and nothing may say it once the game runs (`setViewSize`); this is for a
   * world described in another order before its first frame.
   *
   * ONE THAT HAS BEEN MOVED IS LEFT WHERE IT WAS PUT, which is the rule the
   * cameras above already follow through a resize. A placement a program has
   * dragged somewhere is somewhere for a reason, and shifting it back would
   * undo the program.
   *
   * Only the screen's placements are anchored (`applyAnchors`), and they
   * are measured against the SCREEN, not `viewSize()`, which with a docked
   * Viewport is that Viewport's window.
   */
  private reanchor(): void {
    const property = this.positionalProperty(SPATIAL.position);
    if (!property) {
      return;
    }
    const view = this.screenSize();
    for (const actor of this.actorList) {
      const hold = this.anchorHolds.get(actor);
      if (!hold || actor.parent()) {
        continue;
      }
      const at = actor.get(property) as Vector;
      if (at.x !== hold.put.x || at.y !== hold.put.y) {
        continue; // moved since; it is where it was put on purpose
      }
      const put = anchoredIn(
        hold.at,
        hold.anchor,
        hold.drawn,
        view,
        hold.layout,
        hold.present,
      );
      actor.set(property, put);
      hold.put = put;
    }
  }

  /**
   * What it would take to place an anchored placement again.
   *
   * A WeakMap rather than a list to prune: a dialog loads and unloads over and
   * over, and a strong reference to every placement one ever made would be a
   * leak that grew with the session. What is iterated is the world's own actor
   * list, which is already the set of actors that exist.
   */
  private readonly anchorHolds = new WeakMap<
    Actor,
    {
      readonly anchor: Anchor;
      /** Where the SCENE put it — what the offset is measured from. */
      readonly at: Vector;
      /** The scene's drawn size, which the offset is measured against. */
      readonly drawn: Vector;
      /** Where this last put it; a position that differs was set elsewhere. */
      put: Vector;
      /** The screen's docking, whose regions the offset is measured in. */
      readonly layout?: LayoutNode;
      readonly present: (id: string) => boolean;
    }
  >();

  /**
   * Say how big the world is, in TILES.
   *
   * The other way bounds are decided, and the only one a world without a
   * `.scene` file has: `growToFit` learns the size from a document, and this is
   * a world stating it. A world that places its actors with `create in scene`
   * arranges them in the block rather than in a document, so nothing would
   * otherwise ever tell it that the level is four screens wide — and every
   * rule that asks (`Camera Confined`, "Stays in the Scene", `random place`)
   * would go on answering "one screen" without complaining.
   *
   * TILES, although `sceneBounds` answers in pixels, and the asymmetry is the
   * right way round. A scene is AUTHORED in tiles — it is what the scene editor's
   * Width and Height are, and what a `.scene` file's `size` holds — while
   * everything that reads a size is doing arithmetic against positions, which
   * are pixels. So the unit each end uses is the unit its own side works in,
   * and the conversion happens once, here.
   *
   * Against the engine's `TILE_SIZE`, since a world stating its own size has
   * no document to carry a tile size of its own.
   *
   * SET rather than grow, unlike `growToFit`. This is a world saying what it
   * is, so it wins over the default; a scene loaded afterwards may still grow it
   * past this, which keeps "as big as the biggest thing in it" true.
   */
  setSceneSize(columns: number, rows: number): void {
    // The World's, or the screen's from the screen's own module (`here`).
    const {space} = this.here();
    if (space === this.worldSpace) {
      this.worldSized = true;
    }
    space.bounds = new Vector(
      Math.max(0, Math.round(columns)) * TILE_SIZE || VIEWPORT_WIDTH,
      Math.max(0, Math.round(rows)) * TILE_SIZE || VIEWPORT_HEIGHT,
    );
  }

  /**
   * Take a scene's size into account. Called by `loadScene`, which is the only
   * thing that knows a scene was loaded.
   */
  growToFit(scene: {
    size?: {width: number; height: number};
    tile?: {width: number; height: number};
  }): void {
    if (scene.tile) {
      this.sceneTile = {...scene.tile};
    }
    this.growSpaceToFit(this.rootSpace, scene);
  }

  /** The loaded scene's square, which `tiles` in a place block counts in. */
  sceneTile: {width: number; height: number} = {width: 32, height: 32};

  /** `⟨1⟩ ⟨tiles⟩ ⟨right⟩ from ⟨place⟩`. */
  placeFrom(at: VectorLike, way: string, amount: number, unit: string): Vector {
    return placeFrom(at, way, amount, unit, this.sceneTile);
  }

  /**
   * `first ⟨actor⟩ at ⟨place⟩`: the actors whose middle is on the square around
   * it, nearest first, of one kind or of any.
   */
  actorsAt(at: VectorLike, type?: string): Actor[] {
    const tile = this.sceneTile;
    const found = this.positional();
    if (!found || !at) {
      return [];
    }
    const distance = (actor: Actor) => {
      const middle = actor.get(found.position) as VectorLike;
      return Math.hypot(middle.x - at.x, middle.y - at.y);
    };
    return this.actorsNear(
      at,
      Math.hypot(tile.width, tile.height),
      type ? {type} : undefined,
    )
      .filter(actor =>
        onSquare(actor.get(found.position) as VectorLike, at, tile),
      )
      .sort((a, b) => distance(a) - distance(b));
  }

  /**
   * Move each anchored placement to where it belongs in this window.
   *
   * WHAT IS MEASURED is how far the placement sits from its anchor's point in
   * the SCENE; what is applied is that same distance from the anchor's point in
   * the VIEW. A learner drags a thing into the corner and says which corner;
   * nobody types an offset (specs/ANCHORS_PLAN.md).
   *
   * A scene with no size anchors nothing: there is nothing to measure against,
   * and a synthesised scene — one a `scene` block builds out of blocks — has
   * none.
   *
   * ONLY ON THE SCREEN. A level's placements live in the World and its camera
   * scrolls, so a corner of the window is no place in it. A docked placement
   * is the layout's to place, and the distance is measured within the docked
   * region the placement sits over (`anchoredIn`).
   *
   * A CHILD IS LEFT ALONE. A parented placement's position is its local one,
   * measured from its parent rather than from the scene, so an anchor on one
   * would move it by the distance between two things it is not between. The
   * parent's anchor carries the child, which is what parenting is for.
   */
  private applyAnchors(
    space: Space,
    scene: WorldScene,
    anchoring: ReadonlyArray<[Actor, Anchor]>,
    placed: ReadonlyMap<string, Actor>,
  ): void {
    if (
      anchoring.length === 0 ||
      space !== this.rootSpace ||
      !scene.size ||
      !scene.tile
    ) {
      return;
    }
    const layout = isLayout(scene.layout) ? scene.layout : undefined;
    const docked = new Set(
      dockedIds(layout)
        .map(id => placed.get(id))
        .filter(Boolean),
    );
    const present = (id: string) => placed.get(id)?.world === this;
    const property = this.positionalProperty(SPATIAL.position);
    if (!property) {
      return;
    }
    const drawn = new Vector(
      scene.size.width * scene.tile.width,
      scene.size.height * scene.tile.height,
    );
    const view = this.windowOf(space);
    for (const [actor, anchor] of anchoring) {
      if (actor.parent() || docked.has(actor)) {
        continue;
      }
      const at = actor.get(property) as Vector;
      const put = anchoredIn(at, anchor, drawn, view, layout, present);
      actor.set(property, put);
      // Kept, so that a window resized afterwards can measure again from the
      // SCENE's position rather than from this one (`reanchor`).
      this.anchorHolds.set(actor, {anchor, at, drawn, put, layout, present});
    }
  }

  /**
   * The layouts loaded so far, each with the placements its leaves name.
   * Fitted again whenever the window changes size; one whose placements have
   * all gone is dropped then.
   */
  private layouts: Array<{
    readonly space: Space;
    readonly layout: LayoutNode;
    readonly placed: ReadonlyMap<string, Actor>;
  }> = [];

  /** Dock a scene's placements into its layout, if it has one. */
  private applyLayout(
    space: Space,
    scene: WorldScene,
    placed: ReadonlyMap<string, Actor>,
  ): void {
    if (!isLayout(scene.layout)) {
      return;
    }
    const held = {space, layout: scene.layout, placed};
    this.layouts.push(held);
    this.layOut(held);
  }

  /** Every layout fitted again, to the window as it is now. */
  private relayout(): void {
    this.layouts = this.layouts.filter(held =>
      [...held.placed.values()].some(actor => actor.world === this),
    );
    for (const held of this.layouts) {
      this.layOut(held);
    }
  }

  /**
   * Fit one layout's docked placements to their regions.
   *
   * A docked placement's MIDDLE is its region's, which is where an actor's
   * position is; its box, if it has one (the Boxed rule), is its region's
   * size. A placement that has left the world, or is the child of another,
   * is a hole the layout closes over (`layoutBoxes`).
   *
   * A Viewport docked here is a window that has changed size, so its space
   * is fitted to it as a load would fit it: at least as big as the window,
   * a camera at rest in the old window's middle moved to the new one's, and
   * then settled (`settleSpace`).
   */
  private layOut(held: {
    space: Space;
    layout: LayoutNode;
    placed: ReadonlyMap<string, Actor>;
  }): void {
    const position = this.positionalProperty(SPATIAL.position);
    if (!position) {
      return;
    }
    const view = this.windowOf(held.space);
    const present = (id: string) => {
      const actor = held.placed.get(id);
      return Boolean(actor && actor.world === this && !actor.parent());
    };
    const width = this.boxProperty(BOXED.width);
    const height = this.boxProperty(BOXED.height);
    for (const [id, box] of layoutBoxes(held.layout, view.x, view.y, present)) {
      const actor = held.placed.get(id)!;
      const before = actor.has(ViewportTrait)
        ? this.viewSizeOf(actor)
        : undefined;
      actor.set(
        position,
        new Vector(box.x + box.width / 2, box.y + box.height / 2),
      );
      if (width && height && actor.hasProperty(width)) {
        actor.set(width, box.width);
        actor.set(height, box.height);
        this.resizeDrawn(actor);
      }
      const space = before && this.viewportSpaceOf(actor);
      if (before && space) {
        const after = this.viewSizeOf(actor);
        space.bounds = new Vector(
          Math.max(space.bounds.x, after.x),
          Math.max(space.bounds.y, after.y),
        );
        const camera = space.camera;
        if (
          camera &&
          camera.position.x === before.x / 2 &&
          camera.position.y === before.y / 2
        ) {
          camera.position = new Vector(after.x / 2, after.y / 2);
        }
      }
    }
  }

  /** One of the Boxed rule's two properties, if this world's rules have it. */
  private boxProperty(id: string): Property<number> | undefined {
    const boxed = this.membership.items().find(r => r.id === BOXED.rule);
    const trait: Trait | undefined = boxed?.traits[BOXED.trait];
    return trait?.properties[id] as Property<number> | undefined;
  }

  /**
   * A drawn actor's declared size, asked again: its drawing is sized from
   * its box, and everything that asks how big it is reads the declared size
   * (`place`), which would otherwise wait for the next frame drawn.
   */
  private resizeDrawn(actor: Actor): void {
    const drawing = this.kindDrawings.get(actor.type);
    const property = this.intrinsicSizeProperty();
    if (drawing && property) {
      const {width, height} = drawing.size(actor, this);
      actor.set(property, new Vector(width, height));
    }
  }

  private growSpaceToFit(
    space: Space,
    scene: {
      size?: {width: number; height: number};
      tile?: {width: number; height: number};
    },
  ): void {
    if (!scene.size || !scene.tile) {
      return; // a synthesised scene has no size; the space keeps the one it had
    }
    space.bounds = new Vector(
      Math.max(space.bounds.x, scene.size.width * scene.tile.width),
      Math.max(space.bounds.y, scene.size.height * scene.tile.height),
    );
  }

  /**
   * Place the actors a Scene describes.
   *
   * A world may load several — a HUD, a menu over a game. Loading is additive,
   * so they stack in call order, and each load can be taken back by the
   * handle its script is given (`SceneLoad.unload`). REPLACING a level is not
   * this: a level is what a Viewport holds, and `loadSceneInto` replaces it.
   *
   * IT WORKS WHILE THE GAME RUNS, which is what lets a menu come up in a
   * handler. It lived on `WorldBuilder` alone until that was wanted.
   *
   * `layer` puts every actor the scene describes into one layer, which is what
   * makes a HUD a HUD: the scene is an ordinary scene, and the layer it is loaded
   * into is the whole of what makes it an interface (specs/VIEWPORT.md).
   *
   * INTO THE SPACE THE CODE IS IN: the root from the Screen's code or a world
   * event, and the Viewport's space from a level's own code or an actor in it
   * (specs/SIMPLE_INTERFACE.md, "World blocks act where they run").
   */
  loadScene(scene: WorldScene, layer?: string): Actor[] {
    // From code in the World, the World's scene is replaced: a level change,
    // a restart and the overworld are all this (specs/ONE_WORLD_PLAN.md).
    if (this.here().space === this.worldSpace) {
      return this.startScene(scene, layer);
    }
    return this.placeOnScreen(scene, layer, false);
  }

  /**
   * Place a scene over what the screen holds: a screen on the stack, or a scene
   * put up over one until screens replace those (specs/SCREEN_STACK_PLAN.md).
   */
  private placeOnScreen(
    scene: WorldScene,
    layer: string | undefined,
    screen: boolean,
  ): Actor[] {
    // Over what the screen holds. A Viewport this scene placed looks at the
    // World, which the screen's module loads first, so its cameras can be
    // aimed BEFORE THIS SCENE'S SCRIPT, which is where they are declared and
    // told what to follow (`placementCameras`).
    const held: Space[] = [];
    const added = this.loadInto(
      this.rootSpace,
      scene,
      layer,
      placed => {
        for (const actor of placed) {
          const space = actor.has(ViewportTrait)
            ? this.viewportSpaceOf(actor)
            : undefined;
          if (space) {
            held.push(space);
          }
        }
      },
      screen,
    );
    // The World is at least as big as the first window onto it, measured
    // now that the screen's layout has sized it, as a scene loaded after the
    // Viewport would be (`startScene`).
    if (held.length) {
      const floor = this.worldFloor();
      this.worldSpace.bounds = this.worldSpace.loads.length
        ? new Vector(
            Math.max(this.worldSpace.bounds.x, floor.x),
            Math.max(this.worldSpace.bounds.y, floor.y),
          )
        : floor;
    }
    // …and each looks through the camera it names from the first frame,
    // which the script has now declared, rather than from the end of the
    // first tick.
    for (const space of held) {
      space.bounds = this.worldSpace.bounds;
    }
    return added;
  }

  /**
   * Place a scene's actors into `space` — `loadScene`'s body, for any space.
   *
   * `beforeScript` is told what was placed once every reference is followed
   * and before the scene's script runs.
   */
  private loadInto(
    space: Space,
    scene: WorldScene,
    layer?: string,
    beforeScript?: (placed: readonly Actor[]) => void,
    screen = false,
  ): Actor[] {
    this.growSpaceToFit(space, scene);
    const lookup = this.propertyLookup();
    const added: Actor[] = [];
    /** The placements that hold on to an edge, and which edge. */
    const anchoring: Array<[Actor, Anchor]> = [];
    /**
     * Placements by the id the SCENE gave them, and the actor-typed values
     * waiting on one.
     *
     * A scene is JSON and JSON holds no actors, so a placement names another by
     * its entry id and this resolves it — in a SECOND PASS, once every entry
     * exists, which is what lets a reference point forwards or in a circle.
     *
     * Ordering the entries so references came first would have done for the
     * forward case and cost two things it should not: placement order is DRAW
     * order within a layer (`renderSnapshot` walks `actorList` as it was
     * filled), and a cycle has no order at all.
     *
     * By ENTRY id, not by the actor's. `resolveInstanceId` disambiguates a
     * taken id to `base#2`, and scenes stack — a level and a HUD — so looking a
     * name up in the world could find an actor from another scene or the wrong
     * one of two. What a placement means by "Player" is the Player in THIS
     * scene.
     */
    const placed = new Map<string, Actor>();
    const deferred: Array<[Actor, Property, string | string[]]> = [];
    for (const entry of scene.actors) {
      const kept = this.carrying.findIndex(one => one.type === entry.type);
      if (kept >= 0) {
        const [actor] = this.carrying.splice(kept, 1);
        this.standAt(actor, entry);
        if (entry.id) {
          placed.set(entry.id, actor);
        }
        added.push(actor);
        continue;
      }
      const builder = this.types.get(entry.type);
      if (!builder) {
        throw new Error(
          `World '${this.id}': scene references unregistered actor type ` +
            `'${entry.type}' (register it with define())`,
        );
      }
      // Stamp the actor's kind with the scene's registered type (the module), so
      // "actors of a type" lookups match it regardless of the template's id/name.
      const actor = builder.instantiate(
        this.resolveInstanceId(builder, entry.id),
        entry.type,
      );
      // The world's rules and traits, plus THIS actor's own — which belong to
      // no rule and so are in no world-wide lookup. A placement carrying one
      // used to be dropped here in silence: the inspector could not offer it
      // either, so nothing ever wrote one and nothing noticed.
      const own = new Map<string, Property>(
        actor
          .ownProperties()
          .map(property => [`${property.ownerId}.${property.id}`, property]),
      );
      if (entry.id) {
        placed.set(entry.id, actor);
      }
      for (const [ownerId, props] of Object.entries(entry.properties ?? {})) {
        for (const [propId, value] of Object.entries(props)) {
          const key = `${ownerId}.${propId}`;
          const property = own.get(key) ?? lookup.get(key);
          if (!property || !actor.hasProperty(property)) {
            continue;
          }
          // An actor-typed value is the id of another entry, and the actor it
          // names may not exist yet. Held over rather than resolved here.
          //
          // A SET of them is the same thing several times over — a list of
          // entry ids — and is held over for the same reason: any one of them
          // may be an entry this loop has not reached.
          if (property.type === 'actor' && typeof value === 'string') {
            deferred.push([actor, property, value]);
            continue;
          }
          if (property.type === 'actors' && Array.isArray(value)) {
            deferred.push([actor, property, value as string[]]);
            continue;
          }
          actor.set(property, value);
        }
      }
      // What the kind declares for all of its actors (`useActorKind`). Here
      // rather than inside `addActor` because this path builds the actor
      // itself, so the World never sees the template it came from.
      this.useActorKind(entry.type, builder);
      this.place(actor, entry.layer ?? layer, space);
      if (isAnchor(entry.anchor)) {
        anchoring.push([actor, entry.anchor]);
      }
      added.push(actor);
    }
    // What came from the last scene and found no place here stays where it
    // stood, and is this scene's now.
    added.push(...this.carrying.splice(0));
    // Every entry exists now, so the references can be followed.
    //
    // One that names nothing is LEFT UNSET, which is what a scene already does
    // with a property it cannot resolve. A placement may point at one that has
    // since been deleted, and refusing to load the scene over it would take a
    // whole level away for a bar pointed at a missing enemy.
    for (const [actor, property, id] of deferred) {
      if (Array.isArray(id)) {
        // The ones that still exist, in the order the scene listed them. Names
        // that resolve to nothing are dropped rather than kept as holes: a
        // list with a gap in it is a list every reader has to check.
        const targets = id
          .map(one => placed.get(one))
          .filter((one): one is Actor => one !== undefined);
        actor.set(property, targets as never);
        continue;
      }
      const target = placed.get(id);
      if (!target) {
        // A KIND, where a scene names no placement of that id: the first
        // actor of the kind, wherever it is — which is how a HUD on a Screen
        // points at the Player in the level its Viewport shows, a scene it
        // cannot name a placement in (specs/DOCKING_PLAN.md). Looked for once
        // the world is loaded, since that level may not be yet.
        if (id.includes('/') && parentingKeys()?.parent !== property) {
          this.kindRefs.push([actor, property, id]);
        }
        continue;
      }
      // A placement's stored position is its LOCAL one when it has a parent
      // (specs/PARENTING.md, "The scene"), and it was stored before the parent
      // could be known; so the parent is set WITHOUT converting, and the
      // events a parent raises are raised here, after every entry's
      // `is created`.
      if (parentingKeys()?.parent === property) {
        actor.setParent(target, {keepWorld: false});
        continue;
      }
      actor.set(property, target as never);
    }
    // …and the anchored ones moved to where they belong in THIS window,
    // after the references are followed so a parent is known, and before the
    // script runs so it sees final positions (specs/ANCHORS_PLAN.md).
    this.applyAnchors(space, scene, anchoring, placed);
    // …and the docked ones fitted to their regions, for the same reasons at
    // the same moment (specs/DOCKING_PLAN.md).
    this.applyLayout(space, scene, placed);
    // What the scene DOES, once everything it placed exists and every reference
    // is followed, so a hat about the Resume button registers on the button
    // and `the ⟨Door⟩` finds the door.
    const load = new SceneLoad(
      this,
      added,
      space,
      typeof scene.theme === 'string' ? scene.theme : '',
      screen,
      screen && scene.backgroundColor !== undefined
        ? rgba(scene.backgroundColor)
        : undefined,
      screen ? (scene.values ?? []) : [],
    );
    space.loads.push(load);
    for (const actor of added) {
      this.loadOf.set(actor, load);
    }
    beforeScript?.(added);
    this.resolveKindRefs();
    if (typeof scene.script === 'function') {
      // In the space it was loaded into, so what the script does without
      // naming an actor — a background, a spawn, another load — happens
      // there and not in the root (`here`).
      const script = scene.script;
      const outer = this.scriptLoad;
      this.scriptLoad = load;
      try {
        this.withSpace(space, () =>
          script(this, Object.fromEntries(placed), load),
        );
      } finally {
        this.scriptLoad = outer;
      }
    }
    return added;
  }

  /**
   * Placements whose actor-typed value names a kind, not yet given the first
   * actor of it: a scene loaded before the level that holds that kind.
   */
  private kindRefs: Array<[Actor, Property, string]> = [];

  /** Point each waiting placement at the first actor of its kind, if any. */
  private resolveKindRefs(): void {
    if (!this.kindRefs.length) {
      return;
    }
    this.kindRefs = this.kindRefs.filter(([actor, property, kind]) => {
      if (actor.world !== this) {
        return false; // gone before it was pointed at anything
      }
      const [first] = this.actors.ofType(kind);
      if (!first) {
        return true;
      }
      actor.set(property, first as never);
      return false;
    });
  }

  /** `propertyLookup`, kept: the rules in play do not change once it is asked. */
  private keptLookup: Map<string, Property> | undefined;

  /**
   * The property `${ownerId}.${propId}` names on an actor, if it has it: a
   * trait's or a rule's, or the actor's own. What an animation's trait
   * track is resolved by (specs/ANIMATION_EDITOR_PLAN.md, step 3).
   */
  propertyOn(actor: Actor, key: string): Property | undefined {
    this.keptLookup ??= this.propertyLookup();
    const property =
      this.keptLookup.get(key) ??
      actor.ownProperties().find(own => `${own.ownerId}.${own.id}` === key);
    return property && actor.hasProperty(property) ? property : undefined;
  }

  /** Scene `${ownerId}.${propId}` -> Property across the world's rules + traits. */
  private propertyLookup(): Map<string, Property> {
    const lookup = new Map<string, Property>();
    const add = (property: Property) =>
      lookup.set(`${property.ownerId}.${property.id}`, property);
    for (const rule of this.activeRules()) {
      for (const property of Object.values(rule.properties)) {
        add(property);
      }
      for (const trait of Object.values(rule.traits)) {
        for (const property of Object.values(trait.properties)) {
          add(property);
        }
      }
    }
    return lookup;
  }

  /**
   * Register an actor template under the name a Scene refers to it by.
   *
   * A scene is JSON: it names a kind by its module path and nothing more, so
   * something has to hold the templates those names mean. `WorldBuilder.define`
   * is the same call one level up, and hands its own over before it loads.
   */
  define(type: string, template: ActorTemplate): this {
    this.types.set(type, template);
    return this;
  }

  /** Replace the pressed-key set (driver calls this each frame before `tick`). */
  setInput(keys: Iterable<string>): void {
    this.held = new Set(keys);
    // Answered straight away as well as at the top of `tick`, so a caller that
    // sets the keys and asks `isKeyDown` without ticking gets what it said.
    this.keys = this.held;
  }

  /**
   * Add to what was typed this frame — the driver calls this per keystroke.
   *
   * APPENDED rather than replaced, unlike `setInput`: several characters may
   * arrive between two frames, and a call per character is what the DOM hands
   * over.
   */
  addTyped(characters: Iterable<string>): void {
    this.typed.push(...characters);
  }

  /**
   * Type as if the player had — `type ⟨"a"⟩`.
   *
   * READ NEXT FRAME, not this one, and the lag is honest rather than a
   * compromise: this is called from a handler, a handler runs after the step
   * that reads what was typed, and a click IS a frame late. See `pendingTyped`
   * and specs/KEYBOARD_PLAN.md.
   *
   * Nothing hears this as "the world typed" — it arrives exactly where the
   * keyboard's characters arrive, so a Text Input, a Text Area and a project's
   * own `types ⟨character⟩` handler all work with no change at all. That is the
   * whole reason an on-screen keyboard types instead of reaching into a field.
   */
  type(characters: Iterable<string>): void {
    this.pendingTyped.push(...characters);
  }

  /**
   * Press and release a key as if the player had — `press the ⟨backspace⟩ key`.
   *
   * The counterpart to `type` for the keys that make no character: backspace,
   * delete and enter are edits and commands, and a field handles them as
   * `presses ⟨key⟩` (`actors/textInput`). Down for one frame, up the next.
   */
  pressKey(key: string): void {
    this.pendingKeys.add(key);
  }

  /** What was typed since the last tick, in order. */
  typedCharacters(): readonly string[] {
    return this.typed;
  }

  /**
   * Ask the browser to leave `key` to the game — `capture the ⟨tab⟩ key`.
   *
   * Refused for `escape`, which is the way out of the game and is not the
   * game's to take (`core/keys`, RESERVED_KEYS). Refused silently rather than
   * thrown: a rule asking is asking, and a game that stopped dead because it
   * wanted one key too many would be worse than one that simply does not get
   * it.
   */
  captureKey(key: string): void {
    if (!RESERVED_KEYS.has(key)) {
      this.captured.add(key);
    }
  }

  /** Give `key` back to the browser — `release the ⟨tab⟩ key`. */
  releaseKey(key: string): void {
    this.captured.delete(key);
  }

  /** The keys the game has claimed; the driver suppresses their default. */
  capturedKeys(): ReadonlySet<string> {
    return this.captured;
  }

  /**
   * Say whether the game is using the wheel — the same bargain as a key.
   *
   * A CANVAS THAT SWALLOWED EVERY WHEEL would trap the page's own scroll under
   * a game that has nothing to scroll, and one that swallowed none would
   * scroll the page out from under a list somebody is reading. Neither is a
   * constant the driver could know, so the world says: the Mouse rule sets
   * this each frame from whether anything scrollable is under the pointer
   * (`rules/mouse`), and the driver reads it in its listener.
   *
   * A FRAME BEHIND, which is the whole of what it costs. The pointer has to
   * have arrived over the list before the first notch, and it has — moving
   * there is frames of pointer events. A wheel turned in the same instant the
   * pointer lands scrolls the page once.
   */
  useWheel(wanted: boolean): void {
    this.wheelWanted = wanted;
  }

  /** Whether anything under the pointer asked for the wheel. */
  wantsWheel(): boolean {
    return this.wheelWanted;
  }

  private wheelWanted = false;

  /** The game window took the keyboard (the driver calls this on focus). */
  gainedKeyboard(): void {
    this.keyboardArrived = true;
  }

  /** Whether it took the keyboard since the last tick. */
  keyboardJustArrived(): boolean {
    return this.keyboardArrived;
  }

  /**
   * Lend the world a way to measure text (the driver calls this once).
   *
   * Once, at set-up, and not per frame: a measurer is a canvas and a font, and
   * neither changes while a game runs.
   */
  useTextMetrics(measure: TextMeasure): void {
    this.measure = measure;
  }

  /**
   * Say this world is only looked at, never played (the editors' pictures).
   *
   * A drawing may read what a game's first tick sets up: the HUD Bag draws
   * the bag of an actor its `when created` names. Unplayed, that read
   * throws, and one kind's picture must not cost every other kind's.
   */
  beUnplayed(): void {
    this.unplayed = true;
  }

  private unplayed = false;

  /**
   * Lend the world somewhere to remember things — see `save`, `recall` and
   * `forget` below (specs/SAVING_PLAN.md).
   *
   * LENT, NOT REACHED FOR, exactly as the measuring tape above is. The engine
   * knows nothing about browsers; a world with no storage behind it — the
   * headless check runner, every test that does not ask for one — remembers
   * nothing and loses nothing, which is what it should do rather than throw.
   */
  useStorage(storage: WorldStorage): void {
    this.storage = storage;
  }

  private storage: WorldStorage | undefined;

  /**
   * Which PROJECT this is, for filing what it remembers under.
   *
   * LENT, like the storage and the clock, and for the same reason: a project
   * is a thing the lab knows about and this half does not. The driver hands
   * over the channel the project lives at (`/projects/world/<channel>/edit`).
   *
   * A world lent none files under a slot shared with every other project on
   * the browser, which is what the whole lab did before this and is what
   * every headless test still does.
   */
  useChannel(channel: string): void {
    this.channel = channel;
  }

  private channel = '';

  /**
   * Lend the world the theme its interface is painted in.
   *
   * LENT, like the storage, the clock and the channel — and read the same way,
   * by whoever draws. A `.style` file is JSON the bundler loads, so this takes
   * the document and resolves it ONCE: `styleNamed` is then a scene lookup,
   * which matters because a drawing asks for one per shape per actor per
   * frame (specs/STYLES_PLAN.md).
   *
   * A world lent none draws in whatever its routines set for themselves, which
   * is what every world did before this and what every headless test does.
   */
  /**
   * Register a theme by path, before anything names one.
   *
   * WHY THE WORLD IS HANDED THE LOT. Only one of the three ways a theme is
   * chosen is a path an import could follow: the Main Screen's theme.
   * A scene's is a string in its document, a placement's is a string in a
   * property, and a file's `extends` is a fourth — none of which a bundler
   * can see. So the preamble imports every `.style` the project holds and
   * says so here, exactly as it does for actor kinds and scenes
   * (specs/STYLES_PLAN.md).
   */
  defineTheme(path: string, document: unknown): void {
    this.themeDocuments.set(path, document);
    this.themeCache.delete(path);
  }

  private readonly themeDocuments = new Map<string, unknown>();

  /**
   * Name the world's own theme — the base of the cascade.
   *
   * TAKES A PATH OR A DOCUMENT. The block passes the imported document, which
   * is what a bundler gives it; a test passes one in hand. Either way the
   * lookup below is what answers `extends`, a scene's theme and a placement's.
   */
  useTheme(
    document: unknown,
    parentAt: (path: string) => unknown = path => this.themeDocuments.get(path),
  ): void {
    this.findTheme = parentAt;
    this.themeCache = new Map();
    this.baseTheme = resolveTheme(
      typeof document === 'string' ? parentAt(document) : document,
      parentAt,
    );
  }

  private baseTheme: ResolvedTheme = NO_THEME;
  /**
   * How to find a theme by path — the same function `useTheme` resolved the
   * base with, kept because the OTHER two levels are found at draw time: a
   * scene names its theme in its own document, and a placement in a property,
   * and neither is known when the world is built.
   */
  private findTheme: ((path: string) => unknown) | undefined;
  /**
   * Resolved themes by path.
   *
   * A CACHE BECAUSE A DRAWING ASKS PER SHAPE PER ACTOR PER FRAME. Resolving a
   * theme walks its parent and every class in both, which is fine once and
   * absurd sixty times a second. Cleared whenever the base changes, which is
   * the only time a file can have been reloaded.
   */
  private themeCache = new Map<string, ResolvedTheme>();

  /** The world's own theme — the base of the cascade. */
  currentTheme(): ResolvedTheme {
    return this.baseTheme;
  }

  /** One theme by path, resolved once and kept. */
  private themeAt(path: string): ResolvedTheme | undefined {
    if (!path || !this.findTheme) {
      return undefined;
    }
    const known = this.themeCache.get(path);
    if (known) {
      return known;
    }
    const found = this.findTheme(path);
    if (found === undefined) {
      return undefined;
    }
    const resolved = resolveTheme(found, this.findTheme, [path]);
    this.themeCache.set(path, resolved);
    return resolved;
  }

  /**
   * The theme an ACTOR is painted out of: its own, else its scene's, else the
   * world's.
   *
   * THREE LEVELS AND NO MORE. The actor's own is a property a placement sets
   * in the inspector; the scene's is a field on the scene document; the world's
   * is the Main Screen's. Each is a whole FILE rather than a class, which
   * is what keeps the drawings out of it — a drawing names a class and never
   * learns which file answered (specs/STYLES_PLAN.md).
   *
   * `loadOf` is what makes the middle one possible, and it was already there:
   * the world keeps which load placed each actor so `canReach` can ask
   * (specs/SCREEN_STACK_PLAN.md).
   */
  themeFor(actor: Actor): ResolvedTheme {
    // ASKED WHETHER IT HAS ONE, not assumed. `use style` is a pen block and
    // any drawing may write it, including one on an actor that never elected
    // `Has a Style` — a project's own Scoreboard, a learner's first drawing.
    // Reading a property an actor does not carry THROWS (`Traited.get`), and
    // it would throw inside a drawing routine, sixty times a second, on an
    // actor whose only mistake was not opting into a trait it does not need.
    // An actor with no theme of its own simply takes its scene's.
    const property = this.styleThemeProperty();
    const own =
      property && actor.hasProperty(property) ? actor.get(property) : '';
    return (
      (typeof own === 'string' ? this.themeAt(own) : undefined) ??
      this.themeAt(this.loadOf.get(actor)?.theme ?? '') ??
      this.baseTheme
    );
  }

  /** One class, for this actor, or nothing — what `use style` generates. */
  styleFor(actor: Actor, name: string): ResolvedStyle | undefined {
    return this.themeFor(actor).styles.get(name);
  }

  /**
   * One style by name, or nothing.
   *
   * NOTHING RATHER THAN A DEFAULT. The pen leaves itself alone when handed
   * nothing (`CommandPen.useStyle`), so a drawing naming a style the theme
   * lacks paints in whatever came before rather than vanishing — and the name
   * is worth reporting, not worth guessing at.
   */
  styleNamed(name: string): ResolvedStyle | undefined {
    return this.baseTheme.styles.get(name);
  }

  /**
   * The key a name is stored under.
   *
   * THE PROJECT IS IN IT, and that is not a nicety. Storage belongs to an
   * ORIGIN, and every project in the lab runs on the same sandbox origin —
   * so a key of the name alone means every published app that keeps a
   * `score` reads and writes the same slot as every other. Tolerable while a
   * learner has one project; a bug the moment anybody shares one, which is
   * the point of saving at all (specs/RECORDS_PLAN.md).
   */
  private memoryKey(name: string): string {
    return this.channel
      ? `world-lab.memory.${this.channel}.${name}`
      : `world-lab.memory.${name}`;
  }

  /**
   * Write every property this world declared for itself, under `name`.
   *
   * THE WORLD'S OWN MEMORY and nothing else. What a saved GAME is — which
   * actors are alive and where — wants a vocabulary for identity across runs
   * that nothing here has; an app's data is not that, and this is an app's
   * data (specs/SAVING_PLAN.md).
   *
   * Answers whether it was written, which is false when nothing lent this
   * world a storage and false when the storage refused — a browser with its
   * site data blocked is a real thing and not a crash.
   */
  save(name: string): boolean {
    if (!this.storage) {
      return false;
    }
    const written: Record<string, unknown> = {};
    for (const property of this.ownProperties) {
      written[`${property.ownerId}.${property.id}`] = this.store.get(property);
    }
    try {
      this.storage.setItem(this.memoryKey(name), JSON.stringify(written));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Read a memory back, and say whether there was one.
   *
   * A project asks the answer to tell a first run from a later one, which is
   * the whole of what an app's start screen needs.
   *
   * A PROPERTY THE DATA DOES NOT MENTION KEEPS WHAT IT HAS. A project that
   * adds a property after saving should not find its other values wiped, and
   * what an unmentioned property holds is already its default. A property the
   * world no longer DECLARES is ignored: saved data outlives edits, and a
   * value nothing can hold is not worth taking a project down for.
   */
  recall(name: string): boolean {
    if (!this.storage) {
      return false;
    }
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(this.memoryKey(name));
    } catch {
      return false;
    }
    if (raw === null) {
      return false;
    }
    let read: unknown;
    try {
      read = JSON.parse(raw);
    } catch {
      // Somebody else's key, or a half-written one. Not a memory.
      return false;
    }
    if (!read || typeof read !== 'object') {
      return false;
    }
    const held = read as Record<string, unknown>;
    for (const property of this.ownProperties) {
      const key = `${property.ownerId}.${property.id}`;
      if (key in held) {
        this.set(property, held[key] as never);
      }
    }
    return true;
  }

  /**
   * Keep these actors — `remember ⟨…⟩ as ⟨"notes"⟩`.
   *
   * A RECORD IS AN ACTOR. It has named typed fields, an inspector that edits
   * them, blocks that read them and a picture; a second thing with named
   * fields beside it would be a second way to say what the lab already says
   * (specs/RECORDS_PLAN.md). So what was missing was never a way to describe
   * a record — only a way to keep one.
   *
   * IT TAKES THE ACTORS, not a kind. `any ⟨Note⟩` is the ordinary way to say
   * "all of them", and taking a value rather than a dropdown means a project
   * can keep a SUBSET with the block it already filters by:
   *
   *     remember ⟨the ⟨Note⟩s where ⟨done⟩ is false⟩ as ⟨"todo"⟩
   *
   * …and a mixed set, since each row carries the kind it came from.
   *
   * ITS OWN PROPERTIES AND NOTHING ELSE. A kind's `define property` rows are
   * what that kind says its state is; trait properties are a rule's business
   * — where it is, whether it holds the keyboard, how much health it has. A
   * project that wants something kept declares it on the kind, which is the
   * direction this lab already pushes.
   *
   * REFERENCES ARE REFUSED. A property holding an actor has nothing to point
   * at in another run: `loadScene` resolves one in a second pass because both
   * ends are in the same scene, and two runs are not. Storing it would write
   * something that cannot come back.
   */
  rememberActors(actors: Iterable<Actor>, name: string): boolean {
    if (!this.storage) {
      return false;
    }
    const rows = [...actors].map(actor => {
      const fields: Record<string, unknown> = {};
      for (const property of actor.ownProperties()) {
        if (property.type === 'actor' || property.type === 'actors') {
          continue;
        }
        fields[property.id] = actor.get(property);
      }
      return {kind: actor.type, fields};
    });
    try {
      this.storage.setItem(this.memoryKey(name), JSON.stringify({rows}));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Make them again — `bring back what was remembered as ⟨"notes"⟩`.
   *
   * ANSWERS THE ACTORS, not a count and not a boolean, which is the whole
   * shape of it. A record has nowhere to be and does not care; anything DRAWN
   * has to be PUT somewhere, and only the project knows where. Handing the
   * set back is what lets it say:
   *
   *     let row be each actor in ⟨bring back what was remembered as ⟨…⟩⟩
   *       do set position of row to …
   *
   * Nothing is lost by not answering a number. `how many actors in ⟨…⟩` and
   * `any actors in ⟨…⟩` are blocks the lab already has, so "how many" and
   * "was there anything saved" are each one block away and neither had to be
   * built into this.
   *
   * NO KIND IS NAMED, because each row carries its own — which is what lets
   * a mixed set come back as a mixed set. The kinds are found by path in what
   * the world was TOLD about (`define`), since a path stored in a browser is
   * one no import could have followed.
   *
   * THEY ARE IN THE WORLD when they come back. An actor outside one has no
   * age and is found by nothing, so a set of unplaced actors would be a value
   * that leaks the moment a project dropped it. They are added and then
   * handed over, and a handler that moves them does so before the frame is
   * drawn.
   */
  recallActors(name: string, layer?: string): Actor[] {
    if (!this.storage) {
      return [];
    }
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(this.memoryKey(name));
    } catch {
      return [];
    }
    if (raw === null) {
      return [];
    }
    let read: unknown;
    try {
      read = JSON.parse(raw);
    } catch {
      return []; // somebody else's key, or a half-written one
    }
    const held = read as {rows?: unknown};
    if (!Array.isArray(held.rows)) {
      return [];
    }
    const made: Actor[] = [];
    for (const row of held.rows as Array<{
      kind?: unknown;
      fields?: Record<string, unknown>;
    }>) {
      const kind = typeof row?.kind === 'string' ? row.kind : '';
      const template = this.types.get(kind);
      // A kind this world no longer holds is a row it cannot make. Skipped
      // rather than thrown: saved data outlives edits, and the rest of the
      // set is still worth having.
      if (!template) {
        continue;
      }
      const actor = this.addActor(template, undefined, kind, layer);
      const fields = row.fields ?? {};
      for (const property of actor.ownProperties()) {
        if (property.id in fields) {
          actor.set(property, fields[property.id] as never);
        }
      }
      made.push(actor);
    }
    return made;
  }

  /** Throw a memory away, so an app that can save can also reset. */
  forget(name: string): boolean {
    if (!this.storage) {
      return false;
    }
    try {
      this.storage.removeItem(this.memoryKey(name));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * How wide `value` would be drawn at `size` pixels, in pixels.
   *
   * ZERO WHEN NOTHING CAN MEASURE, which is the honest answer and not a
   * failure: a world with no canvas behind it — the headless check runner is
   * one — puts a caret at the left margin, and that is visibly nothing rather
   * than invisibly wrong.
   *
   * The value is said as words the way everything else is (`core/textValue`),
   * so a list measures as the sentence it draws as rather than as its
   * brackets. A size that is not a positive number measures nothing: there is
   * no text at zero pixels, and a negative one is a typo.
   */
  textWidth(value: unknown, size: number, style?: ResolvedStyle): number {
    if (!this.measure) {
      return 0;
    }
    const words = text(value);
    const at = Number(size);
    if (!words || !Number.isFinite(at) || at <= 0) {
      return 0;
    }
    // IN THE STYLE IT WILL BE DRAWN IN. A caret asks how wide a prefix is in
    // a handler, where there is no pen — the pen is ambient and exists only
    // while painting — so the style cannot be read off the pen and has to be
    // handed in. Which is the same style the drawing names a line later, and
    // resolved through the same cascade (`styleFor`).
    return (
      this.measure(words, at, style?.weight === 'bold' ? 'bold' : undefined) ||
      0
    );
  }

  /**
   * Lend the world a clock — the driver calls this once, at set-up.
   *
   * `now` reports SECONDS since the epoch, because everything else in the lab
   * is in seconds and a learner subtracting two moments should get an answer
   * in the unit a tween and a cooldown already use.
   *
   * `offsetMinutes` is minutes to ADD to UTC to reach the zone being shown —
   * so New York in winter is -300. That is the sign a person writes, and the
   * opposite of `Date.getTimezoneOffset`; the driver flips it on the way in.
   */
  useClock(now: () => number, offsetMinutes = 0): this {
    this.clock = now;
    this.zoneOffset = offsetMinutes;
    // Sampled straight away as well as per tick, so a world asked before it
    // has ticked answers the time it was lent rather than the fixed default.
    this.moment = now();
    return this;
  }

  /**
   * What time it is — `the time now`, in seconds since the epoch.
   *
   * ONE VALUE FOR THE WHOLE FRAME (see `moment`). A world nobody lent a clock
   * answers the same fixed moment every time, which is a visible wrong answer
   * rather than an invisible one.
   */
  now(): number {
    return this.moment;
  }

  /** The zone the clock is being read in, in minutes from UTC. */
  timeZoneOffset(): number {
    return this.zoneOffset;
  }

  /** One part of a moment — `⟨the hour⟩ of ⟨…⟩` (`core/clock`). */
  timePart(seconds: unknown, part: unknown): number {
    const at = Number(seconds);
    return isTimePart(part) && Number.isFinite(at)
      ? partOf(at, part, this.zoneOffset)
      : 0;
  }

  /** A moment as words — `⟨…⟩ as ⟨a date⟩` (`core/clock`). */
  timeText(seconds: unknown, style: unknown): string {
    const at = Number(seconds);
    if (!Number.isFinite(at)) {
      return '';
    }
    const how = (TIME_STYLES as readonly string[]).includes(String(style))
      ? (String(style) as TimeStyle)
      : 'date';
    return clockText(at, how, this.zoneOffset);
  }

  /** Whether `key` (a name from `core/keys`) is currently pressed. */
  isKeyDown(key: string): boolean {
    return this.keys.has(key);
  }

  /** Keys pressed this tick that were not pressed last tick (rising edges). */
  newlyPressedKeys(): string[] {
    return [...this.keys].filter(key => !this.previousKeys.has(key));
  }

  /** Keys released this tick that were pressed last tick (falling edges). */
  newlyReleasedKeys(): string[] {
    return [...this.previousKeys].filter(key => !this.keys.has(key));
  }

  /**
   * Keys that should fire AGAIN this tick because they are being held.
   *
   * The third edge, and the one a keyboard has that a set of held keys does
   * not describe: hold an arrow and it moves once, pauses, then moves over and
   * over. A list walked with the arrows and a field emptied with backspace
   * both want it, and neither could ask for it — `is held` is every frame,
   * which is forty repeats a second, and `presses` is one.
   *
   * NOT the rising edge. A key's first fire is its press, which the Input rule
   * already raises; this is only the repeats after it, so a rule that wants
   * both listens to both and one that wants a single shot — a jump — is
   * untouched.
   *
   * THE TIMING IS THE ENGINE'S because the frame clock is. Expressing "0.4
   * seconds, then every 0.06" in the rule language would need a timer per key
   * held, and the world already knows when each one went down.
   */
  repeatingKeys(): string[] {
    return [...this.repeatingThisTick];
  }

  /**
   * How many repeats a key held for `since` seconds has earned by now.
   *
   * Counted from the elapsed time rather than accumulated per frame, so a
   * frame that ran long fires once rather than dropping the repeat, and a
   * world ticked in big steps does not spray them.
   */
  private repeatsDue(since: number): number {
    const held = this.elapsed - since;
    if (held < KEY_REPEAT_DELAY) {
      return 0;
    }
    return Math.floor((held - KEY_REPEAT_DELAY) / KEY_REPEAT_INTERVAL) + 1;
  }

  /** When each held key went down, in world seconds. Cleared on release. */
  private readonly keyHeldSince = new Map<string, number>();

  /** Repeats already fired for each held key, so none fires twice. */
  private readonly keyRepeatsFired = new Map<string, number>();

  /** The keys `repeatingKeys` answers with, worked out once per tick. */
  private repeatingThisTick: ReadonlySet<string> = new Set();

  /**
   * Work out which held keys repeat this tick.
   *
   * ONCE PER TICK, before the steps run, so that `repeatingKeys` is a pure
   * read: a step may ask twice in a frame, and two different answers would be
   * a key that repeated for one reader and not the other.
   *
   * A key that went down starts its clock; one that went up forgets it, so
   * releasing and pressing again waits out the delay afresh rather than
   * carrying on at speed.
   */
  private advanceKeyRepeats(): void {
    const repeating = new Set<string>();
    for (const key of this.keys) {
      let since = this.keyHeldSince.get(key);
      if (since === undefined) {
        since = this.elapsed;
        this.keyHeldSince.set(key, since);
        this.keyRepeatsFired.set(key, 0);
      }
      const due = this.repeatsDue(since);
      if (due > (this.keyRepeatsFired.get(key) ?? 0)) {
        this.keyRepeatsFired.set(key, due);
        repeating.add(key);
      }
    }
    for (const key of [...this.keyHeldSince.keys()]) {
      if (!this.keys.has(key)) {
        this.keyHeldSince.delete(key);
        this.keyRepeatsFired.delete(key);
      }
    }
    this.repeatingThisTick = repeating;
  }

  /**
   * Replace the mouse's state — where it is, and which buttons are held.
   *
   * One call rather than two because they arrive together and are read
   * together: a click is a button and a place, and a frame that learned the
   * button before the position would put the first click of a game wherever
   * the pointer last was.
   *
   * `at` is in VIEWPORT pixels (see the field), and the driver calls this each
   * frame before `tick`, as it does `setInput`.
   */
  setPointer(at: VectorLike, buttons: Iterable<string>): void {
    this.pointer = new Vector(at.x, at.y);
    this.buttons = new Set(buttons);
  }

  /**
   * How far the wheel was turned since the last tick, in PIXELS.
   *
   * ACCUMULATED, NOT REPLACED, because a wheel is a sequence and not a state:
   * the driver may see three notches between two frames, and a frame that read
   * only the last of them would scroll a third as far as the hand moved. The
   * keys are a set and the pointer is a place — both answer "how is it now" —
   * and this is the third kind, like what was typed.
   *
   * PIXELS, and the driver's job to make them so. A browser reports its wheel
   * in pixels, lines or pages depending on the machine, the browser and
   * whether it is a trackpad; none of that reaches here (`PhaserBinding`).
   *
   * Positive is DOWN, which is the direction the content moves under a scroll
   * down, and is what every scrollable thing in the lab adds to its offset.
   */
  scrollWheel(by: number): void {
    this.pendingWheel += by;
  }

  /** What the wheel turned during THIS tick, in pixels. Zero on a still one. */
  wheelTurned(): number {
    return this.wheel;
  }

  /**
   * The wheel turned since the last tick, waiting to be read by the next.
   *
   * Two fields for the reason the typed queue has two: the driver adds between
   * frames, and the step that reads it runs inside one. The pending total
   * becomes the frame's at the top of `tick` and is zeroed there, so a frame
   * sees exactly what the hand did to it and a still frame sees nothing.
   */
  private pendingWheel = 0;
  private wheel = 0;

  /** Whether `button` (a name from `core/pointer`) is currently held. */
  isButtonDown(button: string): boolean {
    return this.buttons.has(button);
  }

  /** Buttons pressed this tick that were not pressed last tick. */
  newlyPressedButtons(): string[] {
    return [...this.buttons].filter(
      button => !this.previousButtons.has(button),
    );
  }

  /** Buttons released this tick that were pressed last tick. */
  newlyReleasedButtons(): string[] {
    return [...this.previousButtons].filter(
      button => !this.buttons.has(button),
    );
  }

  /**
   * Where the mouse is IN THE WORLD — the point it is over.
   *
   * Not where it is on the screen, which is what the driver reported and what
   * this converts: a camera two screens along means the pointer at the middle
   * of the window is over a place two screens along, and "is the mouse over
   * this actor" is a question about that place. A camera's position is the
   * point it shows at the MIDDLE of the view (core/Camera), so the window's
   * top-left corner is half a view up and to the left of it.
   *
   * Measured against the ACTIVE camera, which is the view the learner is
   * looking at, and through the depth of the layer the subject is on, since
   * a deeper layer is drawn smaller about where the camera looks.
   */
  mousePosition(actor?: Actor | Camera): Vector {
    const subject = actor ?? this.inHand.at(-1);
    // A CAMERA A VIEWPORT OWNS is asked through that Viewport's window and
    // itself, whichever space it looks at. For a box holding a level that is
    // what the branch below would do anyway; for a mirror it is the only
    // reading that makes sense, since the mirror's camera looks at the root
    // and the root's own branch would answer through the world's camera
    // (specs/MIRRORING_PLAN.md).
    if (subject instanceof Camera && subject.window) {
      return this.throughWindow(subject.window, subject);
    }
    const space = this.spaceOf(subject);
    // A SCENE TWO CAMERAS MAY BE LOOKING AT: its own — the world's over the
    // whole view, or a box's over its rectangle — and any mirror's, over the
    // mirror's rectangle. A pointer inside a mirror's rectangle is a pointer
    // on that scene THROUGH the mirror, so an actor under it — which is what
    // hit-testing asks, one candidate at a time in hand — is found by the
    // mirror's camera and not by the scene's own. The topmost mirror wins
    // where two overlap, which is the last placed, as the driver draws them.
    // …and the World, which only Viewports show, is asked through the first
    // of them when the pointer is over none.
    const mirror =
      this.mirrorUnderPointer(space) ??
      (space === this.worldSpace
        ? this.viewportSpaces.find(one => one.owner && one.camera)
        : undefined);
    // On a layer at depth `d` the point under the pointer is `d` times as
    // far from where the camera looks (specs/LAYER_DEPTH_PLAN.md).
    const depth = this.depthUnder(subject);
    if (mirror) {
      return this.throughWindow(mirror.owner!, mirror.camera!, depth);
    }
    if (!space.owner || !space.camera) {
      return this.rootPointer(depth);
    }
    // Through the Viewport: where the pointer is in the Viewport's own
    // space, less the Viewport's top-left corner, is where it is inside the
    // window; the space's camera says which point of the space is there.
    return this.throughWindow(space.owner, space.camera, depth);
  }

  /** The depth of the layer an actor is on in its space; 1 for anything else. */
  private depthUnder(subject: Actor | Camera | Space | undefined): number {
    if (!subject || subject instanceof Camera || subject instanceof Space) {
      return 1;
    }
    const space = this.spaceOf(subject);
    const layers = space === this.rootSpace ? this.layerList : space.layers;
    const id = subject.layer ?? DEFAULT_LAYER_ID;
    return layers.find(layer => layer.id === id)?.depth ?? 1;
  }

  /**
   * Where the pointer is in the scene `camera` looks at, seen through the
   * rectangle of `viewport`.
   *
   * The Viewport branch of `mousePosition`, named, since a mirror and a box
   * holding a level both want it and differ only in which camera.
   */
  private throughWindow(viewport: Actor, camera: Camera, depth = 1): Vector {
    const position = this.positionalProperty(SPATIAL.position);
    const at = position ? viewport.get(position) : new Vector(0, 0);
    const view = this.viewSizeOf(viewport);
    // WHERE THE POINTER IS IN THE VIEWPORT'S OWN SPACE — and for a Viewport
    // placed in the root, that is through the world's camera and never through
    // a mirror, or a mirror under the pointer would be asked for its own
    // corner through itself, without end. A Viewport inside another's space is
    // asked the ordinary way.
    const outer = this.spaceOf(viewport).owner
      ? this.mousePosition(viewport)
      : this.rootPointer();
    const inside = new Vector(
      outer.x - (at.x - view.x / 2),
      outer.y - (at.y - view.y / 2),
    );
    return seenAt(camera, inside.x - view.x / 2, inside.y - view.y / 2, depth);
  }

  /** Where the pointer is in the root, through the world's own camera. */
  private rootPointer(depth = 1): Vector {
    const camera = this.activeCamera();
    const view = this.windowSize(camera);
    return seenAt(
      camera,
      this.pointer.x - view.x / 2,
      this.pointer.y - view.y / 2,
      depth,
    );
  }

  /**
   * The topmost mirror OF `target` whose rectangle the pointer is inside.
   *
   * Measured in the root, through the world's own camera — a mirror is a
   * placement in the root like any other (one inside another Viewport's space
   * is nobody's case yet). Only a mirror, and only of this scene: a box
   * holding a level of its own has actors of its own, and an actor elsewhere
   * is never under it in the sense that matters here.
   */
  private mirrorUnderPointer(target: Space): Space | undefined {
    const position = this.positionalProperty(SPATIAL.position);
    if (!position) {
      return undefined;
    }
    const pointer = this.rootPointer();
    for (let index = this.viewportSpaces.length - 1; index >= 0; index -= 1) {
      const space = this.viewportSpaces[index];
      if (space.mirrorOf !== target || !space.owner || !space.camera) {
        continue;
      }
      const at = space.owner.get(position) as Vector;
      const box = this.viewSizeOf(space.owner);
      if (
        Math.abs(pointer.x - at.x) <= box.x / 2 &&
        Math.abs(pointer.y - at.y) <= box.y / 2
      ) {
        return space;
      }
    }
    return undefined;
  }

  /**
   * Say how big an actor is, if it has changed.
   *
   * WRITTEN FROM THE SNAPSHOT, which the drawing branch below has always done
   * and which the sprite branches do now. The Animation rule publishes the
   * same number on every tick, and that is the path the game runs on; this is
   * for the reader that never ticks — the sandbox's introspection pass builds
   * a world, reads it once and throws it away, and a scene editor told nothing
   * draws every kind at one nominal tile (`sandbox/worldPreviewWorkerManager`).
   *
   * Only when it moved, so an ordinary actor's is set once and never again.
   */
  private publishSize(actor: Actor, width: number, height: number): void {
    const property = this.intrinsicSizeProperty();
    if (!property) {
      return;
    }
    const known = actor.get(property);
    if (known?.x !== width || known?.y !== height) {
      actor.set(property, new Vector(width, height));
    }
  }

  /**
   * How big this actor is in world units, BEFORE its scale, if anything has
   * said.
   *
   * The one question "how big is it" has one answer, and it is this property:
   * a drawing's declared canvas and a sprite's picture fitted to a tile both
   * land in it, so a caller asks the size rather than asking what kind of
   * actor it is looking at (specs/ACTOR_SIZE.md).
   *
   * UNSCALED ON PURPOSE, and it was briefly not: a reader draws this box
   * through the actor's own transform, and that transform already carries the
   * scale. Folding the scale in here doubled it the moment a placement
   * overrode `scale` — the editor drawing kind × placement where the game
   * draws placement alone. The scale is a separate question with a separate
   * answer ({@link scaleOf}).
   *
   * Undefined for an actor nobody has measured — no appearance, or a picture
   * the project never stated a size for. A caller that must draw something
   * anyway falls back to a tile, which is what it always did.
   */
  sizeOf(actor: Actor): {width: number; height: number} | undefined {
    const property = this.intrinsicSizeProperty();
    const size = property ? actor.get(property) : undefined;
    if (!size || size.x <= 0 || size.y <= 0) {
      return undefined;
    }
    return {width: size.x, height: size.y};
  }

  /**
   * What this actor's kind was told to scale itself by.
   *
   * THE OTHER HALF OF HOW BIG IT IS, and the half an editor could not read. A
   * `set scale of this to x 1 y 2` row runs when the actor is defined, so it
   * is true of a world that was never played — but nothing outside the engine
   * asked, and the scene editor filled in a scale of one for every kind. A
   * two-tile actor was drawn as a square there: right in the game, square in
   * the editor, with nothing on screen to say which was lying.
   *
   * Left signed, unlike `rules/spatial.halfExtent`: a scale of -1 is a facing
   * and a reader drawing through a transform wants the flip, where one
   * measuring an extent wants the magnitude.
   */
  scaleOf(actor: Actor): {x: number; y: number} | undefined {
    const property = this.scaleProperty();
    const scale = property ? actor.get(property) : undefined;
    return scale ? {x: scale.x, y: scale.y} : undefined;
  }

  /** The definition of a known animation, or undefined. */
  /** How big an image is, if the project measured it. */
  imageSize(name: string): {width: number; height: number} | undefined {
    return this.imageSizes.get(name);
  }

  /** Record what the project's images measure — see {@link imageSize}. */
  useImageSizes(sizes: Record<string, {width: number; height: number}>): void {
    for (const [name, size] of Object.entries(sizes)) {
      this.imageSizes.set(name, size);
    }
  }

  /**
   * The animation `name` an actor plays, when its KIND has one of that name
   * (specs/ANIMATION_PLAN.md). An animation is its kind's and nobody
   * else's: there is no project-wide one to fall back to.
   */
  timelineOf(actor: Actor, name: string): Timeline | undefined {
    return this.kindAnimations.get(actor.type)?.timelines[name];
  }

  /** The effect at `path` an actor's animations switch on, if its kind has one. */
  animationEffect(actor: Actor, path: string): AnimationEffect | undefined {
    return this.kindAnimations.get(actor.type)?.effects[path];
  }

  /**
   * Whether input reaches this actor — `⟨…⟩ can be reached`: whether it is
   * on the top screen, or in the World through that screen's Viewports
   * (specs/SCREEN_STACK_PLAN.md).
   */
  canReach(actor: Actor): boolean {
    return this.onTopScreen(actor);
  }

  /**
   * Whether input reaches this actor through the screen stack: only the top
   * screen's actors, and what was put up over it, take it
   * (specs/SCREEN_STACK_PLAN.md). The World's are reached while the Main
   * Screen is on top, as the game is the World whether or not a Viewport
   * shows it; under another screen, only through that screen's Viewports.
   * An actor on the screen that no scene placed is the Main Screen's.
   */
  private onTopScreen(actor: Actor): boolean {
    const loads = this.rootSpace.loads;
    const top = lastIndexWhere(loads, load => load.screen);
    const bottom = loads.findIndex(load => load.screen);
    if (top === bottom) {
      return true;
    }
    if (actor.space === this.worldSpace) {
      return loads
        .slice(top)
        .some(load =>
          load.actors.some(one => one.world === this && one.has(ViewportTrait)),
        );
    }
    const load = this.loadOf.get(actor);
    return load ? loads.indexOf(load) >= top : false;
  }

  /**
   * The loads on the screen that are not drawn: every one under the topmost
   * screen whose color is opaque, since that screen covers them.
   */
  private coveredLoads(): ReadonlySet<SceneLoad> {
    const loads = this.rootSpace.loads;
    const cover = lastIndexWhere(
      loads,
      load => load.screen && load.color !== undefined && load.color[3] >= 1,
    );
    return new Set(cover > 0 ? loads.slice(0, cover) : []);
  }

  /** Whether an actor on the screen is under a screen that covers it. */
  private isCovered(actor: Actor, covered: ReadonlySet<SceneLoad>): boolean {
    if (actor.space === this.worldSpace || covered.size === 0) {
      return false;
    }
    const load = this.loadOf.get(actor);
    // One no scene placed is the Main Screen's, which is the bottom.
    return load ? covered.has(load) : true;
  }

  /**
   * The screens drawn with a color of their own, bottom first: what the
   * driver paints behind each screen's actors, the size of the window. The
   * Main Screen's color is the screen's own (`screenColor`).
   */
  screenColors(): ReadonlyArray<{
    id: number;
    color: Rgba;
    /** The first actor the screen placed that is still in the world. */
    first: string | undefined;
  }> {
    const covered = this.coveredLoads();
    return this.rootSpace.loads.flatMap(load =>
      load.screen && load.color && !covered.has(load)
        ? [
            {
              id: load.id,
              color: [...load.color] as Rgba,
              first: load.actors.find(actor => actor.world === this)?.id,
            },
          ]
        : [],
    );
  }

  /**
   * Whether `actor` is drawn where the pointer is: false where a Scroll View
   * carrying it, at any depth, has it outside its window. The pointer's hit
   * test asks this beside `canReach`; the keyboard does not, so a field
   * scrolled out of sight still takes what is typed into it.
   */
  showsAtPointer(actor: Actor): boolean {
    const position = this.positionalProperty(SPATIAL.position);
    const size = this.intrinsicSizeProperty();
    const scale = this.scaleProperty();
    if (!position || !size || !scale) {
      return true;
    }
    for (let at = actor.parent(); at; at = at.parent()) {
      if (!at.has(ScrollsTrait)) {
        continue;
      }
      const pointer = this.mousePosition(at);
      const middle = at.get(position);
      const drawn = at.get(size);
      const scaled = at.get(scale);
      if (
        Math.abs(pointer.x - middle.x) > (drawn.x * Math.abs(scaled.x)) / 2 ||
        Math.abs(pointer.y - middle.y) > (drawn.y * Math.abs(scaled.y)) / 2
      ) {
        return false;
      }
    }
    return true;
  }

  /** Advance the simulation by `delta` seconds. */
  tick(delta: number): void {
    this.ticked = true;
    this.inTick = true;
    // Made again each frame by the rules that answer the key, so one that
    // stops being true, or a paused world, offers nothing.
    this.offers = [];
    // A placement pointed at a kind that had nothing in it when its scene
    // loaded is pointed now, if there is one (`kindRefs`).
    this.resolveKindRefs();
    // Before the steps, so every step in this frame reads one value, and that
    // value is the time the positions they compute belong to (see `time`).
    //
    // AND NOT WHILE PAUSED, which is what `time` has always said it did and
    // did not do. A paused world still TICKS — the driver keeps calling this
    // so `sense` runs and a menu's buttons still work — so "a world that is
    // not ticking does not age" was true of a world nobody ticked and false of
    // a paused one. The cost was quiet: a cooldown started before a pause
    // expired during it, so a menu was somewhere to go and wait for your
    // weapon to reload.
    if (!this.paused) {
      this.elapsed += delta;
    }
    // …and the same for what time it is out there, for the same reason: two
    // blocks a line apart must not land on opposite sides of a second.
    if (this.clock) {
      this.moment = this.clock();
    }
    // …and so is anything the world typed or pressed last frame, which is the
    // frame this one is (specs/KEYBOARD_PLAN.md). In front of what the driver
    // added, since the button was clicked before those keystrokes arrived.
    if (this.pendingTyped.length > 0) {
      this.typed = [...this.pendingTyped, ...this.typed];
      this.pendingTyped = [];
    }
    if (this.pendingKeys.size > 0) {
      this.keys = new Set([...this.held, ...this.pendingKeys]);
      this.pendingKeys = new Set();
    } else {
      this.keys = this.held;
    }
    // …and which of the held keys have earned a REPEAT by now, worked out
    // before the steps so every reader of it agrees (`repeatingKeys`).
    this.advanceKeyRepeats();
    // …and what the wheel did between the frames becomes what it did in this
    // one, for the same reason the typed queue is folded in above.
    this.wheel = this.pendingWheel;
    this.pendingWheel = 0;
    try {
      // Whatever was made since the last tick is set up before any step
      // reads it (`settleCreations`).
      this.settleCreations();
      this.scheduler.run(this, delta, this.paused ? whilePaused : undefined);
      if (!this.paused) {
        this.advanceOneShots(delta);
      }
      // After the steps, and after last frame's handlers: what either changed.
      this.raiseChanges();
      // Handlers run here, and a handler is where "remove that coin" comes
      // from — so the sweep below is after them, not before.
      this.events.flush(this);
      // …and what the steps and handlers made, before this tick is drawn.
      this.settleCreations();
    } finally {
      this.inTick = false;
      for (const actor of this.leaving) {
        this.detach(actor);
      }
      this.leaving.clear();
    }
    this.settleSpaces();
    this.settleScrolling();
    // The keys this tick become "previous" for the next, so edge detection
    // (newlyPressed/Released) compares against exactly one frame back. The
    // mouse's buttons are the same mechanism and advance in the same breath.
    this.previousKeys = this.keys;
    this.previousButtons = this.buttons;
    // …and what was typed is DRAINED rather than remembered. A key's edge is
    // worked out by comparing two frames; a character has no state to compare,
    // it simply happened — so a frame that did not read it is a frame it was
    // meant for and missed, and carrying it forward would type it twice.
    this.typed = [];
    // …and so is the arrival, for the same reason: taking the keyboard is a
    // moment, not a state. A rule that missed the frame it happened in has
    // missed it, which is better than acting on it twice.
    this.keyboardArrived = false;
  }

  /**
   * Raise each kind's change events (`ActorBuilder.defineChange`) for the
   * actors whose watched property is not what it was when last looked at.
   * An actor seen for the first time is noted and says nothing.
   */
  private raiseChanges(): void {
    for (const [type, events] of this.kindChanges) {
      for (const actor of this.actors.ofType(type)) {
        let seen = this.changeSeen.get(actor);
        for (const event of events) {
          const property = event.watches;
          if (!property || !actor.hasProperty(property)) {
            continue;
          }
          const value = actor.get(property);
          const now = changeKey(value);
          if (!seen) {
            seen = new Map();
            this.changeSeen.set(actor, seen);
          }
          if (seen.has(property) && seen.get(property) !== now) {
            this.emit(event, actor, value);
          }
          seen.set(property, now);
        }
      }
    }
  }

  /** The resolved step order — for inspection and tests. */
  stepOrder(): readonly Step[] {
    return this.scheduler.order();
  }

  /** Whether a rule is active (directly or by dependency). */
  hasRule(rule: Rule): boolean {
    return this.membership.has(rule);
  }

  /** The active rules, directly-used and implied. */
  activeRules(): readonly Rule[] {
    return this.membership.items();
  }

  /**
   * A per-actor render view for the driver: every actor carrying the Spatial
   * "positional" trait, with its transform. Read in-instance — the Property
   * objects come from this world's own Spatial rule, so their identities match
   * the actors' stores — so the driver needs no engine internals, only these
   * numbers. Empty when the Spatial rule is not in play.
   */
  /**
   * Effects played across the whole viewport, in application order.
   *
   * Read by the driver each frame and applied to the camera, the way an actor's
   * are applied to its Game Object.
   */
  effects(): readonly AppliedEffectSpec[] {
    return this.appliedEffects;
  }

  /** Effects played across the whole screen, in application order. */
  screenEffects(): readonly AppliedEffectSpec[] {
    return this.screenEffectList;
  }

  /**
   * Start an effect across the whole screen, or retune one already playing.
   * One entry per path, as with {@link World.addEffect}.
   */
  addScreenEffect(
    path: string,
    document: AppliedEffectSpec['document'],
    values?: AppliedEffectSpec['values'],
  ): this {
    const spec = values ? {path, document, values} : {path, document};
    const index = this.screenEffectList.findIndex(
      effect => effect.path === path,
    );
    if (index >= 0) {
      this.screenEffectList[index] = spec;
      return this;
    }
    this.screenEffectList.push(spec);
    return this;
  }

  /** Stop an effect across the screen. Removing one not playing is a no-op. */
  removeScreenEffect(path: string): this {
    const index = this.screenEffectList.findIndex(
      effect => effect.path === path,
    );
    if (index >= 0) {
      this.screenEffectList.splice(index, 1);
    }
    return this;
  }

  /**
   * Start a viewport-wide effect now, or retune one already playing.
   *
   * One entry per path and never stacked, exactly as on an actor — and for the
   * same reason, adding one already present replaces its values rather than
   * doing nothing. See {@link Actor.addEffect}.
   */
  addEffect(
    path: string,
    document: AppliedEffectSpec['document'],
    values?: AppliedEffectSpec['values'],
  ): this {
    const spec = values ? {path, document, values} : {path, document};
    // Put on by a scene's own script, it is the scene's, and goes with it.
    this.scriptLoad?.onUnload(() => {
      if (this.appliedEffects.includes(spec)) {
        this.removeEffect(path);
      }
    });
    const index = this.appliedEffects.findIndex(effect => effect.path === path);
    if (index >= 0) {
      this.appliedEffects[index] = spec;
      return this;
    }
    this.appliedEffects.push(spec);
    return this;
  }

  /**
   * The backdrop layers, back to front, as the driver draws them.
   *
   * Read every frame beside `renderSnapshot`, so a backdrop changed mid-game —
   * by an event handler, or by the hot-reload patch — shows up on the next one.
   */
  backdropSnapshot(): readonly BackdropState[] {
    return this.worldSpace.layers.map(layer => layer.background);
  }

  /** The color behind the World, or the screen's while it says none. */
  backdropColor(): Rgba {
    return this.worldSpace.clearColor ?? this.clearColor;
  }

  /** The screen's background, in a list of one, as the driver draws it. */
  screenBackdropSnapshot(): readonly BackdropState[] {
    return this.layerList.map(layer => layer.background);
  }

  /** The one color behind the screen, as the driver clears to it. */
  screenColor(): Rgba {
    return this.clearColor;
  }

  /**
   * The background slot of a layer, or of the default layer.
   *
   * An unknown id is the default rather than an error, for the reason
   * `addActor` gives: a layer deleted while something still names it should
   * paint somewhere visible instead of taking the world down.
   */
  private backdropAt(layer?: string): LayerSlot {
    return this.layerHere(layer).background;
  }

  /**
   * A layer of the space the running code is in (`here`): the one named, else
   * the layer of the actor in hand, else the default.
   *
   * IN THAT SPACE'S OWN LIST. A Viewport's layers are the scene's it shows, and
   * looking a block's layer up among the root's would paint the screen behind
   * the game instead of the game (specs/SIMPLE_INTERFACE.md, "World blocks
   * act where they run"). An id the space does not hold is its default layer,
   * for the reason `backdropAt` gives.
   */
  private layerHere(named?: string): Layer {
    const {space, layer} = this.here();
    const id = named ?? layer ?? DEFAULT_LAYER_ID;
    if (space === this.rootSpace || space.layers.length === 0) {
      return this.layerList[
        this.layerIndex.get(id) ?? this.layerIndex.get(DEFAULT_LAYER_ID) ?? 0
      ];
    }
    return (
      space.layers.find(held => held.id === id) ??
      space.layers.find(held => held.id === DEFAULT_LAYER_ID) ??
      space.layers[0]
    );
  }

  /**
   * Draw `sprite` behind everything — an image file name, as a frame names one.
   *
   * `undefined` clears it, leaving the backdrop color. The image is stretched
   * to the viewport by the driver (BACKGROUNDS.md §4); nothing here knows how
   * big it is, and a backdrop is never a spritesheet, so this takes a file name
   * and never a cell reference.
   */
  setBackground(sprite: string | undefined, layer?: string): this {
    this.backdropAt(layer).sprite = sprite;
    return this;
  }

  // ── Sound (specs/SOUND.md) ──────────────────────────────────────────────
  //
  // Two things with opposite mechanisms, which is why they are two methods and
  // not one. A one-shot is a MOMENT: it goes on a queue the driver drains after
  // each tick, and it is NOT in the snapshot, because a moment that survived
  // into the hot-reload baseline would be compared, found different, and
  // replayed. Music is STATE: it is in the snapshot and patches in place, the
  // way the sky does.

  /**
   * Play a sound once — `play sound ⟨pop⟩`.
   *
   * Queued rather than played, because the engine has no speakers and is not
   * going to grow any: it says what happened, and the driver decides what that
   * sounds like. The same division `renderSnapshot` makes about pictures.
   *
   * Repeats are KEPT. Two coins collected in one tick are two pops, and a queue
   * that deduplicated would make a busy frame quieter than a calm one.
   */
  playSound(sound: string): this {
    this.queuedSounds.push(sound);
    return this;
  }

  /**
   * Stop everything making a noise — `stop all sounds`.
   *
   * IN THE QUEUE, not beside it, because a tick is ordered: `stop all sounds`
   * and then `play sound ⟨pop⟩` is a pop, and a flag read after the queue was
   * drained would make it silence. So this is a cue like any other and the
   * driver reads them in order (`runtime/driver/sound`).
   *
   * The track is state and not a moment, so it is cleared HERE as well: a
   * world that went on reporting music nobody can hear would start it again
   * the moment anything else changed.
   */
  stopSounds(): this {
    this.queuedSounds.push(STOP_ALL_SOUNDS);
    this.track = undefined;
    return this;
  }

  /**
   * Take the sounds raised since the last call, emptying the queue.
   *
   * The driver calls this after `tick`. A world nobody drains — one built to be
   * compared against, or to draw a thumbnail with — accumulates and is thrown
   * away with its queue, which is what "building a world drops its sounds"
   * comes to in practice.
   */
  drainSounds(): readonly SoundCue[] {
    return this.queuedSounds.splice(0, this.queuedSounds.length);
  }

  /**
   * Say that pressing the action key now would make `by` act on `on` — a
   * lever it touches, a pad it stands on — so the game can show which key
   * to press (specs/ACTION_PROMPTS.md). Good for this frame only.
   */
  offerAction(by: Actor, on: Actor): void {
    if (by && on && !this.offers.some(one => one.by === by && one.on === on)) {
      this.offers.push({by, on});
    }
  }

  /**
   * A rule's own property, by the rule's id and the property's: what the
   * driver reads of a rule it does not import. Undefined when no rule the
   * world holds has it.
   */
  ruleValue(ruleId: string, propertyId: string): unknown {
    for (const rule of this.membership.items()) {
      for (const property of Object.values(rule.properties)) {
        if (property.ownerId === ruleId && property.id === propertyId) {
          return this.get(property);
        }
      }
    }
    return undefined;
  }

  /** Count one run of a block or an event on these actors, by their kinds. */
  countRun(
    what: RunCount['what'],
    ran: Ran,
    subject: Actor | undefined,
    values: readonly unknown[],
  ): void {
    let key = subject ? subject.type : '';
    for (const value of values) {
      // A value of type actor is held as a list of one (`Traited`).
      const held = Array.isArray(value) ? value[0] : value;
      if (typeof held === 'object' && held !== null && 'traits' in held) {
        key += `|${(held as Actor).type}`;
      }
    }
    let byKinds = this.runs.get(ran);
    if (!byKinds) {
      byKinds = new Map();
      this.runs.set(ran, byKinds);
    }
    const counted = byKinds.get(key);
    if (counted) {
      counted.count++;
    } else {
      byKinds.set(key, {
        what,
        owner: ran.ownerId,
        id: ran.id,
        kinds: key ? key.split('|') : [],
        count: 1,
      });
    }
    this.runsVersion++;
  }

  /** Everything counted since the world began (`countRun`). */
  runCounts(): RunCount[] {
    return [...this.runs.values()].flatMap(byKinds =>
      [...byKinds.values()].map(one => ({...one})),
    );
  }

  /** Changes whenever `runCounts` would answer differently. */
  get runCountsVersion(): number {
    return this.runsVersion;
  }

  /** This frame's offers, in the order made (`offerAction`). */
  actionOffers(): readonly ActionOffer[] {
    return this.offers;
  }

  /**
   * Show a kind's picture over an actor for a few seconds — `show ⟨Key⟩ over
   * ⟨Door⟩`. Showing the same one again keeps it up rather than starting it
   * over, so a handler that runs each frame does not make it flicker.
   */
  showHint(
    on: Actor,
    kind: string,
    template?: ActorTemplate,
    seconds = HINT_SECONDS,
  ): void {
    if (!on || !kind) {
      return;
    }
    if (template && !this.kindSamples.has(kind)) {
      this.kindSamples.set(kind, this.sampleFrom(template, kind));
    }
    const now = this.time();
    const until = now + Math.max(0, seconds);
    const showing = this.hints.find(
      hint => hint.on === on && hint.kind === kind && hint.until > now,
    );
    if (showing) {
      showing.until = Math.max(showing.until, until);
      return;
    }
    this.hints = this.hints.filter(hint => hint.on !== on);
    this.hints.push({on, kind, from: now, until});
  }

  /** An unplaced actor of a kind, made once, whose picture a hint shows. */
  private sampleOf(kind: string): Actor | undefined {
    if (!this.kindSamples.has(kind)) {
      const template = this.types.get(kind);
      this.kindSamples.set(
        kind,
        template ? this.sampleFrom(template, kind) : null,
      );
    }
    return this.kindSamples.get(kind) ?? undefined;
  }

  private sampleFrom(template: ActorTemplate, kind: string): Actor | null {
    try {
      return template.instantiate(undefined, kind);
    } catch {
      return null;
    }
  }

  /**
   * Play a track, replacing whatever was playing — `set music to ⟨theme⟩`.
   *
   * `undefined` is silence and is how it stops, so there is one method and not
   * two here. The PALETTE has two — `set music to` and `stop music` — because
   * a menu row reading "(none)" is not where anybody looks for a way to stop
   * something (`domainBlocks`).
   */
  setMusic(track: string | undefined): this {
    this.track = track;
    return this;
  }

  /** The track playing, or undefined for silence. */
  music(): string | undefined {
    return this.track;
  }

  /**
   * Slide a layer's background, in world pixels.
   *
   * Motion the author owns, independent of any camera — which is what makes
   * drifting clouds expressible before cameras exist at all (core/Layer). Pair
   * it with `setBackgroundRepeat` unless the image is meant to leave a gap.
   */
  setBackgroundOffset(offset: Vector, layer?: string): this {
    // Copied, never adopted. `Vector.from` hands back the same instance when it
    // is already a Vector, and a step writing this every tick would then share
    // one object with the world — mutating it in place would move the sky with
    // no call at all.
    this.backdropAt(layer).offset = new Vector(offset.x, offset.y);
    return this;
  }

  /** Tile a layer's background rather than stretching it to the surface. */
  setBackgroundRepeat(repeat: boolean, layer?: string): this {
    this.backdropAt(layer).repeat = repeat;
    return this;
  }

  /**
   * Set the color behind the backdrop image, and behind everything without one.
   *
   * Takes whatever a color block produced — hex from a picker, floats from
   * `r g b a` — because `rgba` accepts both and every color block can then
   * feed this one (see color.ts).
   *
   * One sky per space, not one per layer: a color on any layer but the bottom
   * would be hidden by the layer under it. The root's is the world's; a
   * Viewport's is behind the scene it shows (`here`).
   */
  setBackgroundColor(color: ColorValue): this {
    const {space} = this.here();
    if (space === this.rootSpace) {
      this.clearColor = rgba(color);
    } else {
      space.clearColor = rgba(color);
    }
    return this;
  }

  /**
   * Take a Viewport's sky away, so it shows its own face again: what a scene
   * with no color of its own leaves (`startScene`). The screen always has
   * a color, so there this does nothing.
   */
  clearBackgroundColor(): this {
    const {space} = this.here();
    if (space !== this.rootSpace) {
      space.clearColor = undefined;
    }
    return this;
  }

  /**
   * Play an effect on the backdrop's own pixels.
   *
   * Not the same as `addEffect`, and the difference is the whole reason a
   * backdrop carries effects at all: a world effect filters the camera, so it
   * covers the actors too. This filters the sky and leaves the swimmer alone.
   *
   * One entry per path and never stacked, exactly as on the world and on an
   * actor — adding one already present retunes it.
   */
  addBackgroundEffect(
    path: string,
    document: AppliedEffectSpec['document'],
    values?: AppliedEffectSpec['values'],
    layer?: string,
  ): this {
    const spec = values ? {path, document, values} : {path, document};
    const effects = this.backdropAt(layer).effects;
    const index = effects.findIndex(effect => effect.path === path);
    if (index >= 0) {
      effects[index] = spec;
      return this;
    }
    effects.push(spec);
    return this;
  }

  /**
   * Play an effect on a LAYER — its actors and both its images together.
   *
   * The scope between a slot's and the world's: a slot effect filters one
   * image, a world effect filters the whole screen after everything is
   * composited, and this filters one layer's worth of it. Blurring the game
   * while the score stays sharp is the case it exists for, and neither of the
   * other two can say it.
   */
  addLayerEffect(
    path: string,
    document: AppliedEffectSpec['document'],
    values?: AppliedEffectSpec['values'],
    layer?: string,
  ): this {
    const spec = values ? {path, document, values} : {path, document};
    const effects = this.layerHere(layer).effects;
    const index = effects.findIndex(effect => effect.path === path);
    if (index >= 0) {
      effects[index] = spec;
      return this;
    }
    effects.push(spec);
    return this;
  }

  /** Stop an effect on a layer. Removing one not playing is a no-op. */
  removeLayerEffect(path: string, layer?: string): this {
    const effects = this.layerHere(layer).effects;
    const index = effects.findIndex(effect => effect.path === path);
    if (index >= 0) {
      effects.splice(index, 1);
    }
    return this;
  }

  /**
   * Each layer's id and its own effects, in stack order.
   *
   * What the driver needs to build one filterable container per layer; the
   * slots' images and the actors are read separately, as they always were.
   */
  layerSnapshot(): ReadonlyArray<{
    id: string;
    effects: readonly AppliedEffectSpec[];
    /** How far from the camera (core/Layer). */
    depth: number;
  }> {
    return this.worldSpace.layers.map(layer => ({
      id: layer.id,
      effects: layer.effects,
      depth: layer.depth,
    }));
  }

  /** …and the screen's, which the driver builds its own containers from. */
  screenLayerSnapshot(): ReturnType<World['layerSnapshot']> {
    return this.layerList.map(layer => ({
      id: layer.id,
      effects: layer.effects,
      depth: layer.depth,
    }));
  }

  /**
   * Where each camera is looking from, in declaration order.
   *
   * Read every frame beside `renderSnapshot`, so a camera moved by a handler or
   * a step shows up on the next one.
   */
  cameraSnapshot(): ReadonlyArray<{
    id: string;
    position: {x: number; y: number};
    zoom: number;
    rotation: number;
    /** Whether the view is taken through this one. Exactly one is. */
    active: boolean;
  }> {
    return this.cameraList.map(camera => ({
      id: camera.id,
      position: {x: camera.position.x, y: camera.position.y},
      zoom: camera.zoom,
      rotation: camera.rotation,
      active: true,
    }));
  }

  /** Stop an effect on the backdrop. Removing one not playing is a no-op. */
  removeBackgroundEffect(path: string, layer?: string): this {
    const effects = this.backdropAt(layer).effects;
    const index = effects.findIndex(effect => effect.path === path);
    if (index >= 0) {
      effects.splice(index, 1);
    }
    return this;
  }

  /** The effects of a place that is not an actor (`EffectPlaceKind`). */
  private placeEffects(
    place: EffectPlaceKind,
    layer?: string,
  ): AppliedEffectSpec[] {
    switch (place) {
      case 'screen':
        return this.screenEffectList;
      case 'layer':
        return this.layerHere(layer).effects;
      case 'background':
        return this.backdropAt(layer).effects;
      default:
        return this.appliedEffects;
    }
  }

  /**
   * Turn one knob of an effect playing on a place, keeping the others. An
   * effect not playing there is left alone, as `removeEffect` leaves one.
   */
  setPlaceEffectValue(
    place: EffectPlaceKind,
    path: string,
    knob: string,
    value: EffectKnobValue,
    layer?: string,
  ): this {
    patchEffectValue(this.placeEffects(place, layer), path, knob, value);
    return this;
  }

  /** One knob of an effect playing on a place, else `fallback`. */
  placeEffectValue(
    place: EffectPlaceKind,
    path: string,
    knob: string,
    fallback: EffectKnobValue,
    layer?: string,
  ): EffectKnobValue {
    return effectValueIn(this.placeEffects(place, layer), path, knob, fallback);
  }

  /**
   * Every effect in play, the world's own, every backdrop's, and every actor's.
   *
   * Public because the hot-reload reconciler reads it off a freshly built world
   * to find the new graph for an effect the learner just edited — which may sit
   * on an actor, so `effects()` (the world's own) is not enough.
   */
  allEffects(): AppliedEffectSpec[] {
    return [
      ...this.appliedEffects,
      ...this.screenEffectList,
      ...[...this.worldSpace.layers, ...this.layerList].flatMap(layer => [
        ...layer.effects,
        ...layer.background.effects,
      ]),
      ...this.actorList.flatMap(actor => [...actor.effects()]),
    ];
  }

  /**
   * Every applied effect with what carries it: `world`, `backdrop:<layer id>`,
   * or the actor's id. The vocabulary the snapshot and the value patch share.
   *
   * Keyed by the layer's ID rather than its index: an effect must stay attached
   * to the same background when a layer is declared above it, and an index
   * would silently renumber every one below.
   */
  private effectSlots(): Array<[string, AppliedEffectSpec]> {
    return [
      ...this.appliedEffects.map(
        effect => ['world', effect] as [string, AppliedEffectSpec],
      ),
      ...this.screenEffectList.map(
        effect => ['screen', effect] as [string, AppliedEffectSpec],
      ),
      ...this.worldSpace.layers.flatMap(layer => [
        ...layer.effects.map(
          effect =>
            [`layer:${layer.id}`, effect] as [string, AppliedEffectSpec],
        ),
        ...layer.background.effects.map(
          effect =>
            [`backdrop:${layer.id}`, effect] as [string, AppliedEffectSpec],
        ),
      ]),
      // …and the screen's, under keys of their own.
      ...this.layerList.flatMap(layer => [
        ...layer.effects.map(
          effect =>
            [`screen-layer:${layer.id}`, effect] as [string, AppliedEffectSpec],
        ),
        ...layer.background.effects.map(
          effect =>
            [`screen-backdrop:${layer.id}`, effect] as [
              string,
              AppliedEffectSpec,
            ],
        ),
      ]),
      ...this.actorList.flatMap(actor =>
        actor
          .effects()
          .map(effect => [actor.id, effect] as [string, AppliedEffectSpec]),
      ),
    ];
  }

  /**
   * Retune one applied effect, in place.
   *
   * The live half of turning a knob on an `add effect` block: the driver
   * re-reads these specs every frame and pushes new values onto the filter that
   * is already running (effects.ts), so nothing has to restart. Addressed by
   * slot, not by path — the same effect on two actors has two sets of knobs and
   * patching one must not touch the other.
   *
   * @returns whether that slot exists
   */
  setEffectValues(
    owner: string,
    path: string,
    values: AppliedEffectSpec['values'],
  ): boolean {
    const retune = (effects: AppliedEffectSpec[]): boolean => {
      const index = effects.findIndex(effect => effect.path === path);
      if (index < 0) {
        return false;
      }
      effects[index] = values
        ? {...effects[index], values}
        : // No values at all is a different spec from empty ones: the driver
          // fills each parameter's declared default for anything absent.
          {path: effects[index].path, document: effects[index].document};
      return true;
    };
    if (owner === 'world') {
      return retune(this.appliedEffects);
    }
    if (owner === 'screen') {
      return retune(this.screenEffectList);
    }
    const slot = /^(screen-)?backdrop:(.+)$/.exec(owner);
    if (slot) {
      const layer = slot[1]
        ? this.layerList.find(held => held.id === slot[2])
        : this.layer(slot[2]);
      return layer ? retune(layer.background.effects) : false;
    }
    const actor = this.actorList.find(candidate => candidate.id === owner);
    return actor ? actor.setEffectValues(path, values) : false;
  }

  /**
   * Give every effect with this path a new graph, in place.
   *
   * The live half of editing a `.effect`: the reconciler calls this on the
   * RUNNING world so the driver, which re-reads these specs each frame, notices
   * the graph changed and swaps the shader. Values are untouched — they are
   * identity, and a change to them restarts instead.
   *
   * @returns whether anything carried that path
   */
  setEffectDocument(
    path: string,
    document: AppliedEffectSpec['document'],
  ): boolean {
    let replaced = false;
    const patch = (effects: AppliedEffectSpec[]) => {
      effects.forEach((effect, index) => {
        if (effect.path === path) {
          effects[index] = {...effect, document};
          replaced = true;
        }
      });
    };
    patch(this.appliedEffects);
    patch(this.screenEffectList);
    for (const layer of [...this.worldSpace.layers, ...this.layerList]) {
      patch(layer.effects);
      patch(layer.background.effects);
    }
    for (const actor of this.actorList) {
      actor.setEffectDocument(path, document);
      replaced ||= actor.effects().some(effect => effect.path === path);
    }
    return replaced;
  }

  /** Stop a viewport-wide effect. Removing one not in play is a no-op. */
  removeEffect(path: string): this {
    const index = this.appliedEffects.findIndex(effect => effect.path === path);
    if (index >= 0) {
      this.appliedEffects.splice(index, 1);
    }
    return this;
  }

  renderSnapshot(): RenderState[] {
    // Nothing is drawn before it has heard it was made (`settleCreations`).
    this.settleCreations();
    const spatial = this.membership.items().find(r => r.id === SPATIAL.rule);
    const positional: Trait | undefined = spatial?.traits[SPATIAL.trait];
    if (!positional) {
      return [];
    }
    const positionProp = positional.properties[SPATIAL.position] as
      | Property<Vector>
      | undefined;
    const scaleProp = positional.properties[SPATIAL.scale] as
      | Property<Vector>
      | undefined;
    const rotationProp = positional.properties[SPATIAL.rotation] as
      | Property<number>
      | undefined;
    // Skew is optional: a world built before the property existed still renders,
    // just without shear.
    const skewProp = positional.properties[SPATIAL.skew] as
      | Property<number>
      | undefined;
    if (!positionProp || !scaleProp || !rotationProp) {
      return [];
    }
    // Appearance is a separate, optional trait; resolve its properties once.
    const appearance = this.membership
      .items()
      .find(r => r.id === APPEARANCE.rule);
    const appearanceTrait: Trait | undefined =
      appearance?.traits[APPEARANCE.trait];
    const spriteProp = appearanceTrait?.properties[APPEARANCE.sprite] as
      | Property<string>
      | undefined;
    // Optional like the rest of them: an actor may be positional and never
    // drawn, and a world built before this property existed still renders.
    const opacityProp = appearanceTrait?.properties[APPEARANCE.opacity] as
      | Property<number>
      | undefined;
    const cellOriginProp = appearanceTrait?.properties[
      APPEARANCE.spriteCellOrigin
    ] as Property<Vector> | undefined;
    const cellSizeProp = appearanceTrait?.properties[
      APPEARANCE.spriteCellSize
    ] as Property<Vector> | undefined;
    const animationProp = appearanceTrait?.properties[APPEARANCE.animation] as
      | Property<string>
      | undefined;
    const drawnOffsetProp = appearanceTrait?.properties[
      APPEARANCE.drawnOffset
    ] as Property<Vector> | undefined;
    const drawnScaleProp = appearanceTrait?.properties[
      APPEARANCE.drawnScale
    ] as Property<number> | undefined;
    const drawnTurnProp = appearanceTrait?.properties[APPEARANCE.drawnTurn] as
      | Property<number>
      | undefined;
    /** Where the picture is against the actor, when it is anywhere else. */
    const drawnFor = (actor: Actor): Pick<RenderState, 'drawn'> => {
      if (!appearanceTrait || !actor.has(appearanceTrait)) {
        return {};
      }
      const offset = drawnOffsetProp ? actor.get(drawnOffsetProp) : undefined;
      const scale = drawnScaleProp ? actor.get(drawnScaleProp) : 1;
      const turn = drawnTurnProp ? actor.get(drawnTurnProp) : 0;
      const x = offset?.x ?? 0;
      const y = offset?.y ?? 0;
      return x === 0 && y === 0 && scale === 1 && turn === 0
        ? {}
        : {drawn: {x, y, scale, turn}};
    };
    // Resolve one actor's current appearance frame: its sprite, then nothing
    // (a plain rectangle). An animation sets the sprite as it plays
    // (`rules/animation.playTimeline`) — except before the first step has
    // run, when it has set nothing yet: then the picture is the animation's
    // own at its start.
    const frameFor = (actor: Actor): FrameState | undefined => {
      if (!appearanceTrait || !actor.has(appearanceTrait)) {
        return undefined;
      }
      let sprite = spriteProp ? actor.get(spriteProp) : '';
      let first: FrameState['cell'];
      const animId = animationProp ? actor.get(animationProp) : '';
      const timeline = animId ? this.timelineOf(actor, animId) : undefined;
      if (!sprite && timeline) {
        const key = valueAt(timeline.tracks.sprite ?? [], 0) as
          | string
          | {sprite: string; cell?: FrameState['cell']}
          | undefined;
        sprite = typeof key === 'string' ? key : (key?.sprite ?? '');
        first = typeof key === 'string' ? undefined : key?.cell;
      }
      if (sprite) {
        // A static sprite may draw one cell of a spritesheet: the rectangle is
        // on the actor (set by `set sprite`), since the engine knows nothing of
        // grids. A size of (0, 0) means the whole image.
        const size = cellSizeProp ? actor.get(cellSizeProp) : undefined;
        const origin = cellOriginProp ? actor.get(cellOriginProp) : undefined;
        const cell = first
          ? first
          : size && size.x > 0 && size.y > 0
            ? {
                x: origin?.x ?? 0,
                y: origin?.y ?? 0,
                width: size.x,
                height: size.y,
              }
            : undefined;
        // The cell's own size when it draws one, the whole picture's
        // otherwise — the two sources `publishPictureSize` measures, so the
        // drawn size and the collision box are the same number twice.
        const measured = cell
          ? {width: cell.width, height: cell.height}
          : this.imageSize(sprite);
        if (!measured) {
          return {sprite, cell, offset: {x: 0, y: 0}, scale: 1};
        }
        const fit = fitToTile(measured.width, measured.height);
        this.publishSize(actor, measured.width * fit, measured.height * fit);
        return {sprite, cell, offset: {x: 0, y: 0}, scale: fit};
      }
      return undefined;
    };

    const now = this.time();
    this.hints = this.hints.filter(
      hint => hint.until > now && this.actorList.includes(hint.on),
    );
    const hintFor = (actor: Actor): Pick<RenderState, 'hint'> => {
      const hint = this.hints.find(one => one.on === actor);
      if (!hint) {
        return {};
      }
      const sample = this.sampleOf(hint.kind);
      const opacity = Math.max(
        0,
        Math.min(
          1,
          (now - hint.from) / HINT_FADE,
          (hint.until - now) / HINT_FADE,
        ),
      );
      return {
        hint: {
          kind: hint.kind,
          ...(sample ? {frame: frameFor(sample)} : {}),
          opacity,
        },
      };
    };

    /**
     * Run one actor's kind's drawing routine, if it has one.
     *
     * EVERY FRAME, on purpose: running it is a few array pushes, and what it
     * costs to make a TEXTURE is paid by the driver only when the key changes
     * (specs/DRAWING.md). Nothing here caches, because a cache keyed on
     * anything but the commands themselves is a cache that has to be told when
     * it is wrong.
     */
    const drawingFor = (actor: Actor): DrawingState | undefined => {
      const drawing = this.kindDrawings.get(actor.type);
      if (!drawing) {
        return undefined;
      }
      const pen = new CommandPen();
      try {
        drawing.run(actor, pen, this);
      } catch (error) {
        if (!this.unplayed) {
          throw error;
        }
      }
      // ASKED HERE TOO, and this is where a size that changes is honoured: an
      // actor made wider draws wider on the next frame, because the canvas is
      // read with the commands rather than remembered from when it was placed.
      const {width, height} = drawing.size(actor, this);
      // …AND `intrinsic size` FOLLOWS IT. The two must not drift: a Button
      // drawn wider whose click box stayed narrow is a button that misses, and
      // everything that asks how big an actor is reads the property rather
      // than the picture (`place`, above). Written only when it has actually
      // moved, so an ordinary actor's is set once and never again.
      const sizeProperty = this.intrinsicSizeProperty();
      if (sizeProperty) {
        const known = actor.get(sizeProperty);
        if (known?.x !== width || known?.y !== height) {
          actor.set(sizeProperty, new Vector(width, height));
        }
      }
      return {
        key: drawingKey(width, height, pen.commands),
        width,
        height,
        commands: pen.commands,
      };
    };

    // A `view` layer orders by the foot: the actor's place, and half its
    // height further down the view. The World is seen through the first
    // Viewport's camera, as its layers' depth is; the screen is never turned.
    const sizeProp = this.intrinsicSizeProperty();
    const worldTurn =
      this.viewportSpaces.find(space => space.camera)?.camera?.rotation ?? 0;
    const orderOf = (actor: Actor, at: Vector, scale: Vector) => {
      const root = actor.space === this.rootSpace;
      const layer = this.layersOf(actor.space ?? this.worldSpace).find(
        held => held.id === (actor.layer ?? DEFAULT_LAYER_ID),
      );
      if (layer?.order !== 'view') {
        return {};
      }
      const height = sizeProp ? actor.get(sizeProp).y * Math.abs(scale.y) : 0;
      return {order: downTheView(at, root ? 0 : worldTurn) + height / 2};
    };

    const states: RenderState[] = [];
    // A screen under one that covers it is not drawn
    // (specs/SCREEN_STACK_PLAN.md).
    const covered = this.coveredLoads();
    for (const actor of this.actorList) {
      if (!actor.has(positional) || this.isCovered(actor, covered)) {
        continue;
      }
      const position = actor.get(positionProp);
      const scale = actor.get(scaleProp);
      const parent = actor.parent();
      // A Scroll View's children are drawn where the scroll moves them, in
      // its frame, so the driver nests them without knowing about scrolling.
      const scrolled =
        parent?.has(ScrollsTrait) === true
          ? (parent.get(ScrollProperty) as VectorLike)
          : undefined;
      const stored = parent
        ? {
            position: scrolled
              ? actor
                  .local(positionProp)
                  .subtract(new Vector(scrolled.x, scrolled.y))
              : actor.local(positionProp),
            scale: actor.local(scaleProp),
          }
        : undefined;

      states.push({
        actor,
        ...(parent && stored
          ? {
              parent,
              local: {
                x: stored.position.x,
                y: stored.position.y,
                scaleX: stored.scale.x,
                scaleY: stored.scale.y,
                rotation: actor.local(rotationProp),
              },
            }
          : {}),
        x: position.x,
        y: position.y,
        scaleX: scale.x,
        scaleY: scale.y,
        rotation: actor.get(rotationProp),
        skew: skewProp ? actor.get(skewProp) : 0,
        opacity:
          opacityProp && appearanceTrait && actor.has(appearanceTrait)
            ? actor.get(opacityProp)
            : 1,
        frame: frameFor(actor),
        ...hintFor(actor),
        ...drawnFor(actor),
        drawing: drawingFor(actor),
        effects: actor.effects(),
        layer: this.drawIndexOf(actor.layer ?? DEFAULT_LAYER_ID, actor.space),
        ...(parent ? {} : orderOf(actor, position, scale)),
        ...(actor.space && actor.space !== this.rootSpace
          ? {space: actor.space.id}
          : {}),
      });
      // The window is the box the actor is drawn at, read after its drawing
      // so a Scroll View made larger this frame clips at its new size.
      if (actor.has(ScrollsTrait)) {
        const state = states[states.length - 1];
        const size = this.intrinsicSizeProperty();
        const known = size ? actor.get(size) : new Vector(0, 0);
        state.clip = {
          width: state.drawing?.width ?? known.x,
          height: state.drawing?.height ?? known.y,
        };
      }
    }
    return states;
  }

  /** Set a world-scoped property by its `${ruleId}.${propId}` path. */
  setWorldProperty(path: string, value: unknown): boolean {
    for (const rule of this.membership.items()) {
      for (const property of Object.values(rule.properties)) {
        if (`${property.ownerId}.${property.id}` === path) {
          this.set(property, value as never);
          return true;
        }
      }
    }
    // The world's own, which the patcher reaches by the same path.
    for (const property of this.ownProperties) {
      if (`${property.ownerId}.${property.id}` === path) {
        this.set(property, value as never);
        return true;
      }
    }
    return false;
  }

  /**
   * Set one placed actor's property, by the path a snapshot names it with.
   *
   * The actor half of `setWorldProperty`, and the reason a learner can nudge a
   * value on a `.actor` file — a start position, a move speed — and see it in
   * the game they are watching rather than in the game that restarts around
   * them (specs/QUALITY_OF_LIFE.md §1).
   *
   * One property, addressed exactly: the reconciler patches only what the
   * learner actually changed. Writing back a whole snapshot would put every
   * actor back where it was authored, which for anything that moves is the
   * reset this exists to avoid.
   *
   * @returns whether that actor has that property
   */
  setActorProperty(actorId: string, path: string, value: unknown): boolean {
    const actor = this.actorList.find(candidate => candidate.id === actorId);
    if (!actor) {
      return false;
    }
    for (const trait of actor.traits()) {
      for (const property of Object.values(trait.properties)) {
        if (`${property.ownerId}.${property.id}` === path) {
          actor.set(property, value as never);
          return true;
        }
      }
    }
    return false;
  }

  /** A pristine, comparable snapshot of this world's structure and values. */
  snapshot(): WorldSnapshot {
    const rules = this.membership.items();
    const world: Record<string, unknown> = {};
    for (const rule of rules) {
      for (const property of Object.values(rule.properties)) {
        if (property.type === 'actors' || property.type === 'actor') {
          continue; // never snapshotted — see PropertyType
        }
        world[`${property.ownerId}.${property.id}`] = this.get(property);
      }
    }
    // …and the world's own, which belong to no rule. In the snapshot for the
    // reason it exists: the driver patches a running world when only `world`
    // values changed (PLAN §9), and a score left out of this would be a score
    // reset by every edit to the file it lives in.
    for (const property of this.ownProperties) {
      if (property.type === 'actors' || property.type === 'actor') {
        continue;
      }
      world[`${property.ownerId}.${property.id}`] = this.get(property);
    }
    const actors: Record<string, Record<string, unknown>> = {};
    const actorTraits: Record<string, string[]> = {};
    for (const actor of this.actorList) {
      const values: Record<string, unknown> = {};
      for (const trait of actor.traits()) {
        for (const property of Object.values(trait.properties)) {
          if (property.type === 'actors' || property.type === 'actor') {
            // An actor holds the world and the world holds its actors, so a
            // baseline containing one could not be stringified — and a set of
            // actors worked out this tick is scratch, not state a rebuild
            // should carry (specs/COLLISION.md).
            continue;
          }
          values[`${property.ownerId}.${property.id}`] = actor.get(property);
        }
      }
      actors[actor.id] = values;
      actorTraits[actor.id] = actor.traits().map(trait => trait.id);
    }
    return {
      ruleIds: rules.map(rule => rule.id).sort(),
      ruleCode: Object.fromEntries(
        rules.map(rule => [rule.id, ruleContentHash(rule)]),
      ),
      actorIds: this.actorList.map(actor => actor.id),
      cameras: this.cameraList.map(camera => camera.id),
      cameraPositions: Object.fromEntries(
        this.cameraList.map(camera => [
          camera.id,
          {x: camera.position.x, y: camera.position.y},
        ]),
      ),
      layers: this.worldSpace.layers.map(layer => layer.id),
      layerMotion: Object.fromEntries(
        this.worldSpace.layers.map(layer => [
          layer.id,
          {depth: layer.depth, order: layer.order},
        ]),
      ),
      // By actor id so the list is stable, but NOT sorted within an actor:
      // handlers for one event run in registration order, so a reorder is a
      // real change and should read as one.
      actorTraits,
      handlerIds: [...this.actorList]
        .sort((left, right) => (left.id < right.id ? -1 : 1))
        .flatMap(actor => actor.handlerIds().map(id => `${actor.id}:${id}`)),
      // Sorted, like the id lists: the snapshot is compared by stringifying it,
      // so a stable order is what keeps an unchanged world comparing equal.
      // World effects sit in the same list as the actors'. They are keyed by
      // path and hashed by content just the same, and nothing downstream needs
      // to tell a viewport effect from an actor's — the reconciler only asks
      // whether the set changed.
      effectIds: this.effectSlots()
        .map(([owner, effect]) => effectSlotId(owner, effect))
        .sort(),
      effectValues: Object.fromEntries(
        this.effectSlots().map(([owner, effect]) => [
          effectSlotId(owner, effect),
          effect.values,
        ]),
      ),
      // By path, so the same effect on ten actors is hashed once — and so a
      // patch can find every spec that needs the new document.
      effectDocs: Object.fromEntries(
        this.allEffects().map(effect => [
          effect.path,
          effectContentHash(effect),
        ]),
      ),
      // Per layer, in stack order, plus the world's one color. Values, not
      // structure: changing the sky patches the running game.
      backdrops: this.worldSpace.layers.map(layer =>
        slotValues(layer.id, layer.background),
      ),
      screenBackdrop: slotValues(
        DEFAULT_LAYER_ID,
        this.layerList[0].background,
      ),
      clearColor: this.worldSpace.clearColor
        ? ([...this.worldSpace.clearColor] as Rgba)
        : undefined,
      screenColor: [...this.clearColor] as Rgba,
      screenSize: {x: this.view.x, y: this.view.y},
      // The track, and not the one-shots: what is playing is state a patch can
      // set, what already played is a moment (specs/SOUND.md).
      ...(this.track === undefined ? {} : {music: this.track}),
      world,
      actors,
    };
  }
}

/**
 * A value as something `===` can compare, so a vector or a list set to an
 * equal one is no change and one changed in place is.
 */
function changeKey(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return `[${value.map(item => String(changeKey(item))).join('\u0001')}]`;
  }
  const held = value as {x?: unknown; y?: unknown; id?: unknown};
  if (typeof held.x === 'number' && typeof held.y === 'number') {
    return `${held.x},${held.y}`;
  }
  return typeof held.id === 'string' ? `#${held.id}` : value;
}
