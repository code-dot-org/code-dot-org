// What a scene is, as data.
//
// A scene is a list of placements — an actor type, an instance id, and whatever
// per-instance property overrides that instance carries. The editors read and
// write this shape; the engine reads the same one (`WorldBuilder.loadScene`), and
// a `.scene` file is it, serialized.
//
// Split out of `SceneEditor` when the canvas grew a second caller, a block's
// popup that is gone now; what holds a document today is a `.scene` file's
// editor and a world's, over its main scene (specs/MAIN_SCENE_PLAN.md). Both need
// these types and these accessors; neither should own them.

import type {BlocklySerialization} from '@code-dot-org/blockly';

import type {ActorEffect} from '../actors/actorData';
import type {CameraValue, PlacementCamera} from '../blockly/placementCameras';
import {isLayout, type LayoutNode} from '../engine/core/layout';
import {TILE_SIZE, VIEWPORT_TILES} from '../runtime/viewport';

/** The grid a placement snaps to, in world pixels. */
export const DEFAULT_TILE = TILE_SIZE;

/**
 * How big a scene is, in TILES — the region the editor draws and fits to.
 *
 * Distinct from {@link Tile}, which is how big ONE tile is in world pixels.
 * The two multiply to the scene's extent ({@link extentOf}).
 *
 * A scene used to be exactly the viewport, ten tiles each way, because that was
 * the only size anything had (runtime/viewport). A scene may now be any size the
 * author says — but the GAME still runs at the fixed viewport, so a scene bigger
 * than it has actors the player will not see. That is the editor's business to
 * make visible, not this file's.
 */
export interface SceneSize {
  width: number;
  height: number;
}

/** What a scene is when it does not say — the viewport, as every scene was. */
export const DEFAULT_SCENE_SIZE: SceneSize = {
  width: VIEWPORT_TILES,
  height: VIEWPORT_TILES,
};

/**
 * Bounds on a scene's dimensions, in tiles.
 *
 * One tile is the smallest thing that is still a scene. The upper bound is not a
 * limit anyone should reach — it is there because the grid is drawn a line per
 * tile, and a scene sized from a typo (a pasted `100000`) would hang the canvas
 * rather than look wrong.
 */
export const MIN_SCENE_TILES = 1;
export const MAX_SCENE_TILES = 200;

export interface Tile {
  width: number;
  height: number;
}
export interface Vec {
  x: number;
  y: number;
}
export interface Placement {
  type: string;
  id: string;
  /** Per-instance overrides, keyed by owner (trait) id then property id. */
  properties?: Record<string, Record<string, unknown>>;
  /**
   * What this one placed instance does: a whole workspace serialization, the
   * shape an actor file holds, or nothing (specs/SCENE_FIRST.md, "The file").
   */
  blocks?: WorkspaceState;
  /** The layer it is on, by id; absent, the default (specs/LAYERS_PLAN.md). */
  layer?: string;
  /**
   * The edge it holds on to when the window is not the scene's shape — one of
   * nine named places, or absent for a plain position
   * (specs/ANCHORS_PLAN.md).
   */
  anchor?: string;
  /**
   * A Viewport's camera, set up in the scene editor and nowhere else — data the
   * compiler turns into its set-up (`blockly/placementCameras`).
   */
  camera?: PlacementCamera;
  /**
   * Effects on this one placed instance, as an actor file holds its own
   * (`ActorEffect`): compiled into its code, after its kind's.
   */
  effects?: ActorEffect[];
}

/** The id of the layer every scene has, and an unlayered placement is on. */
export const DEFAULT_LAYER = 'main';

/** One of a layer's two images: which, how it fills, where it sits. */
export interface SceneSlotDoc {
  /** The image's file name in `backgrounds/` — `sky.png`. */
  sprite?: string;
  /** Tiled across the scene rather than stretched over it. */
  repeat?: boolean;
  offset?: Vec;
}

/**
 * A layer as the World states it (specs/WORLD_LAYERS_PLAN.md): one depth,
 * the same in every scene. The id is minted and never changes, so a
 * placement's `layer` survives a rename; the name is the learner's.
 */
export interface WorldLayerDoc {
  id: string;
  name?: string;
  /** How far from the camera (core/Layer); 1 unless said. */
  depth?: number;
  /** `view`: an actor lower in the view is in front (core/Layer). */
  order?: 'view';
}

/** What one scene says about one of the World's layers. */
export interface SceneLayerDoc {
  id: string;
  background?: SceneSlotDoc;
  /** On the layer alone, or with `background` set, on its background alone. */
  effects?: ActorEffect[];
}

/**
 * The World's layers, back to front: the ones it states, with the default at
 * the back when they do not place it, then any a scene uses that it does not
 * state, in front, so that a scene brought in brings its layers.
 */
export function worldLayersOf(
  stated: readonly WorldLayerDoc[] | undefined,
  scenes: readonly SceneDoc[] = [],
): WorldLayerDoc[] {
  const listed = (stated ?? []).filter(
    layer => layer && typeof layer.id === 'string' && layer.id,
  );
  const layers = listed.some(layer => layer.id === DEFAULT_LAYER)
    ? [...listed]
    : [{id: DEFAULT_LAYER}, ...listed];
  const known = new Set(layers.map(layer => layer.id));
  for (const scene of scenes) {
    const used = [
      ...scene.actors.map(layerOfPlacement),
      ...(scene.layers ?? []).map(layer => layer.id),
    ];
    for (const id of used) {
      if (typeof id === 'string' && id && !known.has(id)) {
        known.add(id);
        layers.push({id});
      }
    }
  }
  return layers;
}

/** What a layer is called: its name, or for the default, "Main". */
export const layerName = (layer: WorldLayerDoc): string =>
  layer.name?.trim() || (layer.id === DEFAULT_LAYER ? 'Main' : layer.id);

/** A layer named as a page: "Clouds layer", and "Layer 1" as it is. */
export const layerPageName = (layer: WorldLayerDoc): string => {
  const name = layerName(layer);
  return /\blayer\b/i.test(name) ? name : `${name} layer`;
};

/** The layer a placement is on. */
export const layerOfPlacement = (placement: Placement): string =>
  placement.layer ?? DEFAULT_LAYER;

/** How opaque a layer in front of the edited one is drawn. */
export const FRONT_LAYER_ALPHA = 0.35;
/** How much darker each layer further behind the edited one is drawn… */
export const BACK_LAYER_STEP = 0.75;
/** …down to this. */
export const BACK_LAYER_FLOOR = 0.45;

/**
 * How the editor draws layer `id` while `selected` is edited: those in front
 * faded, those behind darker the further back they are.
 */
export function layerShade(
  layers: readonly WorldLayerDoc[],
  selected: string,
  id: string,
): {alpha: number; brightness: number} {
  const at = layers.findIndex(layer => layer.id === selected);
  const here = layers.findIndex(layer => layer.id === id);
  if (at < 0 || here < 0 || here === at) {
    return {alpha: 1, brightness: 1};
  }
  return here > at
    ? {alpha: FRONT_LAYER_ALPHA, brightness: 1}
    : {
        alpha: 1,
        brightness: Math.max(BACK_LAYER_FLOOR, BACK_LAYER_STEP ** (at - here)),
      };
}

/** A layer name as names are compared: case and spacing ignored. */
const nameKey = (name: string): string =>
  name.toLowerCase().replace(/\s+/g, '');

/** Whether another layer than `id` would be called `name`. */
export function layerNameTaken(
  layers: readonly WorldLayerDoc[],
  id: string,
  name: string | undefined,
): boolean {
  const wanted = nameKey(layerName({id, name}));
  return layers.some(
    layer => layer.id !== id && nameKey(layerName(layer)) === wanted,
  );
}

/**
 * A new layer in front of the rest, and its id: the lowest `layerN` whose id
 * and name `Layer N` are both free.
 */
export function addWorldLayer(layers: readonly WorldLayerDoc[]): {
  layers: WorldLayerDoc[];
  id: string;
} {
  const taken = new Set(layers.map(layer => layer.id));
  let n = 1;
  while (
    taken.has(`layer${n}`) ||
    layerNameTaken(layers, `layer${n}`, `Layer ${n}`)
  ) {
    n++;
  }
  const id = `layer${n}`;
  return {layers: [...layers, {id, name: `Layer ${n}`}], id};
}

/** The World without a layer; never the default, which an actor with none is on. */
export function removeWorldLayer(
  layers: readonly WorldLayerDoc[],
  id: string,
): WorldLayerDoc[] {
  return id === DEFAULT_LAYER
    ? [...layers]
    : layers.filter(layer => layer.id !== id);
}

/** The World with a layer one place nearer the front (+1) or the back (−1). */
export function moveWorldLayer(
  layers: readonly WorldLayerDoc[],
  id: string,
  by: 1 | -1,
): WorldLayerDoc[] {
  const next = [...layers];
  const at = next.findIndex(layer => layer.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= next.length) {
    return next;
  }
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** The World with one layer's name or depth changed. */
export function withWorldLayer(
  layers: readonly WorldLayerDoc[],
  id: string,
  change: Partial<Omit<WorldLayerDoc, 'id'>>,
): WorldLayerDoc[] {
  return layers.map(layer => {
    if (layer.id !== id) {
      return layer;
    }
    const next = {...layer, ...change};
    if (!next.name?.trim()) {
      delete next.name;
    }
    if (next.depth === 1) {
      delete next.depth;
    }
    if (next.order !== 'view') {
      delete next.order;
    }
    return next;
  });
}

/** What the scene says about a layer; nothing said is an empty one. */
export const sceneLayerOf = (doc: SceneDoc, id: string): SceneLayerDoc =>
  doc.layers?.find(layer => layer.id === id) ?? {id};

/** The scene with what it says about one layer replaced; nothing said is dropped. */
function withSceneLayer(doc: SceneDoc, layer: SceneLayerDoc): SceneDoc {
  const said = layer.background || layer.effects?.length;
  const others = (doc.layers ?? []).filter(held => held.id !== layer.id);
  const layers = said ? [...others, layer] : others;
  const rest = {...doc};
  delete rest.layers;
  return layers.length ? {...rest, layers} : rest;
}

/** The scene with one layer's background changed; an empty one is dropped. */
export function withBackground(
  doc: SceneDoc,
  id: string,
  change: Partial<SceneSlotDoc>,
): SceneDoc {
  const layer = sceneLayerOf(doc, id);
  const next: SceneSlotDoc = {...layer.background, ...change};
  if (!next.sprite) {
    delete next.sprite;
  }
  const empty =
    !next.sprite && !next.repeat && !(next.offset?.x || next.offset?.y);
  const rest = {...layer};
  delete rest.background;
  return withSceneLayer(doc, empty ? rest : {...rest, background: next});
}

/** The scene with one layer's effects replaced; none is said by nothing. */
export function withLayerEffects(
  doc: SceneDoc,
  id: string,
  effects: ActorEffect[],
): SceneDoc {
  const rest = {...sceneLayerOf(doc, id)};
  delete rest.effects;
  return withSceneLayer(doc, effects.length ? {...rest, effects} : rest);
}

/** Whether the scene places anything on a layer or says anything about it. */
export const sceneUsesLayer = (doc: SceneDoc, id: string): boolean =>
  doc.actors.some(actor => actor.layer === id) ||
  (doc.layers ?? []).some(layer => layer.id === id);

/**
 * The scene without a layer the World no longer has: what was on it falls back
 * to the default, and what the scene said about it goes.
 */
export function sceneWithoutLayer(doc: SceneDoc, id: string): SceneDoc {
  if (id === DEFAULT_LAYER || !sceneUsesLayer(doc, id)) {
    return doc;
  }
  const rest = withSceneLayer(doc, {id});
  return {
    ...rest,
    actors: rest.actors.map(actor =>
      actor.layer === id ? withPlacementLayer(actor, DEFAULT_LAYER) : actor,
    ),
  };
}

/** A screen's background changed; one that draws nothing is said by nothing. */
export function withScreenBackground(
  doc: SceneDoc,
  change: Partial<SceneSlotDoc>,
): SceneDoc {
  const next: SceneSlotDoc = {...doc.background, ...change};
  if (!next.sprite) {
    delete next.sprite;
  }
  const empty =
    !next.sprite && !next.repeat && !(next.offset?.x || next.offset?.y);
  const rest = {...doc};
  delete rest.background;
  return empty ? rest : {...rest, background: next};
}

/** A placement on a layer; the default is said by saying nothing. */
export function withPlacementLayer(
  placement: Placement,
  id: string,
): Placement {
  const rest: Placement = {...placement};
  delete rest.layer;
  return id === DEFAULT_LAYER ? rest : {...rest, layer: id};
}

/** A placement's anchor; holding on to nothing is said by saying nothing. */
export function withPlacementAnchor(
  placement: Placement,
  anchor: string,
): Placement {
  const rest: Placement = {...placement};
  delete rest.anchor;
  return anchor ? {...rest, anchor} : rest;
}

/**
 * The placements in the order they are drawn: by their layer's depth, then
 * as the document lists them — what the engine does, since a layer is a
 * container and placement order is draw order within one. On a layer ordered
 * by `view`, the one further down the scene is later; the engine measures at
 * the foot, which the stage does not know.
 */
export function drawOrder(
  doc: SceneDoc,
  layers: readonly WorldLayerDoc[] = worldLayersOf(undefined, [doc]),
): Placement[] {
  const depth = new Map(layers.map((layer, index) => [layer.id, index]));
  const byView = new Set(
    layers.filter(layer => layer.order === 'view').map(layer => layer.id),
  );
  const down = (actor: Placement) =>
    byView.has(layerOfPlacement(actor)) ? (positionOf(actor)?.y ?? 0) : 0;
  return doc.actors
    .map((actor, index) => ({actor, index}))
    .sort(
      (a, b) =>
        (depth.get(layerOfPlacement(a.actor)) ?? 0) -
          (depth.get(layerOfPlacement(b.actor)) ?? 0) ||
        down(a.actor) - down(b.actor) ||
        a.index - b.index,
    )
    .map(({actor}) => actor);
}

/** The four ways to change what a placement is drawn in front of. */
export type DrawMove = 'front' | 'forward' | 'backward' | 'back';

/**
 * How many placements on the same layer that `overlaps` it are drawn before
 * `id` (`below`, so behind it) and after it (`above`, in front of it); none
 * if the scene does not hold it.
 */
export function drawStanding(
  doc: SceneDoc,
  id: string,
  overlaps: (a: Placement, b: Placement) => boolean = () => true,
): {below: number; above: number} | undefined {
  const at = doc.actors.findIndex(actor => actor.id === id);
  if (at < 0) {
    return undefined;
  }
  const self = doc.actors[at];
  const layer = layerOfPlacement(self);
  const peers = doc.actors
    .map((actor, index) => ({actor, index}))
    .filter(
      ({actor, index}) =>
        index !== at &&
        layerOfPlacement(actor) === layer &&
        overlaps(self, actor),
    );
  const below = peers.filter(({index}) => index < at).length;
  return {below, above: peers.length - below};
}

/**
 * Placement `id` moved in the drawing order of its own layer, which is its
 * order in the document (`drawOrder`).
 *
 * Forward and backward step past the nearest placement that `overlaps` it,
 * since stepping past one on the far side of the scene changes nothing that
 * is seen; with none overlapping, they go as far as front and back would.
 * The same document when there is nowhere to go.
 */
export function withPlacementDrawn(
  doc: SceneDoc,
  id: string,
  move: DrawMove,
  overlaps: (a: Placement, b: Placement) => boolean = () => true,
): SceneDoc {
  const at = doc.actors.findIndex(actor => actor.id === id);
  if (at < 0) {
    return doc;
  }
  const self = doc.actors[at];
  const layer = layerOfPlacement(self);
  const peers = doc.actors
    .map((actor, index) => ({actor, index}))
    .filter(
      ({actor, index}) => index !== at && layerOfPlacement(actor) === layer,
    );
  const ahead = peers.filter(({index}) => index > at);
  const behind = peers.filter(({index}) => index < at);
  const near = (list: typeof peers) =>
    list.find(({actor}) => overlaps(self, actor))?.index;
  // Where in the document it goes, as the index it is put after or before.
  let after: number | undefined;
  let before: number | undefined;
  if (move === 'front' || move === 'forward') {
    if (!ahead.length) {
      return doc;
    }
    const last = ahead[ahead.length - 1].index;
    after = move === 'front' ? last : (near(ahead) ?? last);
  } else {
    if (!behind.length) {
      return doc;
    }
    const first = behind[0].index;
    before = move === 'back' ? first : (near([...behind].reverse()) ?? first);
  }
  const rest = doc.actors.filter((_, index) => index !== at);
  const target = after ?? before!;
  const into =
    (target > at ? target - 1 : target) + (after !== undefined ? 1 : 0);
  return {
    ...doc,
    actors: [...rest.slice(0, into), self, ...rest.slice(into)],
  };
}

/** A Blockly workspace as serialized — `{blocks: {blocks: […]}, …}`. */
export type WorkspaceState = BlocklySerialization;

/** Whether a stored workspace holds anything at all. */
export const hasScript = (state: WorkspaceState | undefined): boolean =>
  Boolean(state?.blocks?.blocks?.length);

/**
 * The document with every `the ⟨from⟩` renamed to `the ⟨to⟩`, in every
 * placement's workspace and the scene's own.
 *
 * A rename in the inspector would otherwise leave the blocks that name the
 * placement pointing at a name no entry has (specs/SCENE_FIRST.md, "Two
 * edges"). The walk is over the serialization as data — a `world_placement`
 * block is `{type, fields: {NAME}}` wherever it sits — so it needs no
 * workspace. Untouched objects are returned as they were, so a scene with no
 * such block is the same scene.
 */
export function renamePlacementReferences(
  doc: SceneDoc,
  from: string,
  to: string,
): SceneDoc {
  const rename = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map(rename);
    }
    if (!value || typeof value !== 'object') {
      return value;
    }
    const record = value as Record<string, unknown>;
    const fields = record.fields as Record<string, unknown> | undefined;
    const renamed: Record<string, unknown> = {};
    for (const [key, held] of Object.entries(record)) {
      renamed[key] = rename(held);
    }
    if (record.type === 'world_placement' && fields?.NAME === from) {
      renamed.fields = {...fields, NAME: to};
    }
    return renamed;
  };
  return {
    ...doc,
    ...(doc.blocks ? {blocks: rename(doc.blocks) as WorkspaceState} : {}),
    actors: doc.actors.map(actor =>
      actor.blocks
        ? {...actor, blocks: rename(actor.blocks) as WorkspaceState}
        : actor,
    ),
  };
}

/**
 * The document with the `the ⟨placement⟩` block `blockId` naming `id`, in
 * whichever of its workspaces holds it: a placement picked on the stage for
 * the code (`blockly/placementPick`).
 */
export function withPlacementPicked(
  doc: SceneDoc,
  blockId: string,
  id: string,
): SceneDoc {
  const pick = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map(pick);
    }
    if (!value || typeof value !== 'object') {
      return value;
    }
    const record = value as Record<string, unknown>;
    const picked: Record<string, unknown> = {};
    for (const [key, held] of Object.entries(record)) {
      picked[key] = pick(held);
    }
    if (record.type === 'world_placement' && record.id === blockId) {
      picked.fields = {...(record.fields as object), NAME: id};
    }
    return picked;
  };
  return {
    ...doc,
    ...(doc.blocks ? {blocks: pick(doc.blocks) as WorkspaceState} : {}),
    actors: doc.actors.map(actor =>
      actor.blocks
        ? {...actor, blocks: pick(actor.blocks) as WorkspaceState}
        : actor,
    ),
  };
}

/** The scene without the placement `id`. */
export function withoutPlacement(doc: SceneDoc, id: string): SceneDoc {
  return {...doc, actors: doc.actors.filter(a => a.id !== id)};
}
/** An actor's resolved transform, with engine defaults (scale 1, rotation 0). */
export interface Transform {
  pos: Vec;
  scale: Vec;
  rotation: number;
  /** Vertical skew in degrees — a shear about the actor's center (0 = none). */
  skew: number;
}
export interface SceneDoc {
  type: 'scene';
  /** Its place among the project's scenes (`sceneOrder`). */
  order?: number;
  /** How many tiles across and down (see {@link SceneSize}). */
  size: SceneSize;
  tile: Tile;
  actors: Placement[];
  /**
   * The page's own effects (`ActorEffect` rows): on the world while a scene is
   * loaded, on the whole screen for a screen.
   */
  effects?: ActorEffect[];
  /**
   * The theme everything this scene places is painted out of, by module path.
   *
   * THE MIDDLE OF THREE. A drawing names a class and never a file; which file
   * cascades — the world sets the base, this overrides it for the scene, and a
   * placement overrides that (specs/STYLES_PLAN.md). Absent takes the
   * world's, which is every scene written before this.
   */
  theme?: string;
  /**
   * The color behind the scene's placements, as `#rrggbb` or `#rrggbbaa`.
   * Loaded into the World it is the sky every Viewport showing it paints;
   * shown as a screen, it is that screen's (`WorldScene.backgroundColor`).
   * Absent, what is under the scene shows through.
   */
  backgroundColor?: string;
  /**
   * The scene's own workspace: its `define scene` root, and the two scene hats.
   * Optional because a scene written before the root existed has none
   * (specs/SCENE_EVENTS_PLAN.md).
   */
  blocks?: WorkspaceState;
  /**
   * What the scene says about the World's layers, in no order: each one's
   * background and effects while the scene is loaded (WORLD_LAYERS_PLAN.md).
   */
  layers?: SceneLayerDoc[];
  /** A screen's background: a screen is flat and has no layers. */
  background?: SceneSlotDoc;
  /**
   * The grid layout its placements dock into (`engine/core/layout`,
   * specs/DOCKING_PLAN.md). A Screen's; absent, everything floats.
   */
  layout?: LayoutNode;
  // NO CAMERA ON A SCENE. A scene is data: it says where things are and nothing
  // about how the view onto it behaves. A Viewport decides that, on its
  // placement (specs/SPACE_CAMERAS_PLAN.md) — which is the same argument that
  // took a scene's own events off it (specs/SCENE_EVENTS_PLAN.md), since a
  // hundred level scenes should no more each configure a camera than each mint
  // a `complete`.
}
/** The camera: screen_px = world * scale + offset (offset in CSS pixels). */
export interface View {
  scale: number;
  x: number;
  y: number;
}
export interface Size {
  w: number;
  h: number;
}

/**
 * A tile count that can be drawn: a whole number within the bounds.
 *
 * Applied on the way IN rather than trusted, because the value has been through
 * a text file — a hand-edited `.scene`, a half-typed number in the editor's own
 * field. `NaN` reaches this from `Number('')`, and `NaN` tiles is a grid loop
 * that never terminates.
 */
export const clampTiles = (value: unknown): number | undefined => {
  // Ahead of `Number`, which answers 0 for all three of these — so a field the
  // author has just cleared to type into would read as a size, and the scene
  // would collapse to one tile between two keystrokes.
  if (value === null || (typeof value === 'string' && value.trim() === '')) {
    return undefined;
  }
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) {
    return undefined;
  }
  return Math.max(MIN_SCENE_TILES, Math.min(MAX_SCENE_TILES, n));
};

export function parseScene(contents: string): SceneDoc {
  if (!contents.trim()) {
    return sceneFromRaw({});
  }
  try {
    return sceneFromRaw(JSON.parse(contents) as Partial<SceneDoc>);
  } catch {
    return sceneFromRaw({});
  }
}

/** A scene from whatever was stored, with defaults for what was not. */
export function sceneFromRaw(raw: Partial<SceneDoc>): SceneDoc {
  return {
    type: 'scene',
    // A scene written before scenes had a size is the size every scene was.
    size: {
      width: clampTiles(raw.size?.width) ?? DEFAULT_SCENE_SIZE.width,
      height: clampTiles(raw.size?.height) ?? DEFAULT_SCENE_SIZE.height,
    },
    tile: {
      width: raw.tile?.width ?? DEFAULT_TILE,
      height: raw.tile?.height ?? DEFAULT_TILE,
    },
    actors: Array.isArray(raw.actors) ? raw.actors : [],
    ...(typeof raw.order === 'number' ? {order: raw.order} : {}),
    ...(raw.blocks ? {blocks: raw.blocks} : {}),
    ...(Array.isArray(raw.layers) && raw.layers.length
      ? {
          layers: raw.layers.filter(
            layer => layer && typeof layer.id === 'string',
          ),
        }
      : {}),
    // …and the facts about the scene as a whole, which were left behind here
    // once: the editor read a scene without them, and its next save wrote the
    // scene back without them, so a theme went back to the world's.
    ...(isLayout(raw.layout) ? {layout: raw.layout} : {}),
    ...(typeof raw.theme === 'string' && raw.theme ? {theme: raw.theme} : {}),
    ...(typeof raw.backgroundColor === 'string' && raw.backgroundColor
      ? {backgroundColor: raw.backgroundColor}
      : {}),
    // The page's own effects, read back or the inspector shows none while
    // the game still plays them, and the next save drops them.
    ...(Array.isArray(raw.effects) && raw.effects.length
      ? {effects: raw.effects}
      : {}),
  };
}

/** A scene's extent in world pixels — its tile counts times its tile size. */
export const extentOf = (scene: SceneDoc): Size => ({
  w: scene.size.width * scene.tile.width,
  h: scene.size.height * scene.tile.height,
});

// Overrides arrive as `unknown` (the generic property bag); coerce to what the
// canvas needs, falling back when a value is absent or malformed.
export const asVec = (v: unknown): Vec | undefined =>
  v && typeof (v as Vec).x === 'number' && typeof (v as Vec).y === 'number'
    ? {x: (v as Vec).x, y: (v as Vec).y}
    : undefined;
export const asNum = (v: unknown): number | undefined =>
  typeof v === 'number' ? v : undefined;

/** Read a placement's override for `owner.prop` (undefined if unset). */
export const propValue = (
  actor: Placement,
  ownerId: string,
  propId: string,
): unknown => actor.properties?.[ownerId]?.[propId];

export const positionOf = (actor: Placement): Vec | undefined =>
  asVec(propValue(actor, 'positional', 'position'));

/**
 * Resolve an actor's transform, filling the defaults.
 *
 * THE KIND'S SCALE IS A DEFAULT, not one. A placement stores only what it
 * OVERRIDES, so an actor whose file says `set scale of this to x 1 y 2` has
 * nothing under `positional.scale` here — and filling in one, which is what
 * this did, drew every such actor as though it had never been scaled. It is
 * the engine's default for an actor that sets none, not for one that sets its
 * own (`engine/core/World.scaleOf`).
 *
 * An override still wins outright, because that is what it does in the game:
 * setting the property replaces the value rather than multiplying it.
 */
export const transformOf = (actor: Placement, kindScale?: Vec): Transform => ({
  pos: asVec(propValue(actor, 'positional', 'position')) ?? {x: 0, y: 0},
  scale: asVec(propValue(actor, 'positional', 'scale')) ??
    kindScale ?? {x: 1, y: 1},
  rotation: asNum(propValue(actor, 'positional', 'rotation')) ?? 0,
  skew: asNum(propValue(actor, 'positional', 'skew')) ?? 0,
});

// ── Parenting (specs/PARENTING.md) ──────────────────────────────────────────
//
// A placement's stored `position`, `rotation` and `scale` are in its PARENT'S
// frame when it has one — the same slot the engine keeps local values in —
// and its place on the canvas is worked out through the chain of parents,
// exactly as the engine works out the world position. So dragging a parent
// moves its children, because nothing about the children changed; and a child
// dragged is stored back in its parent's frame.

/** The id of the placement this one is carried by, if any. */
export const parentIdOf = (actor: Placement): string | undefined => {
  const value = propValue(actor, 'positional', 'parent');
  return typeof value === 'string' && value !== '' ? value : undefined;
};

/** The placement that carries `actor`, where the scene holds it. */
export const parentOf = (
  actor: Placement,
  actors: readonly Placement[],
): Placement | undefined => {
  const id = parentIdOf(actor);
  return id ? actors.find(other => other.id === id) : undefined;
};

const DEG = Math.PI / 180;

/** A component-wise division that answers 0 where the parent's scale is 0. */
const unscale = (v: Vec, by: Vec): Vec => ({
  x: by.x === 0 ? 0 : v.x / by.x,
  y: by.y === 0 ? 0 : v.y / by.y,
});

/**
 * A child's world transform from its parent's and its local one — the
 * engine's `compose` (`core/parenting`), over the editor's own shapes.
 * Skew is the child's own and is not composed.
 */
export const composeTransforms = (
  parent: Transform,
  local: Transform,
): Transform => {
  const scaled = {
    x: local.pos.x * parent.scale.x,
    y: local.pos.y * parent.scale.y,
  };
  const cos = Math.cos(parent.rotation * DEG);
  const sin = Math.sin(parent.rotation * DEG);
  return {
    pos: {
      x: parent.pos.x + scaled.x * cos - scaled.y * sin,
      y: parent.pos.y + scaled.x * sin + scaled.y * cos,
    },
    scale: {
      x: parent.scale.x * local.scale.x,
      y: parent.scale.y * local.scale.y,
    },
    rotation: parent.rotation + local.rotation,
    skew: local.skew,
  };
};

/** The local position that puts a child at `world` under `parent`. */
export const toLocalPosition = (world: Vec, parent: Transform): Vec => {
  const dx = world.x - parent.pos.x;
  const dy = world.y - parent.pos.y;
  const cos = Math.cos(-parent.rotation * DEG);
  const sin = Math.sin(-parent.rotation * DEG);
  return unscale(
    {x: dx * cos - dy * sin, y: dx * sin + dy * cos},
    parent.scale,
  );
};

/**
 * Where a placement is on the canvas: its own transform composed onto its
 * parent's, all the way up. A root's is its own; a parent the scene does not
 * hold, or a cycle, ends the chain where it is rather than nowhere.
 */
export function worldTransformOf(
  actor: Placement,
  actors: readonly Placement[],
  scales?: Record<string, Vec>,
  seen: ReadonlySet<string> = new Set(),
): Transform {
  const local = transformOf(actor, scales?.[actor.type]);
  const parentId = parentIdOf(actor);
  if (!parentId || seen.has(actor.id)) {
    return local;
  }
  const parent = actors.find(other => other.id === parentId);
  if (!parent) {
    return local;
  }
  return composeTransforms(
    worldTransformOf(parent, actors, scales, new Set([...seen, actor.id])),
    local,
  );
}

/** Whether `candidate` is `actor` or is carried, at any depth, by it. */
export const isCarriedBy = (
  candidate: Placement,
  actor: Placement,
  actors: readonly Placement[],
): boolean => {
  const seen = new Set<string>();
  for (
    let at: Placement | undefined = candidate;
    at && !seen.has(at.id);
    at = parentOf(at, actors)
  ) {
    if (at.id === actor.id) {
      return true;
    }
    seen.add(at.id);
  }
  return false;
};

/**
 * A copy of `actor` carried by `parentId` (or by nobody), KEEPING ITS PLACE
 * ON THE CANVAS: the stored position, rotation and scale are rewritten in
 * the new parent's frame from where the actor already is, which is what the
 * engine's `set parent` does and what somebody dragging a button onto a
 * panel meant. A cycle changes nothing.
 */
export function withParent(
  actor: Placement,
  parentId: string | undefined,
  actors: readonly Placement[],
  scales?: Record<string, Vec>,
): Placement {
  const parent = parentId
    ? actors.find(other => other.id === parentId)
    : undefined;
  if (parentId && (!parent || isCarriedBy(parent, actor, actors))) {
    return actor;
  }
  const world = worldTransformOf(actor, actors, scales);
  const frame = parent
    ? worldTransformOf(parent, actors, scales)
    : {pos: {x: 0, y: 0}, scale: {x: 1, y: 1}, rotation: 0, skew: 0};
  const local: Transform = {
    pos: toLocalPosition(world.pos, frame),
    rotation: world.rotation - frame.rotation,
    scale: unscale(world.scale, frame.scale),
    skew: world.skew,
  };
  let next = withProperty(actor, 'positional', 'parent', parent?.id ?? '');
  next = withProperty(next, 'positional', 'position', local.pos);
  // Rotation and scale are written only where they say something: a
  // placement stores what it overrides, and a child of an unturned,
  // unscaled parent overrides neither more than it did.
  const stored = (id: string) =>
    propValue(actor, 'positional', id) !== undefined;
  if (stored('rotation') || local.rotation !== 0) {
    next = withProperty(next, 'positional', 'rotation', local.rotation);
  }
  if (stored('scale') || local.scale.x !== 1 || local.scale.y !== 1) {
    next = withProperty(next, 'positional', 'scale', local.scale);
  }
  return next;
}

/** A copy of `actor` with `owner.prop` set to `value`. */
export const withProperty = (
  actor: Placement,
  ownerId: string,
  propId: string,
  value: unknown,
): Placement => ({
  ...actor,
  properties: {
    ...actor.properties,
    [ownerId]: {...actor.properties?.[ownerId], [propId]: value},
  },
});

/**
 * The placements an actor-typed property may be pointed at.
 *
 * A scene is JSON and JSON holds no actors, so what a placement stores is
 * another placement's ID, resolved by `WorldBuilder.loadScene` once every entry
 * exists. This is the list the inspector offers, and it is the one thing the
 * sandbox cannot supply: it introspects actor KINDS, and which of them a
 * particular scene holds is the editor's to know.
 *
 * ITSELF EXCLUDED. An actor pointed at itself is a thing a learner could pick
 * and nothing sensible would come of it — a health bar showing its own health,
 * a rider attached to where it already is.
 *
 * An entry with no id is left out because there would be nothing to store: a
 * reference is a name, and an anonymous placement has none.
 */
export const placementChoices = (
  actors: readonly Placement[],
  selfId: string | undefined,
): Array<{value: string; text: string}> =>
  actors
    .filter(actor => actor.id && actor.id !== selfId)
    .map(actor => ({value: actor.id as string, text: actor.id as string}));

/** One placement pointing at another, and the property that says so. */
export interface PlacementLink {
  /** The property's label, drawn beside the line. */
  name: string;
  /** The entry id it names. */
  targetId: string;
}

/**
 * Which placements the selected one points at, and what it calls each.
 *
 * A reference is invisible in a scene: the value is a string in a panel, and the
 * actor it names is somewhere else on a canvas that may be scrolled away from
 * it. So the canvas draws them — and this is the part with a decision in it,
 * kept out of the drawing so it can be checked.
 *
 * The SCHEMA is what says which properties are references, because the scene
 * itself cannot: a placement's value is a string either way, and `"Hero"` is a
 * name to resolve or a word to display depending on a type the scene does not
 * record.
 *
 * A reference to nothing is left out rather than drawn as a stub. The scene
 * keeps it — a placement may name one that has since been deleted, and
 * `loadScene` leaves such a property unset rather than failing — but there is
 * nothing on the canvas to draw a line to.
 */
/**
 * The ids a set-valued reference names, in the order the scene lists them.
 *
 * A placement's value is whatever JSON held, so this is also the guard: a
 * property that has never been set holds nothing, and a set that holds nothing
 * is empty rather than broken.
 */
export const chosenActors = (
  actor: Placement,
  ownerId: string,
  propId: string,
): string[] => {
  const value = propValue(actor, ownerId, propId);
  return Array.isArray(value) ? (value as string[]) : [];
};

/**
 * What a reference becomes when a placement is picked for it.
 *
 * THE ONE DECISION IN PICKING, and the only place the difference between the
 * two shapes lives: a set is added to, a single reference is replaced. Kept
 * out of the click handler for the reason `linksFrom` is kept out of the
 * drawing — it is a rule, and a rule can be checked.
 *
 * Naming the same actor twice adds nothing. A set holds a thing or it does
 * not, and a list with it in twice would draw two outlines on one actor and
 * offer two Removes that do different things.
 */
export const withPicked = (
  current: unknown,
  pickedId: string,
  isSet: boolean,
): string | string[] => {
  if (!isSet) {
    return pickedId;
  }
  const already = Array.isArray(current) ? (current as string[]) : [];
  return already.includes(pickedId) ? already : [...already, pickedId];
};

export const linksFrom = (
  actor: Placement,
  schema: ReadonlyArray<{
    props: ReadonlyArray<{
      ownerId: string;
      propId: string;
      name: string;
      type: string;
    }>;
  }>,
  actors: readonly Placement[],
): PlacementLink[] =>
  schema
    .flatMap(group => group.props)
    .filter(prop => prop.type === 'actor' || prop.type === 'actors')
    // A child's parent is shown by where the child sits — drawn through the
    // parent, moved with it — and a line to it on top of that says the same
    // thing twice (specs/PARENTING.md). Every other reference is invisible
    // without its line.
    .filter(
      prop => !(prop.ownerId === 'positional' && prop.propId === 'parent'),
    )
    .flatMap(prop => {
      const value = propValue(actor, prop.ownerId, prop.propId);
      // A SET is the same thing several times over, and drawing every one of
      // them is what makes such a property readable at all: "going to" holding
      // three names says nothing until the three are outlined on the canvas.
      const ids = Array.isArray(value) ? value : [value];
      return ids.flatMap(targetId =>
        typeof targetId === 'string' &&
        targetId !== '' &&
        actors.some(other => other.id === targetId)
          ? [{name: prop.name, targetId}]
          : [],
      );
    });

/**
 * A placement with a section added to its own workspace: an event's hat, at
 * the TOP of its column (specs/LAZY_WORKSPACE_PLAN.md, "Adding a section").
 *
 * First, so it is in view the moment the placement's code opens, with
 * nothing to scroll to: above everything the workspace already holds, which
 * is what the editor's layout reads a saved workspace's order off. What the
 * hat's sockets hold (`this actor` in a placement's own script) is the
 * block's to fill as it is built.
 */
export function withEventHandler(actor: Placement, type: string): Placement {
  const held = actor.blocks?.blocks?.blocks ?? [];
  const highest = held.reduce(
    (least, block) =>
      Math.min(least, typeof block.y === 'number' ? block.y : 0),
    0,
  );
  return {
    ...actor,
    blocks: {
      ...actor.blocks,
      blocks: {
        ...actor.blocks?.blocks,
        blocks: [{type, x: 20, y: highest - 1000}, ...held],
      },
    },
  };
}

// ── A Viewport's camera (`blockly/placementCameras`) ─────────────────────

/** The scene with one placement changed by `change`. */
const withPlacement = (
  doc: SceneDoc,
  id: string,
  change: (actor: Placement) => Placement,
): SceneDoc => ({
  ...doc,
  actors: doc.actors.map(actor => (actor.id === id ? change(actor) : actor)),
});

/** The scene's or screen's own effects, none said by saying nothing. */
export const withSceneEffects = (
  doc: SceneDoc,
  effects: ActorEffect[],
): SceneDoc => {
  const {effects: _was, ...rest} = doc;
  void _was;
  return effects.length ? {...rest, effects} : rest;
};

/** The scene with a placement's effects, none said by saying nothing. */
export const withPlacementEffects = (
  doc: SceneDoc,
  actorId: string,
  effects: ActorEffect[],
): SceneDoc =>
  withPlacement(doc, actorId, actor => {
    const {effects: _was, ...rest} = actor;
    void _was;
    return effects.length ? {...rest, effects} : rest;
  });

/** The scene with a Viewport's camera changed by `change`, made if it has none. */
const withCamera = (
  doc: SceneDoc,
  actorId: string,
  change: (camera: PlacementCamera) => PlacementCamera,
): SceneDoc =>
  withPlacement(doc, actorId, actor => ({
    ...actor,
    camera: change(actor.camera ?? {traits: [], values: []}),
  }));

/** The scene with a Viewport's camera at a zoom; 1 is said by saying none. */
export const withPlacementCameraZoom = (
  doc: SceneDoc,
  actorId: string,
  zoom: number,
): SceneDoc =>
  withCamera(doc, actorId, camera => {
    const next: PlacementCamera = {...camera, zoom};
    if (zoom === 1) {
      delete next.zoom;
    }
    return next;
  });

/** The scene with a Viewport's camera turned; 0 is said by saying none. */
export const withPlacementCameraRotation = (
  doc: SceneDoc,
  actorId: string,
  rotation: number,
): SceneDoc =>
  withCamera(doc, actorId, camera => {
    const next: PlacementCamera = {...camera, rotation};
    if (rotation === 0) {
      delete next.rotation;
    }
    return next;
  });

/** The scene with a Viewport's camera electing a trait, or no longer. */
export const withPlacementCameraTrait = (
  doc: SceneDoc,
  actorId: string,
  trait: string,
  elected: boolean,
): SceneDoc =>
  withCamera(doc, actorId, camera => ({
    ...camera,
    traits: elected
      ? [...camera.traits.filter(each => each !== trait), trait]
      : camera.traits.filter(each => each !== trait),
  }));

/**
 * The scene with a Viewport's camera setting one property; an empty actor
 * value takes it away, which leaves the camera following nobody.
 */
export const withPlacementCameraValue = (
  doc: SceneDoc,
  actorId: string,
  value: CameraValue,
): SceneDoc =>
  withCamera(doc, actorId, camera => ({
    ...camera,
    values: [
      ...camera.values.filter(each => each.setter !== value.setter),
      ...(value.type === 'actor' && !value.value ? [] : [value]),
    ],
  }));
