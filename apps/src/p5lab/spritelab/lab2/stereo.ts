// Side-by-side stereo output for the game, on ?stereo=1 (or ?stereo=<px>
// for the eye offset). Each frame is split as it is drawn into two layers,
// the background and everything over it, and each eye gets the layers
// shifted against each other: the background sits behind the screen, the
// sprite plane sits on the screen at zoom 1 and comes forward as the
// camera zooms in. On ?stereo=camera a platform scene's world is drawn
// once per eye instead (see StereoMode). Pure functions; the engine owns
// the layers and the eyes' pictures.

import {queryParams} from '@cdo/apps/code-studio/utils';
import {APP_WIDTH} from '@cdo/apps/p5lab/constants';

import {backgroundFrame} from './camera';

export const DEFAULT_EYE_PX = 6;
/** How far each eye's camera sits from the middle in 'camera' mode, in
    world px. */
export const DEFAULT_CAMERA_EYE_PX = 3;
/** The space between the two eyes' pictures, in canvas px. */
export const STEREO_GAP_PX = 8;
// How far the sprite plane comes forward per unit of zoom, as a share of
// the eye offset.
const ZOOM_POP_RATE = 0.5;

/** How each eye's picture is made. 'layers' draws the frame once and
    shifts its two layers against each other. 'camera' draws a platform
    scene's world once per eye, with the camera moved to that eye; a scene
    drawn without the camera is drawn as 'layers', at the default
    offset. */
export type StereoMode = 'layers' | 'camera';

export interface StereoSettings {
  /** 'layers': half the background's disparity, in canvas px at zoom 1.
      'camera': each eye's camera offset, in world px. */
  eye: number;
  mode: StereoMode;
}

/** The stereo settings the page asks for, or null. `camera` or
    `camera,<px>` takes 'camera' mode. Otherwise the mode is 'layers': a
    bare `1` (or any non-number) takes the default eye offset; a larger
    number is the offset in px. */
export function stereoFromQuery(
  value: unknown = queryParams('stereo')
): StereoSettings | null {
  if (
    value === undefined ||
    value === '' ||
    value === '0' ||
    value === 'false'
  ) {
    return null;
  }
  const [first, second] = String(value).split(',');
  if (first === 'camera') {
    const px = Number(second);
    return {
      eye: Number.isFinite(px) && px > 0 ? px : DEFAULT_CAMERA_EYE_PX,
      mode: 'camera',
    };
  }
  const px = Number(value);
  return {
    eye: Number.isFinite(px) && px > 1 ? px : DEFAULT_EYE_PX,
    mode: 'layers',
  };
}

export interface LayerShifts {
  background: number;
  foreground: number;
}

/** Each layer's shift for the right eye in canvas px; the left eye takes
    the negatives. A positive shift moves the layer right, which puts it
    behind the screen; a negative one brings it in front. */
export function layerShifts(eye: number, zoom: number): LayerShifts {
  return {
    background: eye,
    foreground: -eye * (zoom - 1) * ZOOM_POP_RATE,
  };
}

export interface StereoLayers {
  background: CanvasImageSource;
  foreground: CanvasImageSource;
}

type Painter = Pick<
  CanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'setTransform'
  | 'clearRect'
  | 'beginPath'
  | 'rect'
  | 'clip'
  | 'drawImage'
>;

/** Draw each eye's picture side by side onto `out`, left then right, each
    `width` by `height`, with `gap` left clear between them. Sizes and
    shifts are in device px: canvas px times the pixel density. The
    background is drawn larger than an eye's picture by its shift on every
    side, so neither eye sees its edge. The foreground is only as wide as
    one eye's picture, so each picture is clipped to the part that the
    shifted foreground covers. */
export function drawStereoPair(
  out: Painter,
  layers: StereoLayers,
  shifts: LayerShifts,
  width: number,
  height: number,
  gap = 0
): void {
  out.save();
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.clearRect(0, 0, 2 * width + gap, height);
  const over = Math.abs(shifts.background);
  [-1, 1].forEach((side, index) => {
    const left = index * (width + gap);
    const foregroundLeft = left + side * shifts.foreground;
    // Round the clip inward to whole px, so a pixel column that the
    // foreground only partly covers is not drawn.
    const clipLeft = Math.ceil(Math.max(left, foregroundLeft));
    const clipRight = Math.floor(
      Math.min(left + width, foregroundLeft + width)
    );
    out.save();
    out.beginPath();
    out.rect(clipLeft, 0, clipRight - clipLeft, height);
    out.clip();
    out.drawImage(
      layers.background,
      left - over + side * shifts.background,
      -over,
      width + 2 * over,
      height + 2 * over
    );
    out.drawImage(layers.foreground, foregroundLeft, 0, width, height);
    out.restore();
  });
  out.restore();
}

/** The part of one eye's picture that both the world and the background
    cover when that eye's camera looks at `focusX`, in canvas px from the
    picture's left edge. An eye's camera can look past the edge of the
    world or of the background, which leaves a strip at one side with
    nothing to show. */
export function cameraEyeSpan(
  zoom: number,
  focusX: number
): {left: number; right: number} {
  const half = APP_WIDTH / 2;
  const worldLeft = half - focusX * zoom;
  const worldRight = half + (APP_WIDTH - focusX) * zoom;
  const background = backgroundFrame(zoom, {x: focusX, y: half});
  return {
    left: Math.max(0, worldLeft, background.x),
    right: Math.min(APP_WIDTH, worldRight, background.x + background.size),
  };
}

/** Draw each eye's own picture of the world side by side onto `out`, left
    then right, with `overlay` (what is drawn without the camera) over
    both. Each picture is clipped to its entry in `spans`, rounded inward
    to whole px. Sizes and spans are in device px. */
export function drawCameraPair(
  out: Painter,
  eyes: CanvasImageSource[],
  overlay: CanvasImageSource,
  spans: {left: number; right: number}[],
  width: number,
  height: number,
  gap = 0
): void {
  out.save();
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.clearRect(0, 0, 2 * width + gap, height);
  eyes.forEach((eye, index) => {
    const left = index * (width + gap);
    const clipLeft = Math.ceil(left + spans[index].left);
    const clipRight = Math.floor(left + spans[index].right);
    out.save();
    out.beginPath();
    out.rect(clipLeft, 0, clipRight - clipLeft, height);
    out.clip();
    out.drawImage(eye, left, 0, width, height);
    out.drawImage(overlay, left, 0, width, height);
    out.restore();
  });
  out.restore();
}

/** The plain frame, put back together from its layers. */
export function drawMono(
  out: Painter,
  layers: StereoLayers,
  width: number,
  height: number
): void {
  out.save();
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.clearRect(0, 0, width, height);
  out.drawImage(layers.background, 0, 0, width, height);
  out.drawImage(layers.foreground, 0, 0, width, height);
  out.restore();
}

export interface StereoPairPlacement {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The stereo pair's position and size on the page, in CSS px. `box` is the
 * square the game normally fills; `room` is the horizontal span the pair
 * may use; `canvasSide` is the game canvas's side in canvas px. Each
 * picture is `box.side` square when `room` fits two of them and the gap,
 * and smaller otherwise. The pair is centered horizontally in `room` and
 * vertically on `box`.
 */
export function stereoPairPlacement(
  box: {y: number; side: number},
  room: {left: number; width: number},
  canvasSide: number
): StereoPairPlacement {
  const pairWidthInViews = 2 + STEREO_GAP_PX / canvasSide;
  const viewSide = Math.max(
    0,
    Math.min(box.side, room.width / pairWidthInViews)
  );
  const width = viewSide * pairWidthInViews;
  return {
    left: room.left + (room.width - width) / 2,
    top: box.y + (box.side - viewSide) / 2,
    width,
    height: viewSide,
  };
}
