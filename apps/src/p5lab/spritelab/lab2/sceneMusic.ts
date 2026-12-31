import {ProjectSources} from '@cdo/apps/lab2/types';
import {BlockMode} from '@cdo/apps/music/constants';
import {PlaybackEvent} from '@cdo/apps/music/player/interfaces/PlaybackEvent';
import {isSoundEvent} from '@cdo/apps/music/player/interfaces/SoundEvent';
import MusicLibrary from '@cdo/apps/music/player/MusicLibrary';
import MusicPlayer from '@cdo/apps/music/player/MusicPlayer';
import ProjectPlayer from '@cdo/apps/music/ProjectPlayer';
import {MusicLabConfig} from '@cdo/apps/music/types';

import {loadSongSources} from './songSources';

// Positions count measures from 1.
const FIRST_MEASURE = 1;
// Quieter than Music Lab, so sound effects are heard over a song.
const MUSIC_VOLUME = 0.3;

// A song on the default pack must not play a restricted pack's sounds.
const isRestrictedSound = (soundId: string) =>
  !!MusicLibrary.getInstance()?.getFolderForSoundId(soundId)?.restricted;

// The position where a song's last sound ends. Only a Simple2 song reports
// it; for the other block modes it is worked out from the sounds.
function songEnd(
  sources: ProjectSources,
  events: PlaybackEvent[],
  lastMeasure: number
): number {
  const blockMode = (sources.labConfig as MusicLabConfig)?.music?.blockMode;
  return blockMode === BlockMode.SIMPLE2
    ? lastMeasure
    : Math.max(FIRST_MEASURE, ...events.map(e => e.when + e.length));
}

function createMusicPlayers(): {
  musicPlayer: MusicPlayer;
  projectPlayer: ProjectPlayer;
} {
  const musicPlayer = new MusicPlayer();
  return {musicPlayer, projectPlayer: new ProjectPlayer(musicPlayer)};
}

/**
 * Background music for a game: one song at a time, repeating from its start
 * to the end of its last sound; asking for the song already playing changes
 * nothing.
 * A song is named by a ready-made song's value or a Music Lab project's
 * channel. The players are created on the first song, since most games have
 * none.
 */
export default class SceneMusic {
  private musicPlayer: MusicPlayer | null = null;
  private projectPlayer: ProjectPlayer | null = null;
  private current: string | null = null;
  // The last song whose load failed, so a repeating event can't fetch
  // a broken song once per firing. stop() or a different song clears it;
  // the next run retries.
  private failed: string | null = null;
  private failedEmpty = false;
  private request = 0;
  // Loads run one at a time: the players are shared and stateful, so a
  // second load must not start until the first has settled.
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly createPlayers: () => {
      musicPlayer: MusicPlayer;
      projectPlayer: ProjectPlayer;
    } = createMusicPlayers,
    private readonly loadSources = loadSongSources,
    private readonly isRestricted = isRestrictedSound
  ) {}

  /** The song playing or loading, if any. */
  get playing(): string | null {
    return this.current;
  }

  /** The song last refused for having no sounds, until stop() or a new song. */
  get emptySong(): string | null {
    return this.failedEmpty ? this.failed : null;
  }

  /**
   * Play a song, repeating, until stop() or another song. Resolves true when
   * the song is playing; false when a later request replaced it or the song
   * may not play: loadSongSources returned null, it has no sounds, or one of
   * its sounds is restricted. A failed song is refused without another fetch
   * until the next run.
   */
  play(channelId: string): Promise<boolean> {
    if (channelId === this.current) {
      return Promise.resolve(true);
    }
    if (channelId === this.failed) {
      return Promise.resolve(false);
    }
    this.failed = null;
    this.failedEmpty = false;
    const request = ++this.request;
    this.stopPlayback();
    this.current = channelId;
    const run = () => this.startSong(channelId, request);
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => {});
    return result;
  }

  private async startSong(
    channelId: string,
    request: number
  ): Promise<boolean> {
    if (request !== this.request) {
      return false;
    }
    if (!this.musicPlayer || !this.projectPlayer) {
      ({musicPlayer: this.musicPlayer, projectPlayer: this.projectPlayer} =
        this.createPlayers());
      this.musicPlayer.setVolume(MUSIC_VOLUME);
    }
    let sources: ProjectSources | null;
    try {
      sources = await this.loadSources(channelId);
      if (request !== this.request) {
        return false;
      }
      if (!sources) {
        this.forget(channelId, request);
        return false;
      }
      await this.projectPlayer.loadSources(channelId, sources);
    } catch (e) {
      this.forget(channelId, request);
      throw e;
    }
    if (request !== this.request) {
      return false;
    }
    const {playbackEvents, lastMeasure} = this.projectPlayer.getMetadata();
    const end = songEnd(sources, playbackEvents, lastMeasure);
    const restricted = playbackEvents.some(
      event => isSoundEvent(event) && this.isRestricted(event.id)
    );
    // A song that ends where it starts has no sounds.
    const empty = end <= FIRST_MEASURE;
    if (restricted || empty) {
      this.forget(channelId, request, empty && !restricted);
      return false;
    }
    this.musicPlayer.setLoopStart(FIRST_MEASURE);
    this.musicPlayer.setLoopEnd(end);
    this.musicPlayer.setLoopEnabled(true);
    this.musicPlayer.playSong(playbackEvents);
    return true;
  }

  // Nothing is playing after a failed load; the channel is remembered as
  // failed so repeat requests stay quiet until the next run.
  private forget(channelId: string, request: number, empty = false): void {
    if (request === this.request && this.current === channelId) {
      this.current = null;
      this.failed = channelId;
      this.failedEmpty = empty;
    }
  }

  stop(): void {
    this.request++;
    this.stopPlayback();
    this.current = null;
    this.failed = null;
    this.failedEmpty = false;
  }

  private stopPlayback(): void {
    if (this.musicPlayer) {
      this.musicPlayer.stopSong();
      this.musicPlayer.setLoopEnabled(false);
    }
  }
}
