// A picture made from a filled sentence: a cached variant fetched, its
// backdrop keyed out, its art pixels found and kept one to a pixel, and for a
// character its five frames laid side by side (after Quest Builder's
// ai/images/imageGeneration and characterSet, cached path only).
//
// Kept at its art size, 32 pixels or so, the size of the lab's stock sprites:
// the model draws a thousand pixels square to say thirty-two, and a project
// carries its pictures inside itself.
//
// The pixel work is on rasters, here and testable; a canvas only decodes the
// bytes and encodes the answer.

import {
  assumePixelGrid,
  canvasFromRaster,
  downsampleToGrid,
  gridAtPitch,
  rasterFromCanvas,
} from '../../imageEditor/pixelArt';
import type {Raster} from '../../imageEditor/tools';
import type {GeneratedPicture} from '../generatedPicture';

import {
  cachedVariants,
  CHARACTER_FRAMES,
  EMPTY_WORD_ID,
  findCachedImage,
  STANDING_FRAME,
  type CachedImage,
} from './imageCache';
import {chooseKeyColor} from './keyColor';
import {findOpaqueBounds, keyOutBackground, keyOutColor} from './keyOut';
import {PIXEL_BLOCK} from './prompts';
import {
  promptText,
  sentenceFor,
  sentenceWordIds,
  type BuildKind,
  type Choices,
} from './sentences';

/** Alpha above this counts as the character when its frames are framed. */
const SOLID_ALPHA = 64;

/** The frames a character stands in; a jump's toes do not set the floor. */
const GROUNDED_FRAMES = CHARACTER_FRAMES.indexOf('walking') + 1;

/** The ground a place is laid on, where the model left a pixel see-through. */
const PLACE_GROUND: [number, number, number] = [0, 0, 0];

type Bounds = NonNullable<ReturnType<typeof findOpaqueBounds>>;

/** A blank raster. */
const blank = (width: number, height: number): Raster => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
});

/** `from`'s pixels inside `box`, copied into `into` with their corner at (x, y). */
function copyInto(
  into: Raster,
  from: Raster,
  box: Bounds,
  x: number,
  y: number,
): void {
  for (let row = box.top; row <= box.bottom; row++) {
    for (let col = box.left; col <= box.right; col++) {
      const tx = x + col - box.left;
      const ty = y + row - box.top;
      if (tx < 0 || ty < 0 || tx >= into.width || ty >= into.height) {
        continue;
      }
      const src = (row * from.width + col) * 4;
      const dst = (ty * into.width + tx) * 4;
      for (let c = 0; c < 4; c++) {
        into.data[dst + c] = from.data[src + c];
      }
    }
  }
}

/** A raster cut to what it draws; the whole of it when it draws nothing. */
export function cropRaster(raster: Raster, alpha?: number): Raster {
  const box = findOpaqueBounds(raster.data, raster.width, raster.height, alpha);
  if (!box) {
    return raster;
  }
  const out = blank(box.right - box.left + 1, box.bottom - box.top + 1);
  copyInto(out, raster, box, 0, 0);
  return out;
}

/** A raster stretched to a square of its longer side, pixel for pixel. */
export function squareRaster(raster: Raster): Raster {
  const side = Math.max(raster.width, raster.height);
  if (raster.width === side && raster.height === side) {
    return raster;
  }
  const out = blank(side, side);
  for (let y = 0; y < side; y++) {
    const fromY = Math.min(
      raster.height - 1,
      Math.floor(((y + 0.5) * raster.height) / side),
    );
    for (let x = 0; x < side; x++) {
      const fromX = Math.min(
        raster.width - 1,
        Math.floor(((x + 0.5) * raster.width) / side),
      );
      const src = (fromY * raster.width + fromX) * 4;
      const dst = (y * side + x) * 4;
      for (let c = 0; c < 4; c++) {
        out.data[dst + c] = raster.data[src + c];
      }
    }
  }
  return out;
}

/** A raster with every see-through pixel laid on `ground`. */
export function flattenRaster(
  raster: Raster,
  ground: [number, number, number],
): Raster {
  const data = new Uint8ClampedArray(raster.data);
  for (let p = 0; p < data.length; p += 4) {
    const a = data[p + 3] / 255;
    for (let c = 0; c < 3; c++) {
      data[p + c] = Math.round(data[p + c] * a + ground[c] * (1 - a));
    }
    data[p + 3] = 255;
  }
  return {width: raster.width, height: raster.height, data};
}

/**
 * Frames of one size, laid side by side in square cells: one crop round all
 * of them, so they play in place, with the floor where the standing and
 * walking frames put it, centred across and standing on the cell's bottom.
 */
export function stripOf(frames: readonly Raster[]): {
  raster: Raster;
  cell: number;
} {
  const {width, height} = frames[0];
  const bounds = frames.map(f =>
    findOpaqueBounds(f.data, f.width, f.height, SOLID_ALPHA),
  );
  const boxes = bounds.filter((b): b is Bounds => b !== null);
  const grounded = bounds
    .slice(0, GROUNDED_FRAMES)
    .filter((b): b is Bounds => b !== null);
  const crop: Bounds = boxes.length
    ? {
        left: Math.min(...boxes.map(b => b.left)),
        top: Math.min(...boxes.map(b => b.top)),
        right: Math.max(...boxes.map(b => b.right)),
        bottom: Math.max(
          ...(grounded.length ? grounded : boxes).map(b => b.bottom),
        ),
      }
    : {left: 0, top: 0, right: width - 1, bottom: height - 1};
  const cropW = crop.right - crop.left + 1;
  const cropH = crop.bottom - crop.top + 1;
  const cell = Math.max(cropW, cropH);
  const dx = Math.floor((cell - cropW) / 2);
  const dy = cell - cropH;
  const raster = blank(cell * frames.length, cell);
  frames.forEach((frame, index) =>
    copyInto(raster, frame, crop, index * cell + dx, dy),
  );
  return {raster, cell};
}

/** A picture's pixels, decoded on a canvas. */
async function decode(blob: Blob): Promise<Raster> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d', {willReadFrequently: true})?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return rasterFromCanvas(canvas);
}

/** Pixels as a PNG on a data URL. */
const encode = (raster: Raster): string =>
  canvasFromRaster(raster).toDataURL('image/png');

/** One art pixel to an image pixel, at the block size the prompt asked for. */
function toArtPixels(raster: Raster, block: number): Raster {
  return downsampleToGrid(raster, assumePixelGrid(raster, block));
}

/** What a filled sentence became. */
export interface BuiltPicture extends GeneratedPicture {
  /** Which cached variant, so asking again can pass over it. */
  variant: number;
  /** For a character, the strip's square cell; it stands in `standing`. */
  cell?: number;
  standing?: number;
}

/** A file name's stem: the chosen words, in the order the sentence reads. */
export function pictureName(kind: BuildKind, choices: Choices): string {
  const sentence = sentenceFor(kind);
  const ids = sentenceWordIds(sentence, choices, EMPTY_WORD_ID).filter(
    id => id !== EMPTY_WORD_ID,
  );
  return ids.join('-') || kind;
}

/** Why there is no picture: the cache has none for these words. */
export class NoPictureError extends Error {
  readonly words: string;
  constructor(words: string) {
    super(`No picture was made for “${words}”.`);
    this.name = 'NoPictureError';
    this.words = words;
  }
}

/** A character's five frames, keyed and laid into one strip. */
async function characterFrom(cached: CachedImage, prompt: string) {
  const key = chooseKeyColor(prompt).rgb;
  const frames = await Promise.all(
    CHARACTER_FRAMES.map(async frame => {
      const raster = await decode(await cached.raw(frame));
      keyOutColor(raster.data, raster.width, raster.height, key);
      return raster;
    }),
  );
  const pitch = assumePixelGrid(
    frames[STANDING_FRAME],
    PIXEL_BLOCK.character,
  ).sizeX;
  return stripOf(
    frames.map(raster => downsampleToGrid(raster, gridAtPitch(raster, pitch))),
  );
}

/** One picture, keyed (unless a place), at its art size, cropped; a block squared. */
async function singleFrom(cached: CachedImage, kind: BuildKind) {
  const raster = await decode(await cached.raw('single'));
  if (kind === 'place') {
    return flattenRaster(toArtPixels(raster, PIXEL_BLOCK.place), PLACE_GROUND);
  }
  keyOutBackground(raster.data, raster.width, raster.height);
  const cropped = cropRaster(toArtPixels(raster, PIXEL_BLOCK[kind]));
  // A block fills a tile, and its drawing rarely reaches all four edges.
  return kind === 'block' ? squareRaster(cropped) : cropped;
}

/** Which of a filled sentence's variants were drawn, in order. */
export const pictureVariants = (
  kind: BuildKind,
  choices: Choices,
): Promise<number[]> => {
  const sentence = sentenceFor(kind);
  return cachedVariants({
    sentenceId: sentence.id,
    wordIds: sentenceWordIds(sentence, choices, EMPTY_WORD_ID),
    characterSet: kind === 'character',
  });
};

/**
 * The picture a filled sentence names: the variant asked for, or one of
 * those drawn at random.
 */
export async function buildPicture(
  kind: BuildKind,
  choices: Choices,
  variant?: number,
): Promise<BuiltPicture> {
  const sentence = sentenceFor(kind);
  const words = promptText(sentence, choices);
  const characterSet = kind === 'character';
  const cached = await findCachedImage({
    sentenceId: sentence.id,
    wordIds: sentenceWordIds(sentence, choices, EMPTY_WORD_ID),
    characterSet,
    variant,
  });
  if (!cached) {
    throw new NoPictureError(words);
  }
  const name = pictureName(kind, choices);
  if (characterSet) {
    const {raster, cell} = await characterFrom(
      cached,
      promptText(sentence, choices, {modelFacing: true}),
    );
    return {
      name,
      dataUrl: encode(raster),
      mediaType: 'image/png',
      width: raster.width,
      height: raster.height,
      variant: cached.variant,
      cell,
      standing: STANDING_FRAME,
    };
  }
  const raster = await singleFrom(cached, kind);
  return {
    name,
    dataUrl: encode(raster),
    mediaType: 'image/png',
    width: raster.width,
    height: raster.height,
    variant: cached.variant,
  };
}
