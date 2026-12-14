import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {
  cachedVariants,
  findCachedImage,
  frameFileName,
  IMAGE_CACHE_BASE_URL,
  resetMissing,
  sentencePath,
} from '../imageCache';

/** A fetch that has the given files and answers 404 for the rest. */
const serving = (have: string[]) =>
  vi.fn(async (url: string) =>
    have.some(path => url.endsWith(path))
      ? new Response(new Blob(['png']), {status: 200})
      : new Response('', {status: 404}),
  );

describe('the published pictures', () => {
  beforeEach(() => resetMissing());
  afterEach(() => vi.unstubAllGlobals());

  it('are named by sentence, words and style', () => {
    expect(sentencePath('object', ['fiery', 'coin'])).toBe(
      'object/fiery/coin/pixel',
    );
    expect(frameFileName(3, 'single')).toBe('03.png');
    expect(frameFileName(0, 'walking')).toBe('00-walking.png');
  });

  it('finds a variant there is, passing over those there are not', async () => {
    const fetch = serving(['object/_/coin/pixel/05.png']);
    vi.stubGlobal('fetch', fetch);
    const found = await findCachedImage({
      sentenceId: 'object',
      wordIds: ['_', 'coin'],
      characterSet: false,
    });
    expect(found?.variant).toBe(5);
    expect(fetch.mock.calls[0][0]).toMatch(
      new RegExp(`^${IMAGE_CACHE_BASE_URL}v1/object/_/coin/pixel/`),
    );
  });

  it('answers nothing for words nobody drew', async () => {
    vi.stubGlobal('fetch', serving([]));
    expect(
      await findCachedImage({
        sentenceId: 'object',
        wordIds: ['_', 'nothing'],
        characterSet: false,
      }),
    ).toBeUndefined();
  });

  it('lists the variants there are, and finds the one asked for', async () => {
    vi.stubGlobal(
      'fetch',
      serving(['object/_/coin/pixel/02.png', 'object/_/coin/pixel/06.png']),
    );
    const words = {
      sentenceId: 'object',
      wordIds: ['_', 'coin'],
      characterSet: false,
    };
    expect(await cachedVariants(words)).toEqual([2, 6]);
    for (let at = 0; at < 4; at++) {
      expect((await findCachedImage({...words, variant: 6}))?.variant).toBe(6);
    }
    expect(await findCachedImage({...words, variant: 3})).toBeUndefined();
  });

  it('finds a character by its first frame and fetches the others by name', async () => {
    const fetch = serving([
      'character/_/cat/_/pixel/00-base.png',
      'character/_/cat/_/pixel/00-walking.png',
    ]);
    vi.stubGlobal('fetch', fetch);
    const found = await findCachedImage({
      sentenceId: 'character',
      wordIds: ['_', 'cat', '_'],
      characterSet: true,
      random: () => 0.999,
    });
    expect(found?.variant).toBe(0);
    const before = fetch.mock.calls.length;
    await found!.raw('base');
    expect(fetch.mock.calls.length).toBe(before);
    await found!.raw('walking');
    expect(fetch.mock.calls.at(-1)?.[0]).toMatch(/00-walking\.png$/);
  });
});
