import * as sourcesApi from '@cdo/apps/lab2/projects/sourcesApi';
import {
  collectSavedSongs,
  copyPremadeSong,
  musicProjectOptions,
  savedDate,
} from '@cdo/apps/p5lab/spritelab/lab2/musicProjects';
import {PREMADE_SONGS} from '@cdo/apps/p5lab/spritelab/lab2/premadeSongs';
import HttpClient from '@cdo/apps/util/HttpClient';

describe('SpriteLab2 musicProjects', () => {
  const today = new Date('2026-08-29T12:00:00Z');

  it('offers only music projects kept on the default pack, newest first', () => {
    const onDefault = {labConfig: {music: {packId: 'default'}}};
    const options = musicProjectOptions([
      {
        channel: 'a',
        name: 'Old song',
        type: 'music',
        updatedAt: '2025-01-05T12:00:00Z',
        ...onDefault,
      },
      {
        channel: 'b',
        name: 'A game',
        type: 'spritelab',
        updatedAt: '2026-03-01T12:00:00Z',
        ...onDefault,
      },
      {
        channel: 'c',
        name: 'New song',
        type: 'music',
        updatedAt: '2026-08-25T12:00:00Z',
        ...onDefault,
      },
      {channel: 'd', type: 'music', ...onDefault},
      {channel: '', name: 'No channel', type: 'music', ...onDefault},
      // No pack recorded: the choice was never made.
      {
        channel: 'g',
        name: 'Undecided',
        type: 'music',
        updatedAt: '2026-08-28T12:00:00Z',
      },
      {
        channel: 'h',
        name: 'Undecided too',
        type: 'music',
        updatedAt: '2026-08-28T12:00:00Z',
        labConfig: {music: {}},
      },
      {
        channel: 'e',
        name: 'Packed',
        type: 'music',
        updatedAt: '2026-08-26T12:00:00Z',
        labConfig: {music: {packId: 'some-pack'}},
      },
      {
        channel: 'f',
        name: 'Default pack',
        type: 'music',
        updatedAt: '2026-08-27T12:00:00Z',
        labConfig: {music: {packId: 'default'}},
      },
    ]);
    expect(options.map(o => o.channel)).toEqual(['f', 'c', 'a', 'd']);
    expect(options.map(o => o.name)).toEqual([
      'Default pack',
      'New song',
      'Old song',
      'Untitled song',
    ]);
    expect(savedDate(options[1], today)).toBe('Aug 25');
    // Another year says so.
    expect(savedDate(options[2], today)).toBe('Jan 5, 2025');
    expect(savedDate(options[3], today)).toBeUndefined();
  });

  it('finds the Music Lab projects saved play-music blocks refer to', () => {
    const scenes = [
      {
        id: 'a',
        name: 'A',
        source: {
          blocks: {
            blocks: [
              {
                type: 'spritelab2_whenRun',
                next: {
                  block: {type: 'spritelab2_playMusic', fields: {SONG: 'kept'}},
                },
              },
              {
                type: 'gamelab_spriteClicked',
                inputs: {
                  DO: {
                    block: {
                      type: 'spritelab2_playMusic',
                      fields: {SONG: 'gone'},
                    },
                  },
                },
              },
              {type: 'spritelab2_playMusic', fields: {SONG: ''}},
              {
                type: 'spritelab2_playMusic',
                fields: {SONG: 'premade:sunny-start'},
              },
            ],
          },
        },
      },
    ];
    const saved = collectSavedSongs(scenes as never);
    expect(saved.sort()).toEqual(['gone', 'kept']);
  });

  describe('copyPremadeSong', () => {
    const song = PREMADE_SONGS[0];
    let post: jest.SpyInstance;
    let update: jest.SpyInstance;
    let remove: jest.SpyInstance;

    beforeEach(() => {
      post = jest.spyOn(HttpClient, 'post').mockResolvedValue({
        json: async () => ({id: 'new-channel', updatedAt: '2026-08-29'}),
      } as Response);
      update = jest.spyOn(sourcesApi, 'update');
      remove = jest
        .spyOn(HttpClient, 'delete')
        .mockResolvedValue({} as Response);
    });
    afterEach(() => jest.restoreAllMocks());

    it('makes a music project that the song list will keep', async () => {
      update.mockResolvedValue({} as Response);
      const copy = await copyPremadeSong(song);
      expect(copy).toEqual({
        channel: 'new-channel',
        name: song.name,
        updatedAt: '2026-08-29',
      });
      const [url, body] = post.mock.calls[0];
      expect(url).toBe('/v3/channels');
      const channel = JSON.parse(body);
      expect(
        musicProjectOptions([
          {...channel, channel: copy.channel, type: 'music'},
        ])
      ).toHaveLength(1);
      expect(update.mock.calls[0][0]).toBe('new-channel');
      expect(update.mock.calls[0][1].labConfig).toEqual(channel.labConfig);
      expect(remove).not.toHaveBeenCalled();
    });

    it('removes the new project when its song cannot be saved', async () => {
      update.mockRejectedValue(new Error('save failed'));
      await expect(copyPremadeSong(song)).rejects.toThrow('save failed');
      expect(remove).toHaveBeenCalledWith('/v3/channels/new-channel');
    });
  });
});
