// The pictures the sentences make, drawn ahead of time and published to the
// curriculum bucket by Quest Builder's image script (copied from
// apps/src/p5lab/spritelab/lab2/ai/images/imageCache). A file is the model's
// raw output; `fromWords/buildPicture` keys, crops and shrinks it here.
//
//   <base><version>/<sentence>/<word>/…/<style>/<NN>.png            one picture
//   <base><version>/<sentence>/<word>/…/<style>/<NN>-<frame>.png    a character
//
// The bucket answers any origin, so the dev server needs no proxy for it.

/** Where the published pictures are. */
export const IMAGE_CACHE_BASE_URL =
  'https://curriculum.code.org/media/spritelab/generate/images/';

/** The word lists' version: a version's files were made from its own words. */
export const IMAGE_CACHE_VERSION = 'v1';

/** Stands in a path for an optional slot left empty. */
export const EMPTY_WORD_ID = '_';

/** How many variants were drawn for each filled sentence, from 00. */
export const VARIANT_COUNT = 8;

/** The only style published; smooth was never drawn. */
export const CACHED_STYLE = 'pixel';

/** A character's frames, in the order its strip holds them. */
export const CHARACTER_FRAMES = [
  'idling',
  'base',
  'walking',
  'jumping',
  'landing',
] as const;
export type CharacterFrame = (typeof CHARACTER_FRAMES)[number];

/** The frame a character stands in, and the one its frames were drawn from. */
export const STANDING_FRAME = CHARACTER_FRAMES.indexOf('base');

/** Thrown when a file a variant should have is not there. */
export class ImageCacheMissError extends Error {
  readonly status?: number;
  constructor(url: string, status?: number) {
    super(`Cached picture missing: ${url}${status ? ` (${status})` : ''}`);
    this.name = 'ImageCacheMissError';
    this.status = status;
  }
}

/** One variant of one filled sentence. */
export interface CachedImage {
  variant: number;
  characterSet: boolean;
  /** One frame's bytes; 'single' for a picture that is not a character. */
  raw(frame: CharacterFrame | 'single'): Promise<Blob>;
}

export const variantName = (variant: number): string =>
  String(variant).padStart(2, '0');

/** `<NN>.png`, or `<NN>-<frame>.png` for a character's frame. */
export const frameFileName = (
  variant: number,
  frame: CharacterFrame | 'single',
): string =>
  `${variantName(variant)}${frame === 'single' ? '' : `-${frame}`}.png`;

export const sentencePath = (sentenceId: string, wordIds: string[]): string =>
  `${sentenceId}/${wordIds.join('/')}/${CACHED_STYLE}`;

// A file the cache lacks stays missing for the page; a fetch that failed for
// another reason is asked again.
const missing = new Set<string>();

/** Tests: forget which files were missing. */
export const resetMissing = () => missing.clear();

async function fetchBlob(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new ImageCacheMissError(url, response.status);
  }
  return response.blob();
}

/** The numbers 0..n-1 in a random order. */
function shuffled(n: number, random: () => number): number[] {
  const out = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface FindCachedImageParams {
  sentenceId: string;
  /** Word ids in slot order (`sentenceWordIds`). */
  wordIds: string[];
  characterSet: boolean;
  /** This variant and no other; unset, one at random. */
  variant?: number;
  baseUrl?: string;
  version?: string;
  random?: () => number;
}

/**
 * A variant of the filled sentence: the one asked for, or one chosen at
 * random among those whose first frame is there. Undefined when it is not
 * there, or none is. The first frame is fetched to
 * find it and kept, so asking for it again costs nothing.
 */
export async function findCachedImage({
  sentenceId,
  wordIds,
  characterSet,
  variant: only,
  baseUrl = IMAGE_CACHE_BASE_URL,
  version = IMAGE_CACHE_VERSION,
  random = Math.random,
}: FindCachedImageParams): Promise<CachedImage | undefined> {
  const folder = `${baseUrl}${version}/${sentencePath(sentenceId, wordIds)}`;
  const firstFrame = characterSet ? 'base' : 'single';
  const url = (variant: number, frame: CharacterFrame | 'single') =>
    `${folder}/${frameFileName(variant, frame)}`;
  const order = only === undefined ? shuffled(VARIANT_COUNT, random) : [only];
  for (const variant of order) {
    const at = url(variant, firstFrame);
    if (missing.has(at)) {
      continue;
    }
    let first: Blob;
    try {
      first = await fetchBlob(at);
    } catch (error) {
      if (!(error instanceof ImageCacheMissError && error.status === 404)) {
        throw error;
      }
      missing.add(at);
      continue;
    }
    return {
      variant,
      characterSet,
      raw: frame =>
        frame === firstFrame || (characterSet && frame === 'single')
          ? Promise.resolve(first)
          : fetchBlob(url(variant, frame)),
    };
  }
  return undefined;
}

/** The variants of the filled sentence whose first frame is there, in order. */
export async function cachedVariants({
  sentenceId,
  wordIds,
  characterSet,
  baseUrl = IMAGE_CACHE_BASE_URL,
  version = IMAGE_CACHE_VERSION,
}: Omit<FindCachedImageParams, 'variant' | 'random'>): Promise<number[]> {
  const folder = `${baseUrl}${version}/${sentencePath(sentenceId, wordIds)}`;
  const firstFrame = characterSet ? 'base' : 'single';
  const there = await Promise.all(
    [...Array(VARIANT_COUNT).keys()].map(async variant => {
      const at = `${folder}/${frameFileName(variant, firstFrame)}`;
      if (missing.has(at)) {
        return false;
      }
      try {
        await fetchBlob(at);
        return true;
      } catch (error) {
        if (!(error instanceof ImageCacheMissError && error.status === 404)) {
          throw error;
        }
        missing.add(at);
        return false;
      }
    }),
  );
  return there.flatMap((is, variant) => (is ? [variant] : []));
}
