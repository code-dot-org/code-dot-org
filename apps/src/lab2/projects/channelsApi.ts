/**
 * API for getting and updating channels via the code.org dashboard. A channel contains
 * metadata about a project.
 */

import HttpClient from '@cdo/apps/util/HttpClient';

import {SAVE_REQUEST_TIMEOUT_MS} from '../constants';
import {Channel, ShareFailure} from '../types';

const rootUrl = '/v3/channels';

export async function get(channelId: string): Promise<Channel> {
  const {value} = await HttpClient.fetchJson<Channel>(
    `${rootUrl}/${channelId}`
  );
  return value;
}

export async function update(channel: Channel): Promise<Response> {
  return HttpClient.post(
    `${rootUrl}/${channel.id}`,
    JSON.stringify(channel),
    false,
    {
      'Content-Type': 'application/json; charset=UTF-8',
    },
    SAVE_REQUEST_TIMEOUT_MS
  );
}

export async function publish(channel: Channel): Promise<Response> {
  return HttpClient.post(
    `${rootUrl}/${channel.id}/publish/${channel.projectType}`,
    '',
    false
  );
}

export async function unpublish(channel: Channel): Promise<Response> {
  return HttpClient.post(`${rootUrl}/${channel.id}/unpublish`, '', false);
}

export async function fetchAbuseScore(channelId: string): Promise<number> {
  const {value} = await HttpClient.fetchJson<{abuse_score: number}>(
    `${rootUrl}/${channelId}/abuse`
  );
  return value.abuse_score;
}

export async function fetchSharingDisabled(
  channelId: string
): Promise<boolean> {
  const {value} = await HttpClient.fetchJson<{sharing_disabled: boolean}>(
    `${rootUrl}/${channelId}/sharing_disabled`
  );
  return value.sharing_disabled;
}

export async function fetchShareFailure(
  channelId: string
): Promise<ShareFailure | null> {
  const {value} = await HttpClient.fetchJson<{
    // Null for a non-English viewer: viewer_language_only skips the English check.
    share_failure: ShareFailure | false | null;
    intl_share_failure: ShareFailure | false | null;
    language: string;
  }>(`${rootUrl}/${channelId}/share-failure?viewer_language_only=true`);
  const failure =
    value.language === 'en' ? value.share_failure : value.intl_share_failure;
  return failure || null;
}

export async function fetchIsTeacherOfProjectOwner(
  channelId: string
): Promise<boolean> {
  const {value} = await HttpClient.fetchJson<{
    is_teacher_of_project_owner: boolean;
  }>(`${rootUrl}/${channelId}/is_teacher_of_project_owner`);
  return value.is_teacher_of_project_owner;
}
