import * as channelsApi from '@cdo/apps/lab2/projects/channelsApi';
import {SourcesStore} from '@cdo/apps/lab2/projects/SourcesStore';
import {ProjectSources} from '@cdo/apps/lab2/types';
import {isOnDefaultPack} from '@cdo/apps/music/utils/pack';
import {isNetworkError} from '@cdo/apps/util/HttpClient';

import {premadeSongFor, premadeSources} from './premadeSongs';

const NOT_FOUND = 404;
// A block's saved value goes into request paths, so it must match this.
const CHANNEL_ID = /^[\w-]+$/;

/**
 * A song's sources, or null when the song is not allowed in a game: the
 * project is deleted, its owner cannot share, or it is not on the default
 * sound pack.
 */
export async function loadSongSources(
  value: string,
  sourcesStore = new SourcesStore('music')
): Promise<ProjectSources | null> {
  const premade = premadeSongFor(value);
  if (premade) {
    return premadeSources(premade);
  }
  if (!CHANNEL_ID.test(value)) {
    return null;
  }
  const [sources, sharingDisabled] = await Promise.all([
    sourcesStore.load(value).catch(e => {
      if (isNetworkError(e) && e.response.status === NOT_FOUND) {
        return null;
      }
      throw e;
    }),
    channelsApi.fetchSharingDisabled(value).catch(() => true),
  ]);
  if (!sources || sharingDisabled || !isOnDefaultPack(sources.labConfig)) {
    return null;
  }
  return sources;
}
