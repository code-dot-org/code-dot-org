/**
 * ProjectManager manages loading and saving projects that have a source
 * and channel component, and are indexed on a channel id (or other unique identifier).
 * It accepts a sources and channels store, which handle communication with the relevant
 * apis for loading and saving sources and channels.
 *
 * ProjectManager throttles saves to only occur once every 30 seconds, unless a force
 * save is requested. If save is called within 30 seconds of the previous save,
 * the save is queued and will be executed after the 30 second interval has passed.
 *
 * Saves never overlap. A force save (including flushSave) waits for the save in
 * flight to finish, then saves whatever changed while it ran.
 *
 * If a project manager is destroyed, the enqueued save will be cancelled, if it exists.
 */
import {convertProjectTypeToDisplayName} from '@cdo/apps/lab2/utils';
import HttpClient, {NetworkError} from '@cdo/apps/util/HttpClient';
import {
  currentLocation,
  getEnvironment,
  isProductionEnvironment,
} from '@cdo/apps/utils';

import {PROJECT_TYPES_WITH_SHARE_FILTERING} from '../constants';
import LabMetricsReporter from '../Lab2MetricsReporter';
import Lab2Registry from '../Lab2Registry';
import {ValidationError} from '../responseValidators';
import {
  Channel,
  ProjectAndSources,
  ProjectSources,
  ShareFailure,
} from '../types';

import {ChannelsStore} from './ChannelsStore';
import {getProjectThumbnailUrl, updateProjectThumbnail} from './filesApi';
import {SourcesStore} from './SourcesStore';

const {reload} = require('@cdo/apps/utils');

export interface PreparedSources {
  sources: ProjectSources;
  /** Set when the sources given have changes this save could not include.
      The sources given stay pending, and another save is queued. */
  incomplete?: boolean;
}

export type SourcesPreparer = (
  sources: ProjectSources
) => Promise<PreparedSources>;

/** A project's saved sources and its sources waiting to be saved, when both
    are certain (see getSettledSources). */
export interface SettledSources {
  /** The sources the server holds. */
  saved: ProjectSources;
  /** Newer sources waiting to be saved, if there are any. */
  waiting?: ProjectSources;
}

export type SaveTrigger = 'autosave' | 'flush' | 'unload';

export default class ProjectManager {
  private readonly channelId: string;
  private readonly sourcesStore: SourcesStore;
  private readonly channelsStore: ChannelsStore;
  private readonly metricsReporter: LabMetricsReporter;
  private nextSaveTime: number | null = null;
  private readonly saveInterval: number = 30 * 1000; // 30 seconds
  // How many in-flight saves a force save will wait out before giving up. More
  // than a couple means another caller keeps winning the race for the next save.
  private static readonly MAX_SAVE_WAITS = 3;
  private saveInProgress = false;
  // Resolves when the save currently in flight finishes.
  private saveInFlight: Promise<void> | undefined;
  private saveQueued = false;
  // When the last save succeeded, or undefined if none has yet.
  private lastSuccessfulSaveTime: number | undefined;
  private saveSuccessListeners: ((channel: Channel) => void)[] = [];
  private saveNoopListeners: ((channel?: Channel) => void)[] = [];
  private saveFailListeners: ((error: Error) => void)[] = [];
  private saveStartListeners: (() => void)[] = [];
  private sourcesPreparer: SourcesPreparer | undefined;
  // Set when a save's sources preparer returns `incomplete`, so that another
  // save follows when that save ends.
  private saveAgainNeeded = false;
  private sourcesSettledListeners: ((settled: SettledSources) => void)[] = [];
  private savesInFlightCount = 0;
  private restoringSources = false;
  // Set while lastSource may not be what the server holds: a save that
  // was reported as failed can still have been stored.
  private savedSourcesUncertain = false;
  // The last source we saved or loaded, or undefined if we have not saved a source yet.
  private lastSource: string | undefined;
  // The next source to save, or undefined if we have no source to save.
  private sourcesToSave: ProjectSources | undefined;
  // The last channel we saved or loaded, or undefined if we have not saved a channel yet.
  private lastChannel: Channel | undefined;
  // Set when a channel write fails, so the next save writes the channel again even
  // if nothing has changed since.
  private channelSaveNeeded = false;
  // Channel fields edited since the last save, or undefined if there are none.
  private pendingChannelUpdates: Partial<Channel> | undefined;
  // Id of the last timeout we set on a save, or undefined if there is no current timeout.
  // When we enqueue a save, we set a timeout to execute the save after the save interval.
  // If we force a save or destroy the ProjectManager, we clear the remaining timeout,
  // if it exists.
  private currentTimeoutId: number | undefined;
  private destroyed = false;
  // save() can be called many times after destroy(), so warn only once.
  private warnedOfSaveWhenDestroyed = false;
  private reduceChannelUpdates: boolean;
  private initialSaveComplete: boolean;
  private forceReloading: boolean;
  private isShareView: boolean | undefined;
  private thumbnailUrl: string | undefined;
  private thumbnailPngBlob: Blob | undefined;
  private forceNewVersion: boolean = false;
  private isStandaloneProjectLevel: boolean = false;

  constructor({
    sourcesStore,
    channelsStore,
    channelId,
    reduceChannelUpdates,
    isStandaloneProjectLevel,
    isShareView = false,
    metricsReporter = Lab2Registry.getInstance().getMetricsReporter(),
  }: {
    sourcesStore: SourcesStore;
    channelsStore: ChannelsStore;
    channelId: string;
    reduceChannelUpdates: boolean;
    isStandaloneProjectLevel: boolean;
    isShareView?: boolean;
    metricsReporter?: LabMetricsReporter;
  }) {
    this.channelId = channelId;
    this.sourcesStore = sourcesStore;
    this.channelsStore = channelsStore;
    this.reduceChannelUpdates = reduceChannelUpdates;
    this.initialSaveComplete = false;
    this.forceReloading = false;
    this.metricsReporter = metricsReporter;
    this.isShareView = isShareView;
    this.isStandaloneProjectLevel = isStandaloneProjectLevel;
  }

  getChannelId(): string {
    return this.channelId;
  }

  // Load the project from the sources and channels store.
  // If resetSource is true we return undefined for sources, otherwise we load the sources.
  // The lab itself handles undefined sources, generally by using the start sources instead.
  async load(resetSource?: boolean): Promise<ProjectAndSources> {
    if (this.destroyed) {
      this.throwErrorIfDestroyed('load');
    }
    const sources = resetSource ? undefined : await this.loadAndStoreSources();

    let channel: Channel;
    try {
      channel = await this.channelsStore.load(this.channelId);
    } catch (error) {
      throw new Error('Error loading channel', {cause: error});
    }

    this.lastChannel = channel;
    await this.initializeForceNewVersionState();
    // These are independent lookups; fetch them concurrently so
    // project load waits for the slowest one instead of the sum of all four.
    const [abuseScore, sharingDisabled, shareFailure, isTeacherOfProjectOwner] =
      await Promise.all([
        this.channelsStore.getAbuseScore(channel),
        this.channelsStore.getSharingDisabled(channel),
        this.getShareFailureIfFiltered(channel),
        this.channelsStore.getIsTeacherOfProjectOwner(channel),
      ]);
    this.setTitleFromChannel(channel);
    return {
      sources,
      channel,
      abuseScore,
      sharingDisabled,
      shareFailure,
      isTeacherOfProjectOwner,
    };
  }

  // Fetch the share-filter result for project types the server filters;
  // resolves to null for everything else.
  private async getShareFailureIfFiltered(
    channel: Channel
  ): Promise<ShareFailure | null> {
    if (!PROJECT_TYPES_WITH_SHARE_FILTERING.includes(channel.projectType)) {
      return null;
    }
    try {
      return await this.channelsStore.getShareFailure(channel);
    } catch (error) {
      // Fail silently, matching server behavior.
      this.metricsReporter.logWarning(
        'Unable to fetch share failure status. Defaulting to no failure.'
      );
      return null;
    }
  }

  // Restore the given version of the project. This will call restore on the sources store
  // and then load and return the updated sources.
  async restoreSources(versionId: string): Promise<ProjectSources | undefined> {
    if (this.destroyed) {
      this.throwErrorIfDestroyed('restore');
    }
    // Flush the enqueued save, if it exists, before restoring.
    await this.flushSave();
    this.restoringSources = true;
    try {
      try {
        await this.sourcesStore.restore(this.channelId, versionId);
      } catch (e) {
        throw new Error('Error restoring sources', {cause: e});
      }
      // Now that we've restored to the previous version, loading sources
      // will load the newly-restored version.
      const sources = await this.loadAndStoreSources();
      return sources;
    } catch (e) {
      // lastSource may not be what the server holds: a restore reported as
      // failed can still have been stored, and when the load after a restore
      // fails, lastSource is still the older version.
      this.savedSourcesUncertain = true;
      throw e;
    } finally {
      this.restoringSources = false;
      this.executeSourcesSettledListeners();
    }
  }

  /**
   * Load the sources for this project. If a versionId is provided, load that version, otherwise
   * load the latest version. The sources are not stored by the Project Manager.
   * @param versionId Optional version id to load. If not provided, the latest version is loaded.
   * @returns sources for the project.
   */
  async loadSources(versionId?: string) {
    let sources: ProjectSources | undefined;
    try {
      sources = await this.sourcesStore.load(this.channelId, versionId);
    } catch (error) {
      // If there was a validation error or sourceResponse is a 404 (not found),
      // we still want to load the channel. In the case of a validation error,
      // we will default to empty sources. Source can return not found if the project
      // is new. If neither of these cases, throw the error.
      if (error instanceof ValidationError) {
        this.metricsReporter.logWarning(
          `Error validating sources (${error.message}). Defaulting to empty sources.`
        );
      } else if (
        error instanceof NetworkError &&
        (error as NetworkError).response.status === 404
      ) {
        // This is expected if the project is new. Default to empty sources.
      } else {
        throw new Error('Error loading sources', {cause: error});
      }
    }
    return sources;
  }

  hasUnsavedChanges(): boolean {
    return this.sourceChanged();
  }

  // Shut down this project manager. All we do here is clear the existing
  // timeout, if it exists.
  destroy(): void {
    this.resetSaveState();
    this.destroyed = true;
  }

  // Save any enqueued unsaved changes, then destroy the project manager.
  async cleanUp() {
    await this.flushSave();
    this.destroy();
  }

  /**
   * Enqueue a save to happen in the next saveInterval, unless a force save is requested.
   * If a save is already enqueued, update this.sourceToSave with the given source.
   * @param sources ProjectSources: the source to save.
   * @param forceSave boolean: if the save should happen immediately
   * @param forceNewVersion boolean: if the save should create a new version
   * @param trigger SaveTrigger: what started this save, reported with failures.
   * @returns a promise that resolves to a Response. If the save is successful, the response
   * will be empty, otherwise it will contain failure information.
   */
  async save(
    sources: ProjectSources,
    forceSave = false,
    forceNewVersion = false,
    skipSourcesChangedCheck = false,
    trigger: SaveTrigger = 'autosave'
  ) {
    if (this.destroyed) {
      // If we have already been destroyed, don't attempt to save.
      this.resetSaveState();
      if (!this.warnedOfSaveWhenDestroyed) {
        this.warnedOfSaveWhenDestroyed = true;
        this.metricsReporter.logWarning(
          'Tried to save, but the Project Manager was destroyed.'
        );
      }
      return this.getNoopResponseAndSendSaveNoopEvent();
    }
    this.sourcesToSave = sources;
    return await this.enqueueSaveOrSave(
      forceSave,
      forceNewVersion,
      skipSourcesChangedCheck,
      trigger
    );
  }

  /**
   * Force save the last sourcesToSave, if it exists. If a save is already in flight,
   * we wait for it to finish and then save anything that changed while it ran,
   * so the returned promise resolves only once the pending changes have been written.
   * @returns a promise that resolves to a Response. If the save is successful, the response
   * will be empty, otherwise it will contain failure information.
   */
  async flushSave(forceNewVersion = false, trigger: SaveTrigger = 'flush') {
    if (this.destroyed) {
      // If we have already been destroyed, don't attempt to save.
      this.resetSaveState();
      return this.getNoopResponseAndSendSaveNoopEvent();
    }
    return await this.enqueueSaveOrSave(
      /* forceSave */ true,
      forceNewVersion,
      /* skipSourcesChangedCheck */ false,
      trigger
    );
  }

  /**
   * Rename the current project. Default to saving immediately.
   * @param name new name for the project.
   * @param forceSave Whether or not to save immediately. Default to true, because
   * renames are done in response to a user action.
   * @returns a promise that resolves to a Response. If the rename is successful, the response
   * will be empty, otherwise it will contain failure information.
   */
  async rename(name: string, forceSave = true) {
    if (this.destroyed || !this.lastChannel) {
      // If we have already been destroyed or the channel does not exist,
      // don't attempt to rename.
      return this.getNoopResponseAndSendSaveNoopEvent();
    }
    // Build a new object rather than mutating the pending updates: saveHelper tells
    // "still pending" from "already saved" by identity.
    this.pendingChannelUpdates = {...this.pendingChannelUpdates, name};
    this.setTitleFromChannel({
      ...this.lastChannel,
      ...this.pendingChannelUpdates,
    });
    return await this.enqueueSaveOrSave(forceSave, /* forceNewVersion */ false);
  }

  async updateChannel(channelUpdates: Partial<Channel>, forceSave = false) {
    if (this.destroyed || !this.lastChannel) {
      // If we have already been destroyed or the channel does not exist,
      // don't attempt to update.
      return this.getNoopResponseAndSendSaveNoopEvent();
    }
    this.pendingChannelUpdates = {
      ...this.pendingChannelUpdates,
      ...channelUpdates,
    };
    return await this.enqueueSaveOrSave(forceSave, /* forceNewVersion */ false);
  }

  /**
   * Returns a share URL for the current project.
   *
   * Share URLs can vary by application environment and project type.  For most
   * project types the share URL is the same as the project edit and view URLs,
   * but has no action appended to the project's channel ID. Weblab is a special
   * case right now, because it shares projects to codeprojects.org.
   *
   * This function depends on the document location to determine the current
   * application environment.
   *
   * @returns {string} Fully-qualified share URL for the current project.
   */
  getShareUrl() {
    if (!this.lastChannel || !this.lastChannel.projectType) {
      return null;
    }
    const location = currentLocation();
    // This will not work for web lab, but we will likely not move web lab to use ProjectManager.
    return (
      location.origin +
      '/projects/' +
      this.lastChannel.projectType +
      '/' +
      this.channelId
    );
  }

  getProjectType() {
    return this.lastChannel?.projectType;
  }

  redirectToRemix() {
    this.throwErrorIfDestroyed('redirectToRemix');
    if (!this.lastChannel || !this.lastChannel.projectType) {
      this.logAndThrowError('Cannot remix without channel');
      return;
    }
    this.channelsStore.redirectToRemix(this.lastChannel);
  }

  /** Saves what is unsaved, then leaves for a remix of the project. A save
      that fails is thrown instead, since the remix would miss the student's
      latest work; the save reports failure only through its listeners. */
  async saveAndRemix() {
    let failure: Error | undefined;
    const noteFailure = (error: Error) => {
      failure = error;
    };
    this.saveFailListeners.push(noteFailure);
    try {
      await this.flushSave();
    } finally {
      this.saveFailListeners = this.saveFailListeners.filter(
        listener => listener !== noteFailure
      );
    }
    if (failure) {
      throw new Error('The save before the remix failed', {cause: failure});
    }
    this.redirectToRemix();
  }

  redirectToView() {
    this.throwErrorIfDestroyed('redirectToView');
    if (!this.lastChannel || !this.lastChannel.projectType) {
      this.logAndThrowError('Cannot view without channel');
      return;
    }
    this.channelsStore.redirectToView(this.lastChannel);
  }

  /**
   * Publish the current channel.
   */
  publish() {
    this.publishHelper(true);
  }

  /**
   * Unpublish the current channel.
   */
  unpublish() {
    this.publishHelper(false);
  }

  async getVersionList(includeComments: boolean = false) {
    return await this.sourcesStore.getVersionList(
      this.channelId,
      includeComments
    );
  }

  addSaveSuccessListener(listener: (channel: Channel) => void) {
    this.saveSuccessListeners.push(listener);
  }

  addSaveNoopListener(listener: (channel?: Channel) => void) {
    this.saveNoopListeners.push(listener);
  }

  addSaveFailListener(listener: (error: Error) => void) {
    this.saveFailListeners.push(listener);
  }

  /**
   * Sets the step that a save runs on its sources just before writing them,
   * for a lab that stores part of a project elsewhere first, such as image
   * files. The save writes the sources the step returns, or nothing when the
   * step reports them `incomplete` and they are already saved. A step that
   * throws fails the save. A manager has one step: setting another replaces
   * it. The step runs only in a save whose sources have changed, so a lab
   * with something to store must change the sources to have it run.
   */
  setSourcesPreparer(preparer: SourcesPreparer | undefined) {
    this.sourcesPreparer = preparer;
  }

  hasSourcesPreparer(): boolean {
    return !!this.sourcesPreparer;
  }

  /**
   * The sources the server holds for this project and the sources waiting
   * to be saved, or undefined while the manager cannot be sure what the
   * server holds. A save or a restore reported as failed can still have been
   * stored, so this stays undefined after one until a sources save succeeds
   * or the latest sources are loaded. A lab that sets the saved sources
   * itself with setLastSource must pass the sources the server holds.
   */
  getSettledSources(): SettledSources | undefined {
    if (
      this.destroyed ||
      this.savesInFlightCount > 0 ||
      this.restoringSources ||
      this.savedSourcesUncertain ||
      this.lastSource === undefined
    ) {
      return undefined;
    }
    return {
      saved: JSON.parse(this.lastSource) as ProjectSources,
      waiting: this.sourcesToSave,
    };
  }

  /**
   * Adds a listener called with the settled sources each time a save or a
   * restore finishes and leaves them certain (see getSettledSources).
   */
  addSourcesSettledListener(listener: (settled: SettledSources) => void) {
    this.sourcesSettledListeners.push(listener);
  }

  private executeSourcesSettledListeners() {
    const settled = this.getSettledSources();
    if (!settled) {
      return;
    }
    this.sourcesSettledListeners.forEach(listener => {
      try {
        listener(settled);
      } catch (error) {
        this.metricsReporter.logError(
          'Error in a sources settled listener',
          error as Error
        );
      }
    });
  }

  addSaveStartListener(listener: () => void) {
    this.saveStartListeners.push(listener);
  }

  getCurrentVersionId(): string | null {
    return this.sourcesStore.getCurrentVersionId();
  }

  /**
   * Create a named commit: force-flush any pending sources as a new version,
   * then record the comment against that version. Subsequent saves start a
   * fresh version so the committed one stays intact.
   */
  async createCommit(description: string): Promise<void> {
    this.throwErrorIfDestroyed('createCommit');
    await this.flushSave(/* forceNewVersion */ true);
    const versionId = this.getCurrentVersionId();
    if (!versionId) {
      throw new Error(
        'Cannot create a commit: the project has no saved version'
      );
    }
    const payload = {
      storage_id: this.channelId,
      version_id: versionId,
      comment: description,
    };
    await HttpClient.post('/project_commits', JSON.stringify(payload), true, {
      'Content-Type': 'application/json; charset=UTF-8',
    });
    this.setForceNewVersion(true);
  }

  getForceNewVersion(): boolean {
    return this.forceNewVersion;
  }

  setForceNewVersion(value: boolean): void {
    this.forceNewVersion = value;
  }

  /**
   * Initialize the forceNewVersion value by checking if the current version has a comment.
   * If the current version has a comment, we set forceNewVersion to true.
   * This is used to prevent overwriting a version that has a comment.
   * @returns void
   */
  private async initializeForceNewVersionState(): Promise<void> {
    const currentVersionId = this.getCurrentVersionId();
    if (!currentVersionId) {
      this.setForceNewVersion(false);
      return;
    }

    try {
      const versionList = await this.getVersionList(true); // include comments
      const currentVersion = versionList.find(
        v => v.versionId === currentVersionId
      );
      const hasComment = !!currentVersion?.comment?.trim();
      this.setForceNewVersion(hasComment);
    } catch (error) {
      // If we can't fetch version list, assume no comment.
      this.metricsReporter.logWarning(
        `Failed to initialize comment state because we couldn't fetch the version list: ${error}`
      );
      this.setForceNewVersion(false);
    }
  }

  isForceReloading(): boolean {
    return this.forceReloading;
  }

  setLastSource(lastSource: ProjectSources) {
    this.lastSource = JSON.stringify(lastSource);
  }

  getLastSource() {
    return this.lastSource
      ? (JSON.parse(this.lastSource) as ProjectSources)
      : undefined;
  }

  getLastChannel() {
    return this.lastChannel;
  }

  getShouldCaptureThumbnail() {
    return this.channelId && this.lastChannel?.isOwner && !this.isShareView;
  }

  setThumbnail(pngBlob: Blob) {
    this.thumbnailPngBlob = pngBlob;
    this.thumbnailUrl = getProjectThumbnailUrl(this.channelId);
  }

  /**
   * Uploads a thumbnail image to the thumbnail path via the files API.
   */
  async saveThumbnail() {
    if (this.thumbnailUrl && this.thumbnailPngBlob) {
      try {
        updateProjectThumbnail(this.channelId, this.thumbnailPngBlob);
      } catch (e) {
        this.metricsReporter.logWarning('Failed to save thumbnail.');
        return;
      }
    } else {
      return Promise.resolve();
    }
  }

  /**
   * Helper function to save a project, called either after a timeout or directly by save().
   * On a save, we check if there are unsaved changes to the source or channel.
   * If there are none, we can skip the save. If only the channel changed, we can
   * skip saving the source.
   * Only if the source save succeeds do we update the channel, as the
   * channel is metadata about the project and we don't want to save it unless the source
   * save succeeded.
   * @param forceNewVersion boolean: If the save should create a new version.
   * @param skipSourcesChangedCheck boolean: If true, we will save the source even if it has not changed.
   * @param trigger SaveTrigger: what started this save, reported with failures.
   * @returns a Promise<void> that resolves when the save is complete or when the save fails.
   * Listeners are notified of save status throughout the process.
   */
  private async saveHelper(
    forceNewVersion: boolean,
    skipSourcesChangedCheck: boolean,
    trigger: SaveTrigger
  ): Promise<void> {
    // We can't save without a last channel or last source.
    // We also know we don't need to save if we have no sources to save, no pending
    // channel edits, and no channel write owed from an earlier failure.
    // We also cannot save if the user is not the owner of this project.
    if (
      !this.lastChannel ||
      !this.lastChannel.isOwner ||
      !(
        this.sourcesToSave ||
        this.pendingChannelUpdates ||
        this.channelSaveNeeded
      )
    ) {
      this.executeSaveNoopListeners(this.lastChannel);
      return;
    }
    this.resetSaveState();
    this.saveInProgress = true;
    this.nextSaveTime = Date.now() + this.saveInterval;
    this.executeSaveStartListeners();
    const sourceChanged = this.sourceChanged();
    const channelChanged = this.channelChanged();
    const sourcesBeingSaved = this.sourcesToSave;
    const channelUpdatesBeingSaved = this.pendingChannelUpdates;
    // If neither source nor channel has actually changed, no need to save again
    // unless skipSourcesChangedCheck is true or a failed channel write is owed a retry.
    if (
      !sourceChanged &&
      !channelChanged &&
      !this.channelSaveNeeded &&
      !skipSourcesChangedCheck
    ) {
      this.saveInProgress = false;
      // We can clear sourcesToSave since they have not changed.
      this.sourcesToSave = undefined;
      this.executeSaveNoopListeners(this.lastChannel);
      return;
    }
    // The sources written, which a sources preparer may have changed.
    let sourcesSaved = sourcesBeingSaved;
    let incomplete = false;
    if (sourcesBeingSaved && (sourceChanged || skipSourcesChangedCheck)) {
      try {
        const prepared = this.sourcesPreparer
          ? await this.sourcesPreparer(sourcesBeingSaved)
          : {sources: sourcesBeingSaved};
        sourcesSaved = prepared.sources;
        incomplete = !!prepared.incomplete;
        if (incomplete) {
          this.saveAgainNeeded = true;
        }
        if (
          incomplete &&
          !skipSourcesChangedCheck &&
          !channelChanged &&
          !this.channelSaveNeeded &&
          !this.savedSourcesUncertain &&
          JSON.stringify(prepared.sources) === this.lastSource
        ) {
          // The prepared sources match what is already saved, so nothing is
          // written. The part the preparer left out is tried again by the
          // save that follows this one.
          this.saveInProgress = false;
          this.executeSaveNoopListeners(this.lastChannel);
          return;
        }
        await this.sourcesStore.save(
          this.channelId,
          prepared.sources,
          this.lastChannel.projectType,
          forceNewVersion || this.getForceNewVersion()
        );
        if (this.thumbnailPngBlob) {
          await this.saveThumbnail();
          this.thumbnailPngBlob = undefined;
        }
      } catch (error) {
        let errorToReport: Error;
        if (error instanceof Error) {
          errorToReport = error as Error;
        } else {
          errorToReport = new Error('Unknown error occurred');
        }
        this.savedSourcesUncertain = true;
        this.onSaveFail(
          'Error saving sources',
          errorToReport,
          'sources',
          trigger,
          sourcesBeingSaved
        );
        return;
      }
      this.lastSource = JSON.stringify(sourcesSaved);
      this.savedSourcesUncertain = false;

      // If we created a new version (not replacing existing), then we reset the forceNewVersion to false.
      if (forceNewVersion || this.getForceNewVersion()) {
        this.setForceNewVersion(false);
      }
    }

    // Normally, reduceChannelUpdates is false and we update the channel
    // metadata every time source code is saved. When in emergency mode,
    // reduceChannelUpdates is true for HoC levels and we only update
    // channel metadata on the initial save to reduce write pressure on
    // the database. The main user-visible effect of this is that the
    // project's 'last saved' time shown in the UI may be inaccurate for
    // all projects that were saved while emergency mode was active.

    if (!this.reduceChannelUpdates || !this.initialSaveComplete) {
      // As long as we are not in emergency mode, always save the channel,
      // as either the channel has changed and/or the source changed.
      // Even if only the source changed, we still update the channel to modify the last
      // updated time.
      // Merge onto the channel as it stands now, not the one the edits were made
      // against: a save that finished in the meantime may have added fields to it.
      let channelUpdate = channelUpdatesBeingSaved
        ? {...this.lastChannel, ...channelUpdatesBeingSaved}
        : this.lastChannel;

      // If the sources contain a labConfig entry, then also save this to the
      // channel, which means that the labConfig entry will also be saved in the
      // Project model in the database, specifically inside the value field JSON.
      if (sourcesSaved?.labConfig) {
        channelUpdate = {
          ...channelUpdate,
          labConfig: sourcesSaved.labConfig,
        };
      }

      if (this.thumbnailUrl && !this.lastChannel?.thumbnailUrl) {
        channelUpdate = {
          ...channelUpdate,
          thumbnailUrl: this.thumbnailUrl,
        };
      }

      let channelResponse;
      try {
        channelResponse = await this.channelsStore.save(channelUpdate);
      } catch (error) {
        // Leave the edits pending so a later save retries them, unless newer edits
        // have already taken their place. Newer edits are built on top of these, so
        // they carry them along.
        this.pendingChannelUpdates ??= channelUpdatesBeingSaved;
        this.channelSaveNeeded = true;
        this.onSaveFail(
          'Error saving channel',
          error as Error,
          'channel',
          trigger
        );
        return;
      }
      const channelSaveResponse = await channelResponse.json();
      this.lastChannel = channelSaveResponse as Channel;
      this.channelSaveNeeded = false;
    }

    this.saveInProgress = false;
    // Anything that changed while we were saving stays pending for the next save.
    if (this.sourcesToSave === sourcesBeingSaved && !incomplete) {
      this.sourcesToSave = undefined;
    }
    if (this.pendingChannelUpdates === channelUpdatesBeingSaved) {
      this.pendingChannelUpdates = undefined;
    }
    this.executeSaveSuccessListeners(this.lastChannel);
    this.initialSaveComplete = true;
    this.lastSuccessfulSaveTime = Date.now();
    this.metricsReporter.publishMetric('Lab2.ProjectSaveSuccess', 1, 'Count');
  }

  private onSaveFail(
    errorMessage: string,
    error: Error,
    type: string,
    trigger: SaveTrigger,
    sources?: ProjectSources
  ) {
    this.saveInProgress = false;
    this.executeSaveFailListeners(error);
    if (error.message.includes('409') || error.message.includes('401')) {
      // If this is a conflict or the user has somehow become unauthorized,
      // we need to reload the page.
      // We set forceReloading to true so the client can skip
      // showing the user a dialog before reload.
      this.forceReloading = true;
      this.metricsReporter.logWarning(`${error.message}. Reloading page.`);
      const errorType = error.message.includes('409')
        ? 'conflict'
        : 'unauthorized';
      this.metricsReporter.publishMetric(
        'Lab2.ProjectSaveFailureClient',
        1,
        'Count',
        [
          {name: 'SaveType', value: type},
          {name: 'ErrorType', value: errorType},
        ]
      );
      reload();
    } else if (error.message.includes('413')) {
      // Log 413s as warnings. The save fail listener should handle these errors and labs should
      // show a reasonable error message to the user.
      this.metricsReporter.logWarning('Project too large to save');
    } else {
      // Otherwise, we log the error, including the message as details.
      this.metricsReporter.logError(errorMessage, error, {
        message: error.message,
        saveTrigger: trigger,
        visibilityState: document.visibilityState,
        navigatorOnline: navigator.onLine,
        msSinceLastSuccessfulSave: this.lastSuccessfulSaveTime
          ? Date.now() - this.lastSuccessfulSaveTime
          : undefined,
        payloadBytes: sources
          ? ProjectManager.payloadBytes(sources)
          : undefined,
      });
      this.metricsReporter.publishMetric(
        'Lab2.ProjectSaveFailure',
        1,
        'Count',
        [
          {name: 'SaveType', value: type},
          {name: 'SaveTrigger', value: trigger},
        ]
      );
    }
  }

  // Returns the size of the save payload on the wire.
  private static payloadBytes(sources: ProjectSources): number {
    return new TextEncoder().encode(JSON.stringify(sources)).length;
  }

  private canSave(forceSave: boolean): boolean {
    if (this.saveInProgress) {
      return false;
    } else if (forceSave) {
      // If this is a force save, don't wait until the next save time.
      return true;
    } else if (this.nextSaveTime) {
      return this.nextSaveTime <= Date.now();
    }

    return true;
  }

  /**
   * Start the queued save once the save in flight, if any, has finished, so
   * an older save is never stored after a newer one.
   */
  private runQueuedSave(
    forceNewVersion: boolean,
    skipSourcesChangedCheck: boolean,
    trigger: SaveTrigger
  ): void {
    // Another save has taken the queued save's place.
    if (this.destroyed || !this.saveQueued) {
      return;
    }
    if (this.saveInProgress && this.saveInFlight) {
      void this.saveInFlight.then(() =>
        this.runQueuedSave(forceNewVersion, skipSourcesChangedCheck, trigger)
      );
      return;
    }
    this.runSave(forceNewVersion, skipSourcesChangedCheck, trigger);
  }

  /**
   * Start a save, tracking it so a later force save can wait for it to finish.
   * @returns the save promise, which rejects only on an unexpected failure;
   * saveHelper reports the failures it expects to its listeners itself.
   */
  private runSave(
    forceNewVersion: boolean,
    skipSourcesChangedCheck: boolean,
    trigger: SaveTrigger
  ): Promise<void> {
    this.savesInFlightCount++;
    const save = this.saveHelper(
      forceNewVersion,
      skipSourcesChangedCheck,
      trigger
    )
      .catch(error => {
        // An unexpected throw would otherwise leave saveInProgress set and wedge
        // every later save.
        this.saveInProgress = false;
        throw error;
      })
      .finally(() => {
        this.savesInFlightCount--;
        this.executeSourcesSettledListeners();
        if (this.saveAgainNeeded) {
          this.saveAgainNeeded = false;
          if (!this.destroyed) {
            void this.enqueueSaveOrSave(false, false).catch(() => undefined);
          }
        }
      });
    this.saveInFlight = save.catch(() => undefined);
    return save;
  }

  /**
   * Wait for the save in flight to finish. That save may be writing sources we
   * have since edited, and we cannot start another until it completes.
   * Bounded by MAX_SAVE_WAITS so losing the race for the next save repeatedly
   * cannot spin here.
   */
  private async waitForSaveInFlight(): Promise<void> {
    for (let attempt = 0; attempt < ProjectManager.MAX_SAVE_WAITS; attempt++) {
      if (!this.saveInProgress || !this.saveInFlight) {
        return;
      }
      await this.saveInFlight;
    }
  }

  // Check if we can save immediately. If a save is in progress, we must wait. Otherwise,
  // if forceSave is true or it has been at least 30 seconds since our last save,
  // initiate a save.
  // If forceNewVersion is true, we will create a new version on save.
  // If skipSourcesChangedCheck is true, we will save the source even if it has not changed.
  // If we cannot save now, enqueue a save if one has not already been enqueued and
  // return a noop response.
  private async enqueueSaveOrSave(
    forceSave: boolean,
    forceNewVersion: boolean,
    skipSourcesChangedCheck: boolean = false,
    trigger: SaveTrigger = 'autosave'
  ) {
    if (forceSave) {
      // A force save must land before we return, so wait out any save already in
      // flight instead of deferring to the next save interval.
      await this.waitForSaveInFlight();
      if (this.destroyed) {
        this.resetSaveState();
        return this.getNoopResponseAndSendSaveNoopEvent();
      }
    }
    if (!this.canSave(forceSave)) {
      if (!this.saveQueued) {
        // enqueue a save
        this.saveQueued = true;
        this.currentTimeoutId = window.setTimeout(
          () => {
            this.runQueuedSave(
              forceNewVersion,
              skipSourcesChangedCheck,
              trigger
            );
          },
          this.nextSaveTime ? this.nextSaveTime - Date.now() : this.saveInterval
        );
      }
      if (this.saveInProgress) {
        // We deferred this save because one is still running, so we are not
        // done saving. Reporting a noop here would tell listeners the project
        // is up to date while a save is in flight and newer changes are queued.
        return this.getNoopResponse();
      }
      return this.getNoopResponseAndSendSaveNoopEvent();
    } else {
      // if we can save immediately, initiate a save now. This is an async
      // request.
      return await this.runSave(
        forceNewVersion,
        skipSourcesChangedCheck,
        trigger
      );
    }
  }

  private getNoopResponse() {
    return new Response(null, {status: 304});
  }

  private getNoopResponseAndSendSaveNoopEvent() {
    const noopResponse = this.getNoopResponse();
    this.executeSaveNoopListeners(this.lastChannel);
    return noopResponse;
  }

  private sourceChanged(): boolean {
    if (!this.sourcesToSave) {
      return false;
    }
    return this.lastSource !== JSON.stringify(this.sourcesToSave);
  }

  // Whether the pending edits would actually change the channel. An edit that
  // sets a field to the value it already has does not count as a change.
  private channelChanged(): boolean {
    if (!this.pendingChannelUpdates || !this.lastChannel) {
      return false;
    }
    return (
      JSON.stringify(this.lastChannel) !==
      JSON.stringify({...this.lastChannel, ...this.pendingChannelUpdates})
    );
  }

  private resetSaveState(): void {
    if (this.currentTimeoutId !== undefined) {
      window.clearTimeout(this.currentTimeoutId);
      this.currentTimeoutId = undefined;
    }
    this.saveQueued = false;
  }

  private throwErrorIfDestroyed(actionName: string) {
    if (this.destroyed) {
      this.logAndThrowError(
        `Tried to ${actionName}, but the Project Manager was destroyed.`
      );
    }
  }

  private logAndThrowError(errorMessage: string) {
    const error = new Error(errorMessage);
    this.metricsReporter.logError(errorMessage, error);
    throw error;
  }

  /**
   * Helper for publish and unpublish methods, since they are so similar.
   * Either publishes or unpublishes lastChannel, depending on the publish parameter.
   * If this ProjectManager has been destroyed, or we're missing a channel, this method
   * will throw an error.
   * @param publish true if we should publish, false is we should unpublish
   * @returns a Promise that resolves when the publish/unpublish is complete
   */
  private async publishHelper(publish: boolean) {
    const actionType = publish ? 'publish' : 'unpublish';
    this.throwErrorIfDestroyed(actionType);
    if (!this.lastChannel || !this.lastChannel.projectType) {
      this.logAndThrowError(`Cannot ${actionType} without channel`);
      return;
    }
    if (publish) {
      return this.channelsStore.publish(this.lastChannel);
    } else {
      return this.channelsStore.unpublish(this.lastChannel);
    }
  }

  /**
   * Load the sources for the given version id, or the latest version if no version id is provided.
   * These sources are stored as lastSource, so any future changes to the sources will be compared
   * to these sources.
   * @param versionId Optional version id to load. If not provided, the latest version is loaded.
   * @returns sources for the project.
   */
  private async loadAndStoreSources(versionId?: string) {
    const sources = await this.loadSources(versionId);
    this.lastSource = JSON.stringify(sources);
    if (versionId === undefined) {
      this.savedSourcesUncertain = false;
    }
    return sources;
  }

  /**
   * Set the title of the page based on the channel name. We only do this for standalone project levels.
   * The title format is:
   * {channel.name} - {project type display name} - CodeAI [{environment}]. If we are on production,
   * we omit the environment suffix, and if we don't have a project type display name, we omit that as well.
   * @param channel
   */
  private setTitleFromChannel(channel: Channel) {
    if (channel.name && this.isStandaloneProjectLevel) {
      const currentEnvironment = getEnvironment();
      const environmentSuffix =
        isProductionEnvironment() || !currentEnvironment
          ? ''
          : ` [${currentEnvironment}]`;
      const projectName = convertProjectTypeToDisplayName(channel.projectType);
      const projectString = projectName ? `${projectName} - ` : '';
      document.title = `${channel.name} - ${projectString}CodeAI${environmentSuffix}`;
    }
    // Otherwise, we will use the default document title from the server.
  }

  // LISTENERS
  private executeSaveSuccessListeners(channel: Channel) {
    this.saveSuccessListeners.forEach(listener => listener(channel));
  }

  private executeSaveNoopListeners(channel?: Channel) {
    this.saveNoopListeners.forEach(listener => listener(channel));
  }

  private executeSaveFailListeners(error: Error) {
    this.saveFailListeners.forEach(listener => listener(error));
  }

  private executeSaveStartListeners() {
    this.saveStartListeners.forEach(listener => listener());
  }
}
