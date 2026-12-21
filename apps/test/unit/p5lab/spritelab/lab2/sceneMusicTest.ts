// The real players drag Music Lab's whole player chain (and a web worker)
// into the suite; the wrapper is handed fakes below.
jest.mock('@cdo/apps/music/player/MusicPlayer', () => ({
  __esModule: true,
  default: class {},
}));
jest.mock('@cdo/apps/music/ProjectPlayer', () => ({
  __esModule: true,
  default: class {},
}));
jest.mock('@cdo/apps/p5lab/spritelab/lab2/songSources', () => ({
  loadSongSources: jest.fn(),
}));
import {PlaybackEvent} from '@cdo/apps/music/player/interfaces/PlaybackEvent';
import SceneMusic from '@cdo/apps/p5lab/spritelab/lab2/sceneMusic';

const sound = (id: string, when: number, length: number) =>
  ({type: 'sound', id, when, length} as unknown as PlaybackEvent);
const EVENTS = [
  sound('pop/a', 1, 2),
  sound('pop/b', 3, 2),
  sound('pop/c', 5, 4),
];

// Fakes with only the members SceneMusic uses.
function fakes(lastMeasure = 9, blockMode = 'Simple2', events = EVENTS) {
  const calls: string[] = [];
  let failNext: Error | null = null;
  let refused: string | null = null;
  const musicPlayer = {
    setVolume: (volume: number) => calls.push(`volume ${volume}`),
    setLoopStart: (m: number) => calls.push(`loopStart ${m}`),
    setLoopEnd: (m: number) => calls.push(`loopEnd ${m}`),
    setLoopEnabled: (on: boolean) => calls.push(`loop ${on}`),
    playSong: (events: unknown[]) => calls.push(`play ${events.length}`),
    stopSong: () => calls.push('stop'),
  };
  const projectPlayer = {
    loadSources: async (channel: string) => {
      calls.push(`compile ${channel}`);
    },
    getMetadata: () => ({playbackEvents: events, lastMeasure}),
  };
  const loadSources = async (channel: string) => {
    calls.push(`load ${channel}`);
    if (failNext) {
      const error = failNext;
      failNext = null;
      throw error;
    }
    return channel === refused
      ? null
      : {source: '{}', labConfig: {music: {blockMode, packId: 'default'}}};
  };
  const music = new SceneMusic(
    () =>
      ({musicPlayer, projectPlayer} as unknown as ReturnType<
        NonNullable<ConstructorParameters<typeof SceneMusic>[0]>
      >),
    loadSources as ConstructorParameters<typeof SceneMusic>[1],
    soundId => soundId.startsWith('artist/')
  );
  return {
    music,
    calls,
    failNextLoad: (error: Error) => (failNext = error),
    refuse: (channel: string) => (refused = channel),
  };
}

describe('SpriteLab2 SceneMusic', () => {
  it('plays a song at a lowered volume, repeating from its start to where its last sound ends', async () => {
    const {music, calls} = fakes(9);
    expect(await music.play('song-a')).toBe(true);
    expect(calls).toEqual([
      'volume 0.3',
      'load song-a',
      'compile song-a',
      'loopStart 1',
      'loopEnd 9',
      'loop true',
      'play 3',
    ]);
    expect(music.playing).toBe('song-a');
  });

  it('leaves the song alone when asked for the one already playing', async () => {
    const {music, calls} = fakes();
    await music.play('song-a');
    const before = calls.length;
    expect(await music.play('song-a')).toBe(true);
    expect(calls.length).toBe(before);
  });

  it('changes song, and lets a later request win a race', async () => {
    const {music, calls} = fakes();
    await music.play('song-a');
    const first = music.play('song-b');
    const second = music.play('song-c');
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(music.playing).toBe('song-c');
    // Loads run one at a time; the superseded request never loads at all.
    expect(calls.filter(c => c.startsWith('load'))).toEqual([
      'load song-a',
      'load song-c',
    ]);
    expect(calls).not.toContain('compile song-b');
    expect(calls[calls.length - 1]).toBe('play 3');
  });

  it('refuses a failed song without another fetch until the next run', async () => {
    const {music, calls, failNextLoad} = fakes();
    failNextLoad(new Error('sources unavailable'));
    await expect(music.play('song-a')).rejects.toThrow('sources unavailable');
    expect(music.playing).toBeNull();
    // A repeating event re-asking for the broken song stays quiet...
    expect(await music.play('song-a')).toBe(false);
    expect(calls.filter(c => c === 'load song-a')).toHaveLength(1);
    // ...and the next run (stop() marks its end) tries again.
    music.stop();
    expect(await music.play('song-a')).toBe(true);
    expect(calls.filter(c => c === 'load song-a')).toHaveLength(2);
  });

  it('plays nothing for a song that may not play here, and does not ask again', async () => {
    const {music, calls, refuse} = fakes();
    refuse('song-a');
    expect(await music.play('song-a')).toBe(false);
    expect(music.playing).toBeNull();
    expect(music.emptySong).toBeNull();
    expect(await music.play('song-a')).toBe(false);
    expect(calls).toEqual(['volume 0.3', 'load song-a']);
  });

  it('plays nothing for a song with no sounds', async () => {
    const {music, calls} = fakes(1);
    expect(await music.play('song-a')).toBe(false);
    expect(music.playing).toBeNull();
    expect(music.emptySong).toBe('song-a');
    expect(calls.some(c => c.startsWith('play'))).toBe(false);
    music.stop();
    expect(music.emptySong).toBeNull();
  });

  it('plays nothing for a song with a sound from a restricted pack', async () => {
    const {music, calls} = fakes(9, 'Simple2', [
      sound('pop/a', 1, 2),
      sound('artist/hook', 3, 2),
    ]);
    expect(await music.play('song-a')).toBe(false);
    expect(music.playing).toBeNull();
    expect(music.emptySong).toBeNull();
    expect(calls.some(c => c.startsWith('play'))).toBe(false);
  });

  it('repeats a song in another block mode from where its last sound ends', async () => {
    const {music, calls} = fakes(100, 'Advanced');
    expect(await music.play('song-a')).toBe(true);
    expect(calls).toContain('loopEnd 9');
  });

  it('stops and forgets the song', async () => {
    const {music, calls} = fakes();
    await music.play('song-a');
    music.stop();
    expect(calls.slice(-2)).toEqual(['stop', 'loop false']);
    expect(music.playing).toBeNull();
  });

  it('creates no player until a song is asked for', () => {
    let created = 0;
    const music = new SceneMusic(() => {
      created++;
      throw new Error('not expected');
    });
    music.stop();
    expect(created).toBe(0);
  });
});
