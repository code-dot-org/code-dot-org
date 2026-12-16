// The `world-lab` public surface — what a learner imports. Inside the sandbox
// the compiler marks `world-lab` external and the preview resolves it to this
// module (see specs/PLAN.md §7). It exposes the builders, the Vector value type,
// the engine's value-object types, and the standard rule library.

// Builders (INTERFACE.md).
export {RuleBuilder} from './builders/RuleBuilder';
export {WorldBuilder, type WorldScene} from './builders/WorldBuilder';
export {SceneLoad} from './core/World';
export {ActorBuilder, FOUNDATION_TRAIT_IDS} from './builders/ActorBuilder';

// Core value type and runtime classes.
export {Vector, type VectorLike} from './core/Vector';
export {
  compose,
  toLocal,
  worldTransformOf,
  type Transform,
} from './core/parenting';
// The scale between rates and positions, reachable from blocks as `pixels per
// unit` — the rule that converts is authored (rules/stock/motion).
export {PIXELS_PER_UNIT} from './core/units';
export {Trait} from './core/Trait';
export {Actor, type ActorInit} from './core/Actor';
// One actor or several, and what an operation means when it is several
// (specs/ACTOR_LISTS.md). Generated code routes through these.
// Lists of plain values — numbers, words, places (specs/LISTS.md). Generated
// code routes through these the way it routes actor values through the two
// below: what a list operation MEANS is one place rather than in every block.
export {
  addTo,
  addToFront,
  items,
  itemOf,
  lastOf,
  listHas,
  takeFirst,
  without,
} from './core/lists';
export {
  all,
  each,
  anyOf,
  extreme,
  filtered,
  firstOf,
  followed,
  inThisSpace,
  actorsHere,
  firstWhere,
  isSameActor,
  LazyActors,
  one,
  ordered,
  pushed,
  taken,
  type ActorSource,
  type ActorValue,
} from './core/actorValue';
// Said by a learner's generated code before a block that is counted.
export {mine} from './core/learner';
// A value said as words — a list joins with one space (`core/textValue`).
export {text} from './core/textValue';
export {
  World,
  DEFAULT_BACKDROP_COLOR,
  STOP_ALL_SOUNDS,
  type SoundCue,
  type WorldInit,
  type RenderState,
  type BackdropState,
  type DrawingState,
  type WorldSnapshot,
} from './core/World';
// What a drawing routine says (specs/DRAWING.md). The driver reads the
// commands; generated `.actor` code calls the pen.
export {
  TEXT_ANCHORS,
  type DrawCommand,
  type Shadow,
  type Pen,
  type TextAnchor,
} from './core/drawing';
// …and the theme those commands are painted from (specs/STYLES_PLAN.md).
export {
  NO_THEME,
  resolveTheme,
  type ResolvedStyle,
  type ResolvedTheme,
  type StyleSpec,
  type ThemeDocument,
} from './core/theme';
// …and where a PLACEMENT holds on when the window is not the scene's shape
// (specs/ANCHORS_PLAN.md). The scene editor offers the nine; the loader applies
// them.
export {
  ANCHORS,
  anchored,
  anchoredIn,
  anchorPoint,
  isAnchor,
  type Anchor,
} from './core/anchors';
export {Scheduler} from './core/Scheduler';
export {EventQueue} from './core/EventQueue';
export {DependencySet} from './core/traits';

// Value-object shapes.
export type {
  ActionParam,
  AppliedEffectSpec,
  ArgType,
  Property,
  PropertyType,
  WorldAction,
  ActorAction,
  Query,
  WorldQuery,
  GameEvent,
  EventHandler,
  Step,
  StepOrder,
  StepFn,
  Rule,
} from './core/types';

// The standard rule library (Spatial → Motion → Collision → Gravity → Input →
// Animation).
export * from './rules/spatial';
export * from './rules/looks';
export {SceneStartsEvent} from './core/sceneEvents';
export * from './rules/animation';
export * from './rules/boxed';
export * from './rules/carryOver';
export * from './rules/channels';
// …and which theme it is painted out of (specs/STYLES_PLAN.md).
export * from './rules/styled';
export * from './rules/viewport';
// …and a window onto its own children (specs/ONE_WORLD_PLAN.md).
export * from './rules/scrolling';
export {Space, ROOT_SPACE_ID, WORLD_SPACE_ID} from './core/Space';
export type {SceneLayer, SceneSlot} from './core/Layer';

// What the driver is told of a picture, and an animation as keyframes
// (specs/ANIMATION_PLAN.md).
export type {Cell, FrameState} from './core/animationTypes';
export type {Key, Timeline, Track} from './core/keyframes';

// Color conversion for effect parameters: the generated `add effect` call
// wraps whatever a color block produced, so any of them can drive a uniform.
export {rgb, rgba, toHex, toHexAlpha, type Rgb, type Rgba} from './core/color';
export type {EffectKnobValue, EffectPlaceKind} from './core/effectKnobs';
export {
  advanceTween,
  beginTween,
  isTweenable,
  tweenDisplaced,
  tweenValue,
  type Curve,
  type Tweenable,
  type TweenPlan,
  type TweenRun,
  type TweenStep,
} from './core/tween';
