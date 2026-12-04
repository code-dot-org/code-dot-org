// What the keeper asks the sandbox to draw: only what is missing or stale.

import {describe, expect, it, vi} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {DEFAULT_PROJECT} from '../../constants';
import {filePath, refAt} from '../../runtime/projectFiles';
import type {ActorInfo} from '../../runtime/sandbox/worldPreviewManager';
import {fingerprintOf} from '../fingerprint';
import {withPicture} from '../pictureFiles';
import {drawStale} from '../PictureKeeper';
import {drawnPicture, setDrawnPicture} from '../pictureRegistry';

const info = (thumbnails: Record<string, string>): ActorInfo => ({
  thumbnails,
  schemas: {},
  sizes: {},
  scales: {},
  placements: {},
  placementSizes: {},
  looks: {},
});

const actorsOf = (source: MultiFileSource) =>
  Object.keys(source.files).filter(id =>
    filePath(source, id)?.endsWith('.actor'),
  );

/** Every actor kept, as it is now. */
const allKept = (source: MultiFileSource) =>
  actorsOf(source).reduce(
    (held, id) =>
      withPicture(held, id, {
        url: `/kept/${id}`,
        fingerprint: fingerprintOf(source, id),
      }),
    source,
  );

describe('drawing what is missing or stale', () => {
  it('draws every actor that has no picture', async () => {
    const source = DEFAULT_PROJECT.source;
    const ask = vi.fn(async (kinds: string[]) =>
      info(Object.fromEntries(kinds.map(id => [id, `data:${id}`]))),
    );
    const fresh = await drawStale(source, ask as never);
    const coin = refAt(source, 'actors/coin');
    expect(fresh.find(one => one.fileId === coin)).toEqual({
      fileId: coin,
      dataUrl: `data:${coin}`,
      fingerprint: fingerprintOf(source, coin),
    });
    expect(drawnPicture(coin)?.dataUrl).toBe(`data:${coin}`);
  });

  it('asks for nothing about an actor whose kept picture is current', async () => {
    const source = allKept(DEFAULT_PROJECT.source);
    const ask = vi.fn(async () => info({}));
    const fresh = await drawStale(source, ask as never);
    const actors = new Set(actorsOf(source));
    expect(fresh.filter(one => actors.has(one.fileId))).toEqual([]);
  });

  it('keeps a picture drawn this session rather than drawing it again', async () => {
    const source = DEFAULT_PROJECT.source;
    const coin = refAt(source, 'actors/coin');
    setDrawnPicture(coin, {
      dataUrl: 'data:from-the-editor',
      fingerprint: fingerprintOf(source, coin),
    });
    const ask = vi.fn(async () => info({}));
    const fresh = await drawStale(source, ask as never);
    expect(fresh.find(one => one.fileId === coin)?.dataUrl).toBe(
      'data:from-the-editor',
    );
  });
});
