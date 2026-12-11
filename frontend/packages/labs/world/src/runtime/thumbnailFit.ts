// How an actor's picture sits in its thumbnail, and how to get it back out.
//
// A sprite's thumbnail is square, the picture fitted inside it with its
// proportions kept (`driver/frameThumbnail`). Whatever draws one at the
// actor's own size takes back the part the picture is in, or it draws the
// transparent bands too and squeezes the picture between them. A drawn
// actor's thumbnail is its own shape already, and is taken whole.

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where a `width` by `height` picture lands in a square of `size`: as large as fits, centred. */
export function fitInSquare(width: number, height: number, size: number): Area {
  const scale = size / Math.max(width, height, 1);
  const w = width * scale;
  const h = height * scale;
  return {x: (size - w) / 2, y: (size - h) / 2, width: w, height: h};
}

/**
 * The part of `thumbnail` to draw into a box of `box`'s shape: the fitted
 * picture of a square thumbnail, or all of one that is not square.
 */
export function thumbnailArea(
  thumbnail: {width: number; height: number},
  box: {width: number; height: number},
): Area {
  return thumbnail.width === thumbnail.height
    ? fitInSquare(box.width, box.height, thumbnail.width)
    : {x: 0, y: 0, width: thumbnail.width, height: thumbnail.height};
}
