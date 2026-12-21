import * as channelsApi from '@cdo/apps/lab2/projects/channelsApi';
import {SourcesStore} from '@cdo/apps/lab2/projects/SourcesStore';
import {loadSongSources} from '@cdo/apps/p5lab/spritelab/lab2/songSources';
import {NetworkError} from '@cdo/apps/util/HttpClient';

jest.mock('@cdo/apps/lab2/projects/channelsApi');

const fetchSharingDisabled = channelsApi.fetchSharingDisabled as jest.Mock;

const onPack = (packId?: string) => ({
  source: '{}',
  labConfig: {music: {blockMode: 'Simple2', ...(packId && {packId})}},
});

function storeServing(load: () => Promise<unknown>) {
  return {load: jest.fn(load)} as unknown as SourcesStore;
}

describe('SpriteLab2 loadSongSources', () => {
  beforeEach(() => fetchSharingDisabled.mockReset().mockResolvedValue(false));

  it('builds a ready-made song without asking the server', async () => {
    const store = storeServing(async () => onPack('default'));
    const sources = await loadSongSources('premade:sunny-start', store);
    expect(sources?.labConfig?.music.packId).toBe('default');
    expect(store.load).not.toHaveBeenCalled();
    expect(fetchSharingDisabled).not.toHaveBeenCalled();
  });

  it('loads a Music Lab project on the default pack', async () => {
    const saved = onPack('default');
    const store = storeServing(async () => saved);
    expect(await loadSongSources('channel-a', store)).toBe(saved);
    expect(store.load).toHaveBeenCalledWith('channel-a');
    expect(fetchSharingDisabled).toHaveBeenCalledWith('channel-a');
  });

  it('refuses a project now on another pack, or on none', async () => {
    const licensed = storeServing(async () => onPack('some-artist'));
    expect(await loadSongSources('channel-a', licensed)).toBeNull();
    const undecided = storeServing(async () => onPack());
    expect(await loadSongSources('channel-a', undecided)).toBeNull();
  });

  it('refuses a project whose owner has sharing off', async () => {
    fetchSharingDisabled.mockResolvedValue(true);
    const store = storeServing(async () => onPack('default'));
    expect(await loadSongSources('channel-a', store)).toBeNull();
  });

  it('refuses a project when the sharing check fails', async () => {
    fetchSharingDisabled.mockRejectedValue(new Error('offline'));
    const store = storeServing(async () => onPack('default'));
    expect(await loadSongSources('channel-a', store)).toBeNull();
  });

  it('refuses a value that is not a channel id without asking the server', async () => {
    const store = storeServing(async () => onPack('default'));
    for (const value of ['../../users/sign_out?', 'a/b', 'a b', 'a?b', '']) {
      expect(await loadSongSources(value, store)).toBeNull();
    }
    expect(store.load).not.toHaveBeenCalled();
    expect(fetchSharingDisabled).not.toHaveBeenCalled();
  });

  it('refuses a project the server no longer serves', async () => {
    const store = storeServing(async () => {
      throw new NetworkError('404', {status: 404} as Response);
    });
    expect(await loadSongSources('channel-a', store)).toBeNull();
  });

  it('passes on any other failure', async () => {
    const store = storeServing(async () => {
      throw new NetworkError('500', {status: 500} as Response);
    });
    await expect(loadSongSources('channel-a', store)).rejects.toThrow('500');
  });
});
