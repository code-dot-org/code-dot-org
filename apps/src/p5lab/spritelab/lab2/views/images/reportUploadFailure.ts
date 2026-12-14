import * as Observability from '@code-dot-org/core/plugins/observability';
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

interface ServerUser {
  is_signed_in: boolean;
  id?: number;
}

let serverUserRequest: Promise<ServerUser | undefined> | undefined;

/** Who the server said was signed in the first time it was asked, or
    undefined if that request failed. It is asked once per page load, to
    limit the requests from a page that keeps failing, so the answer can be
    out of date. */
function serverUser(): Promise<ServerUser | undefined> {
  serverUserRequest ??= (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CURRENT_USER_TIMEOUT_MS);
    try {
      const response = await fetch('/api/v1/users/current', {
        signal: controller.signal,
      });
      return response.ok ? await response.json() : undefined;
    } catch (e) {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  })();
  return serverUserRequest;
}

async function signInChange(): Promise<SignInChange> {
  const {signInState, userId} = getStore().getState().currentUser;
  if (signInState === SignInState.Unknown) {
    return 'unknown';
  }
  const wasSignedIn = signInState === SignInState.SignedIn;
  const user = await serverUser();
  if (!user) {
    return 'unknown';
  }
  if (!user.is_signed_in) {
    return wasSignedIn ? 'signedOut' : 'unchanged';
  }
  if (!wasSignedIn) {
    return 'signedIn';
  }
  // `signInState` can be `SignedIn` while `userId` is still unset.
  if (!userId) {
    return 'unknown';
  }
  return user.id === userId ? 'unchanged' : 'otherAccount';
}

export default async function reportUploadFailure({
  picture,
  reason,
  error,
  hadFile,
}: UploadFailure): Promise<void> {
  analyticsReporter.sendEvent(
    EVENTS.HOAI2026_IMAGE_UPLOAD_FAILED,
    {
      picture,
      reason,
      ...(error !== undefined && {
        detail: error instanceof Error ? error.message : String(error),
      }),
      ...(hadFile !== undefined && {hadFile}),
    },
    true
  );
  if (error === undefined) {
    return;
  }
  const state = getStore().getState();
  const {signInState} = state.currentUser;
  const status =
    error instanceof NetworkError ? error.response.status : undefined;
  // The store, the path and the cookie comparison are read before the
  // sign-in check, which can take seconds: all three describe another level
  // if the student has moved on by the time the check answers.
  const context = {levelPath: window.location.pathname};
  const tags = {
    feature: 'spritelab-lab2-image-upload',
    'upload.picture': picture,
    'upload.reason': reason,
    ...(status !== undefined && {'upload.status': status}),
    ...(hadFile !== undefined && {'upload.hadFile': String(hadFile)}),
    'upload.online': String(navigator.onLine),
    ...(signInState !== SignInState.Unknown && {
      'upload.signedInAtLoad': String(signInState === SignInState.SignedIn),
    }),
    'upload.isOwner': String(!!state.lab.channel?.isOwner),
    'upload.viewingStudent': String(!!state.progress.viewAsUserId),
    // When a signed-out browser sends a request without a valid `storage_id`
    // cookie, the server's response sets a new one. The failed upload can be
    // such a request, so `changed` and `added` can describe a cookie set by
    // the response to this upload.
    'upload.projectCookie': projectCookieChange(),
  };
  // A 401 means the server did not recognize the browser as the project's
  // owner, which a sign-in that changed after the page loaded can cause.
  const signInChanged = status === 401 ? await signInChange() : undefined;
  Observability.recordError(error, context, {
    ...tags,
    ...(signInChanged && {'upload.signInChange': signInChanged}),
  });
}
