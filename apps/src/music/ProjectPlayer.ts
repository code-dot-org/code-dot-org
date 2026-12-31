import {SourcesStore} from '../lab2/projects/SourcesStore';
import {ProjectSources} from '../lab2/types';
import {NetworkError} from '../util/HttpClient';

import {
  cacheKey,
  computeEventMeasures,
  MusicMetadata,
} from './ai/generate/GenerateCode';
import MusicBlocklyWorkspace from './blockly/MusicBlocklyWorkspace';
import {setUpBlocklyForMusicLab} from './blockly/setup';
import {defaultMetadata} from './DefaultMusic';
import MusicLibrary from './player/MusicLibrary';
import MusicPlayer from './player/MusicPlayer';
import {MusicLabConfig} from './types';

const DEFAULT_PLAYER_LIBRARY = 'launch2024';

/**
 * Given information about a student project, manages loading code and playing the project song.
 */
class ProjectPlayer {
  private currentMetadata: MusicMetadata | null = null;
  private eventMeasures: number[] | null = null;
  private stopIntervalId: number | null = null;
  private playRemovedPacks = false;

  constructor(
    private readonly player = new MusicPlayer(),
    private readonly sourcesStore: SourcesStore = new SourcesStore('music'),
    private readonly workspace: MusicBlocklyWorkspace = new MusicBlocklyWorkspace()
  ) {
    setUpBlocklyForMusicLab();
  }

  // playRemovedPacks plays a removed pack rather than silencing it, as Music
  // Lab does inside a unit.
  async loadProject(channelId: string, playRemovedPacks = false) {
    this.playRemovedPacks = playRemovedPacks;
    this.currentMetadata = null;
    this.eventMeasures = null;
    this.workspace.initHeadless();

    this.currentMetadata = await this.loadMetadata(channelId);
    const playbackEvents = this.currentMetadata.playbackEvents;
    this.eventMeasures = computeEventMeasures(playbackEvents);

    await this.player.preloadSounds(playbackEvents);
  }

  /** As loadProject, for sources the caller already holds. */
  async loadSources(channelId: string, sources: ProjectSources) {
    this.playRemovedPacks = false;
    this.currentMetadata = null;
    this.eventMeasures = null;
    this.workspace.initHeadless();

    const library = (sources.labConfig as MusicLabConfig).music.library;
    await MusicLibrary.loadLibrary(library || DEFAULT_PLAYER_LIBRARY);
    this.currentMetadata = await this.compileSources(channelId, sources);
    const playbackEvents = this.currentMetadata.playbackEvents;
    this.eventMeasures = computeEventMeasures(playbackEvents);

    await this.player.preloadSounds(playbackEvents);
  }

  play(onEnded?: () => void) {
    if (this.currentMetadata === null) {
      throw new Error('No project loaded!');
    }
    const {playbackEvents, lastMeasure} = this.currentMetadata;
    this.player.playSong(playbackEvents);

    this.stopIntervalId = window.setInterval(() => {
      if (this.stopIntervalId) {
        const currentPlayheadPosition =
          this.player.getCurrentPlayheadPosition();

        // Stop the song after the last measure.
        if (currentPlayheadPosition >= lastMeasure + 1) {
          onEnded?.();
          this.stop();
        }
      }
    }, (60 / this.player.getBPM()) * 1000);
  }

  stop() {
    this.player.stopSong();
    if (this.stopIntervalId) {
      clearInterval(this.stopIntervalId);
    }
  }

  getEventMeasures() {
    if (this.eventMeasures === null) {
      throw new Error('No project loaded!');
    }
    return this.eventMeasures;
  }

  getBpm() {
    if (this.currentMetadata === null) {
      throw new Error('No project loaded!');
    }
    return this.player.getBPM();
  }

  getCurrentPlayheadPosition() {
    return this.player.getCurrentPlayheadPosition();
  }

  getLastMeasure() {
    return this.currentMetadata?.lastMeasure;
  }

  getMetadata() {
    if (this.currentMetadata === null) {
      throw new Error('No project loaded!');
    }
    return this.currentMetadata;
  }

  private async loadMetadata(channelId: string): Promise<MusicMetadata> {
    // Return default if specified.
    if (channelId === defaultMetadata.channelId) {
      return this.prepareLibraryFromMetadata(defaultMetadata);
    }

    // Try to load from local storage if it exists.
    const metadataString = sessionStorage.getItem(cacheKey());
    if (metadataString) {
      try {
        const sessionStorageMetadata = JSON.parse(
          metadataString
        ) as MusicMetadata;
        if (sessionStorageMetadata.channelId === channelId) {
          return this.prepareLibraryFromMetadata(sessionStorageMetadata);
        }
      } catch (e) {
        // Ignore JSON parse errors and fall through to loading from server.
      }
    }

    // Otherwise, load from server.
    try {
      const sources = await this.sourcesStore.load(channelId);
      return await this.compileSources(channelId, sources);
    } catch (e) {
      if (
        e instanceof NetworkError &&
        (e as NetworkError).response.status === 404
      ) {
        // Use default metadata if a music project has not yet been created.
        return this.prepareLibraryFromMetadata(defaultMetadata);
      } else {
        throw e;
      }
    }
  }

  private async compileSources(
    channelId: string,
    sources: ProjectSources
  ): Promise<MusicMetadata> {
    const labConfig = sources.labConfig as MusicLabConfig;
    // Prepare library so sounds are available during code execution.
    await this.prepareLibrary(labConfig.music.library, labConfig.music.packId);

    this.workspace.loadCode(JSON.parse(sources.source as string));
    this.workspace.compileSong(labConfig.music.blockMode);
    const {playbackEvents, orderedFunctions, lastMeasure} =
      this.workspace.executeCompiledSong();

    return {
      channelId,
      playbackEvents,
      orderedFunctions,
      lastMeasure,
      packId: labConfig.music.packId,
      libraryName: labConfig.music.library,
    };
  }

  private async prepareLibrary(libraryName?: string, packId?: string) {
    let library = MusicLibrary.getInstance();
    if (!library) {
      library = await MusicLibrary.loadLibrary(
        libraryName || DEFAULT_PLAYER_LIBRARY
      );
    }

    library.setPlayRemovedPacks(this.playRemovedPacks);
    if (packId) {
      library.setCurrentPackId(packId);
    }

    this.player.updateConfiguration(library.getBPM(), library.getKey());
  }

  private async prepareLibraryFromMetadata(metadata: MusicMetadata) {
    await this.prepareLibrary(metadata.libraryName, metadata.packId);
    return metadata;
  }
}

export default ProjectPlayer;
