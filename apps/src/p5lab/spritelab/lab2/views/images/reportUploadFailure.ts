import cookies from 'js-cookie';

import {environmentSpecificCookieName} from '@cdo/apps/code-studio/utils';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import {getStore} from '@cdo/apps/redux';
import {SignInState} from '@cdo/apps/templates/currentUserRedux';
import {NetworkError} from '@cdo/apps/util/HttpClient';

const CURRENT_USER_TIMEOUT_MS = 3000;

/** How the browser's current sign-in compares with the one the page loaded
    with. */
export type SignInChange =
  | 'unchanged'
  | 'otherAccount'
  | 'signedOut'
  | 'signedIn'
  | 'unknown';

/** How the browser's `storage_id` cookie compares with the one it had when
    the level's project loaded. */
export type ProjectCookieChange =
  | 'none'
  | 'same'
  | 'changed'
  | 'added'
  | 'missing';

export interface UploadFailure {
  picture: 'generated' | 'uploaded' | 'drawn';
  reason: string;
  error?: unknown;
  /** For a drawn picture: whether the image already had a stored file. */
  hadFile?: boolean;
}

const projectCookie = () =>
  cookies.get(environmentSpecificCookieName('storage_id'));

let cookieAtLevelLoad: string | undefined;

/** Call after the level's project has loaded. A signed-out browser with no
    cookie gets one from the server during that load. */
export function rememberProjectCookie(): void {
  cookieAtLevelLoad = projectCookie();
}

function projectCookieChange(): ProjectCookieChange {
  const cookie = projectCookie();
  if (cookieAtLevelLoad === undefined) {
    return cookie === undefined ? 'none' : 'added';
  }
  if (cookie === undefined) {
    return 'missing';
  }
  return cookie === cookieAtLevelLoad ? 'same' : 'changed';
}

async function signInChange(): Promise<SignInChange> {
  const {signInState, userId} = getStore().getState().currentUser;
  if (signInState === SignInState.Unknown) {
    return 'unknown';
  }
  const wasSignedIn = signInState === SignInState.SignedIn;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CURRENT_USER_TIMEOUT_MS);
  try {
    const response = await fetch('/api/v1/users/current', {
      signal: controller.signal,
    });
    if (!response.ok) {
      return 'unknown';
    }
    const user = await response.json();
    if (!user.is_signed_in) {
      return wasSignedIn ? 'signedOut' : 'unchanged';
    }
    if (!wasSignedIn) {
      return 'signedIn';
    }
    // The page can know it is signed in before it knows as whom.
    if (!userId) {
      return 'unknown';
    }
    return user.id === userId ? 'unchanged' : 'otherAccount';
  } catch (e) {
    return 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

export default async function reportUploadFailure({
  picture,
  reason,
  error,
  hadFile,
}: UploadFailure): Promise<void> {
  const state = getStore().getState();
  const status =
    error instanceof NetworkError ? error.response.status : undefined;
  // The store, the project properties and the cookie comparison are read
  // before the sign-in check, which can take seconds: all three describe
  // another level if the student has moved on by the time the check answers.
  const payload = {
    picture,
    reason,
    ...(error !== undefined && {
      detail: error instanceof Error ? error.message : String(error),
    }),
    ...(hadFile !== undefined && {hadFile}),
    ...(status !== undefined && {status}),
    online: navigator.onLine,
    isOwner: !!state.lab.channel?.isOwner,
    viewingStudent: !!state.progress.viewAsUserId,
    // The server sets a new `storage_id` cookie on a request from a
    // signed-out browser that arrives without one it accepts, the refused
    // upload included. `changed` and `added` can therefore describe a cookie
    // that this upload's own answer set.
    projectCookie: projectCookieChange(),
    ...analyticsReporter.projectContext,
  };
  // The server answers 401 when it does not recognize the browser as the
  // project's owner. It identifies the owner by the signed-in account, or
  // by the `storage_id` cookie when the browser is signed out, so a sign-in
  // that changed after the page loaded is one cause of a 401.
  const signIn = status === 401 ? await signInChange() : undefined;
  analyticsReporter.sendEvent(EVENTS.HOAI2026_IMAGE_UPLOAD_FAILED, {
    ...payload,
    ...(signIn && {signIn}),
  });
}
