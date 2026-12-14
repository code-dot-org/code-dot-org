// Where a layer and its backdrop image go, given where the camera looks.
//
// Split out of the Phaser binding because it is arithmetic and nothing else,
// and because its parts have to agree: a layer's container is scaled and
// shifted for its depth, and a slot inside one is placed in the layer's own
// coordinates so that it covers the view through that transform.
//
// A layer at depth `d` draws its point `p` at
//
//     middle of the view + (p − look) ÷ d
//
// where `look` is the point the camera shows at the middle of the view
// (core/Camera). So the container is scaled by `1 ÷ d` about `look`, and a
// layer's coordinates are the world's at every depth (specs/LAYER_DEPTH_PLAN.md).

/** A displacement or a size, in pixels. */
export interface Shift {
  x: number;
  y: number;
}

/** What the driver needs to know about a layer to place it. */
export interface LayerMotion {
  depth: number;
}

/** How a layer's container is drawn: its scale, and where its origin goes. */
export interface LayerTransform {
  scale: number;
  position: Shift;
}

/**
 * The container's transform for a layer at its depth.
 *
 * `pan` is the part of the camera's travel the camera does not apply itself:
 * the whole of it for the screen's containers, whose camera never moves, and
 * none for a space's, whose camera scrolls. A layer that is not there does not
 * move.
 */
export const layerTransform = (
  layer: LayerMotion | undefined,
  look: Shift,
  pan: Shift,
): LayerTransform => {
  if (!layer) {
    return {scale: 1, position: {x: 0, y: 0}};
  }
  const scale = 1 / layer.depth;
  return {
    scale,
    position: {
      x: look.x * (1 - scale) - pan.x,
      y: look.y * (1 - scale) - pan.y,
    },
  };
};

/**
 * Where a TILED slot's sprite sits in its layer, how big it is, and where its
 * texture is scrolled to.
 *
 * A tiled slot is one view of a surface with no edge: the sprite stays over the
 * view, which in the layer's coordinates is `depth` views wide about `look`,
 * and the texture scrolls under it, so the picture is where riding along with
 * the layer would have put it. The author's `slide background` offset is
 * negated, so raising it moves the picture the way raising a position moves an
 * actor.
 */
export const tiledPlacement = (
  layer: LayerMotion | undefined,
  look: Shift,
  offset: Shift,
  /** How much of the world is on screen — `World.viewSize`, in pixels. */
  view: Shift,
): {position: Shift; size: Shift; tile: Shift} => {
  if (!layer) {
    return {
      position: {x: view.x / 2, y: view.y / 2},
      size: {x: view.x, y: view.y},
      tile: {x: -offset.x, y: -offset.y},
    };
  }
  const size = {x: view.x * layer.depth, y: view.y * layer.depth};
  return {
    position: {x: look.x, y: look.y},
    size,
    tile: {
      x: look.x - size.x / 2 - offset.x,
      y: look.y - size.y / 2 - offset.y,
    },
  };
};

/**
 * How far the camera can travel, per axis — the scene less one viewport.
 *
 * Zero for a world no bigger than its window, which is a world with no scene.
 */
const panRange = (sceneSize: Shift, view: Shift): Shift => ({
  x: Math.max(0, sceneSize.x - view.x),
  y: Math.max(0, sceneSize.y - view.y),
});

/**
 * Where a STRETCHED slot's image sits in its layer, and how big it is drawn.
 *
 * The smallest picture that covers the view from every camera position over
 * the scene. The camera's middle runs from half a view to half a view plus the
 * pan range, and at depth `d` the view takes in `d` views of the layer about
 * it, so:
 *
 *     size     = range + d × view
 *     position = (view + range) ÷ 2
 *
 * At depth 1 that is the scene, centred on it: the sky belongs to the level, not
 * to the window onto it. A slot on a layer that is not there is one view at
 * the view's middle. The author's offset moves it bodily, gap and all, which
 * is what an offset on a stretched slot means.
 */
/**
 * The size at which a picture covers a box with its shape kept: scaled the
 * same both ways until neither side falls short, so the longer one runs
 * past the box and is cut off there.
 */
export const coverSize = (box: Shift, picture: Shift): Shift => {
  if (!(picture.x > 0 && picture.y > 0)) {
    return {x: box.x, y: box.y};
  }
  const scale = Math.max(box.x / picture.x, box.y / picture.y);
  return {x: picture.x * scale, y: picture.y * scale};
};

export const stretchedPlacement = (
  layer: LayerMotion | undefined,
  offset: Shift,
  sceneSize: Shift,
  /** How much of the world is on screen — `World.viewSize`, in pixels. */
  view: Shift,
): {position: Shift; size: Shift} => {
  if (!layer) {
    return {
      size: {x: view.x, y: view.y},
      position: {x: view.x / 2 + offset.x, y: view.y / 2 + offset.y},
    };
  }
  const range = panRange(sceneSize, view);
  return {
    size: {
      x: range.x + layer.depth * view.x,
      y: range.y + layer.depth * view.y,
    },
    position: {
      x: (view.x + range.x) / 2 + offset.x,
      y: (view.y + range.y) / 2 + offset.y,
    },
  };
};
