// A layer: a group of actors drawn together, and how far from the camera that
// group is (specs/LAYER_DEPTH_PLAN.md).
//
// A layer is NOT a coordinate system of its own and NOT a camera. Its `depth`
// changes only the drawing: a layer at depth 2 is drawn half size about the
// middle of the view and moves half as far as the camera does, because a
// plane twice as far away both shrinks and slows by the same factor. Positions,
// speeds and collisions are the same at every depth.
//
// What must ignore the camera altogether, a HUD, is on a screen and not in a
// layer (specs/ONE_WORLD_PLAN.md).

import type {AppliedEffectSpec} from './types';
import {Vector} from './Vector';

/**
 * The layer every actor is in unless something says otherwise.
 *
 * A real layer, not the absence of one. A scene graph with two kinds of actor
 * in it — those in a layer and those in none — would need every query about
 * layers to invent an answer for the second kind, forever.
 */
export const DEFAULT_LAYER_ID = 'main';

/**
 * An image drawn with a layer, behind its actors.
 *
 * This is what a 'backdrop' was. A world used to hold a flat stack of them at
 * a fixed negative depth; they belong to a layer, because a layer is already
 * the thing with a place in the stack and a depth, and a slot that is part of
 * one inherits both for free. There is nothing to name and nothing to order.
 *
 * No color here. There is ONE sky, and it is the world's: a color on any
 * layer but the bottom is behind the layer under it and can never be seen
 * (BACKGROUNDS.md).
 */
export interface LayerSlot {
  /** An image file name, as a frame names one; absent means nothing drawn. */
  sprite?: string;
  /** Effects filtering this image's own pixels — not the whole camera. */
  effects: AppliedEffectSpec[];
  /**
   * Where the image sits, in world pixels — motion the author owns.
   *
   * The other term in `camera position (*) parallax + offset`. A parallax
   * factor ties an image to the camera and to nothing else, so a background on
   * a still camera never moves however the factor is set; drifting clouds, a
   * scrolling starfield and a conveyor texture are all motion with no camera
   * involved, and none of them is expressible as a multiplier. Neither term
   * says what the other says.
   *
   * Written every tick by a drifting layer, so it is a VALUE in the snapshot
   * rather than structure — the line `effectValues` already draws.
   */
  offset: Vector;
  /**
   * Whether the image tiles instead of stretching to fill the surface.
   *
   * Pairs with {@link offset}: a stretched image slid sideways leaves a gap at
   * the edge, a repeating one wraps. Both are legal — stretch plus offset is a
   * mistake worth warning about rather than forbidding — but repeat plus offset
   * is the combination that means something.
   *
   * Stretch is the default, because one sky filling the view is the common case
   * and stretching is right for it.
   */
  repeat: boolean;
}

/** An empty slot: nothing drawn, nothing filtering it, sitting where it is. */
export const emptySlot = (): LayerSlot => ({
  effects: [],
  offset: new Vector(0, 0),
  repeat: false,
});

/** What a layer is asked for when it is declared. */
export interface LayerInit {
  id: string;
  name?: string;
  /** How far from the camera, the default layer being 1; defaults to 1. */
  depth?: number;
  /** How its actors are ordered; `list` unless said. */
  order?: LayerOrder;
}

/**
 * How a layer orders its actors: as they are listed, or with one whose foot is
 * lower in the view in front of one higher up (specs/KART_PLAN.md).
 */
export type LayerOrder = 'list' | 'view';

/** An order a layer can have: `view`, or else `list`. */
export const validOrder = (order: unknown): LayerOrder =>
  order === 'view' ? 'view' : 'list';

/**
 * How far down the view a point is, through a camera turned `rotation`
 * degrees: what a `view` layer orders by.
 */
export const downTheView = (
  point: {x: number; y: number},
  rotation: number,
): number => {
  const turn = (rotation * Math.PI) / 180;
  return point.y * Math.cos(turn) - point.x * Math.sin(turn);
};

/** A layer, as the world holds it. */
export interface Layer {
  readonly id: string;
  readonly name: string;
  /**
   * How far from the camera: drawn at `1 ÷ depth` the size, moving `1 ÷ depth`
   * as far as the camera. Mutable, a value read every frame: a rule may turn it
   * while the game runs without restarting anything.
   */
  depth: number;
  /** How its actors are ordered. */
  order: LayerOrder;
  /** Drawn behind this layer's actors. Mutable: a handler may change it. */
  readonly background: LayerSlot;
  /**
   * Effects filtering everything this layer draws — its actors and both its
   * images, together.
   *
   * Distinct from a slot's effects, which filter one image, and from the
   * world's, which filter the whole screen after every layer is composited.
   * This is the one in between: blur the game and leave the HUD sharp.
   */
  readonly effects: AppliedEffectSpec[];
  // NO FOREGROUND. A layer had a second slot drawn in front of its actors,
  // and it was the background of a layer one further forward by another name:
  // fog over the game is a layer above it with an image (specs/LAYERS_PLAN.md).
}

/**
 * What a SCENE says about one of the World's layers (specs/WORLD_LAYERS_PLAN.md):
 * its background while the scene is loaded, as plain data — a scene is JSON. The
 * layers themselves, their order and their depth, are the World's
 * (`LayerInit`).
 */
export interface SceneLayer {
  id: string;
  background?: SceneSlot;
}

/** A slot's starting values in a scene: the image, how it fills, where it sits. */
export interface SceneSlot {
  sprite?: string;
  repeat?: boolean;
  offset?: {x: number; y: number};
}

const slotFrom = (slot: SceneSlot | undefined): LayerSlot => ({
  ...emptySlot(),
  ...(slot?.sprite ? {sprite: slot.sprite} : {}),
  repeat: slot?.repeat ?? false,
  offset: slot?.offset
    ? new Vector(slot.offset.x, slot.offset.y)
    : new Vector(0, 0),
});

/**
 * The World's layers made fresh for a scene: the ones declared, with the
 * default at the back when they do not place it, then any the scene uses that
 * were not declared, in front; each with the scene's background for it.
 */
export function layersFor(
  declared: readonly LayerInit[],
  scene?: {
    layers?: readonly SceneLayer[];
    actors?: ReadonlyArray<{layer?: string}>;
  },
): Layer[] {
  const listed: LayerInit[] = declared.some(
    layer => layer.id === DEFAULT_LAYER_ID,
  )
    ? [...declared]
    : [{id: DEFAULT_LAYER_ID}, ...declared];
  const known = new Set(listed.map(layer => layer.id));
  const used = [
    ...(scene?.actors ?? []).map(actor => actor.layer),
    ...(scene?.layers ?? []).map(layer => layer.id),
  ];
  for (const id of used) {
    if (typeof id === 'string' && id && !known.has(id)) {
      known.add(id);
      listed.push({id});
    }
  }
  return listed.map(init => ({
    ...makeLayer(init),
    background: slotFrom(
      scene?.layers?.find(held => held.id === init.id)?.background,
    ),
  }));
}

/** A depth that can be drawn: positive and finite, or 1. */
export const validDepth = (depth: unknown): number =>
  typeof depth === 'number' && Number.isFinite(depth) && depth > 0 ? depth : 1;

export function makeLayer(init: LayerInit): Layer {
  return {
    id: init.id,
    name: init.name ?? (init.id === DEFAULT_LAYER_ID ? 'Main' : init.id),
    depth: validDepth(init.depth),
    order: validOrder(init.order),
    effects: [],
    background: emptySlot(),
  };
}
