import * as sourcesApi from '@cdo/apps/lab2/projects/sourcesApi';
import {isOnDefaultPack, MusicPackConfig} from '@cdo/apps/music/utils/pack';
import HttpClient from '@cdo/apps/util/HttpClient';

import {
  PLAY_MUSIC_BLOCK_TYPE,
  SONG_FIELD,
} from './blockly/blockDefinitions/playMusic';
import {isPremadeValue, PremadeSong, premadeSources} from './premadeSongs';
import {MusicProjectOption} from './redux/spriteLab2Redux';
import {collectSavedFieldValues} from './savedBlocks';
import {Scene} from './types';

interface PersonalProject {
  channel: string;
  name?: string;
  type?: string;
  updatedAt?: string;
  labConfig?: MusicPackConfig;
}

const MUSIC_PROJECT_TYPE = 'music';

/** The user's Music Lab songs kept on the default sound pack, newest first. */
export async function fetchMusicProjects(): Promise<MusicProjectOption[]> {
  const {value} = await HttpClient.fetchJson<PersonalProject[]>(
    '/api/v1/projects/personal'
  );
  return musicProjectOptions(value);
}

export function musicProjectOptions(
  projects: PersonalProject[]
): MusicProjectOption[] {
  return projects
    .filter(
      p =>
        p.type === MUSIC_PROJECT_TYPE &&
        p.channel &&
        isOnDefaultPack(p.labConfig)
    )
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .map(p => ({
      channel: p.channel,
      name: p.name || 'Untitled song',
      updatedAt: p.updatedAt,
    }));
}

/** The Music Lab projects that saved play music blocks refer to. */
export function collectSavedSongs(scenes: Scene[]): string[] {
  return collectSavedFieldValues(
    scenes,
    PLAY_MUSIC_BLOCK_TYPE,
    SONG_FIELD
  ).filter(value => value && !isPremadeValue(value));
}

// Music Lab gives most songs the same name, so the date a song was last
// saved tells them apart: "Aug 25", plus the year when not the current one.
export function savedDate(
  project: MusicProjectOption,
  today = new Date()
): string | undefined {
  const saved = project.updatedAt ? new Date(project.updatedAt) : null;
  if (!saved || isNaN(saved.getTime())) {
    return undefined;
  }
  return saved.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(saved.getFullYear() !== today.getFullYear() && {year: 'numeric'}),
  });
}

const JSON_HEADERS = {'Content-Type': 'application/json; charset=UTF-8'};

/** Saves a ready-made song as a new Music Lab project of the user's. */
export async function copyPremadeSong(
  song: PremadeSong
): Promise<MusicProjectOption> {
  const sources = premadeSources(song);
  const response = await HttpClient.post(
    '/v3/channels',
    JSON.stringify({
      name: song.name,
      projectType: MUSIC_PROJECT_TYPE,
      level: '/projects/music',
      // The user's song list reads the sound pack from here.
      labConfig: sources.labConfig,
    }),
    false,
    JSON_HEADERS
  );
  const {id, updatedAt} = await response.json();
  try {
    await sourcesApi.update(id, sources);
  } catch (e) {
    // A project with no song in it is not left in the user's projects.
    await HttpClient.delete(`/v3/channels/${id}`).catch(() => {});
    throw e;
  }
  return {channel: id, name: song.name, updatedAt};
}

export const musicProjectEditUrl = (channel: string) =>
  `/projects/music/${channel}/edit`;
