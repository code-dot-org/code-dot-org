import reportUploadFailure, {
  rememberProjectCookie,
} from '@cdo/apps/p5lab/spritelab/lab2/views/images/reportUploadFailure';
import {NetworkError} from '@cdo/apps/util/HttpClient';

const sendEvent = jest.fn();
const reporter = {
  sendEvent: (...args: unknown[]) => sendEvent(...args),
  projectContext: {} as Record<string, string>,
};
jest.mock('@cdo/apps/metrics/AnalyticsReporter', () => ({
  __esModule: true,
  get default() {
    return reporter;
  },
}));
jest.mock('@cdo/apps/templates/currentUserRedux', () => ({
  SignInState: {
    Unknown: 'Unknown',
    SignedIn: 'SignedIn',
    SignedOut: 'SignedOut',
  },
}));
const state = {
  lab: {channel: {id: 'chan', isOwner: true} as {isOwner: boolean} | undefined},
  progress: {viewAsUserId: null as number | null},
  currentUser: {signInState: 'SignedIn', userId: 7 as number | null},
};
jest.mock('@cdo/apps/redux', () => ({
  getStore: () => ({getState: () => state}),
}));

const unauthorized = () => new NetworkError('401 ', {status: 401} as Response);
const sentPayload = () => sendEvent.mock.calls[0][1];
const setCookie = (value: string | undefined) => {
  document.cookie =
    value === undefined
      ? 'storage_id=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
      : `storage_id=${value}`;
};

describe('reportUploadFailure', () => {
  let fetchMock: jest.SpyInstance;
  const serverUser = (user: object) =>
    fetchMock.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(user),
    } as Response);

  beforeEach(() => {
    sendEvent.mockClear();
    fetchMock = jest.spyOn(window, 'fetch');
    (window as unknown as {dashboard: object}).dashboard = {
      rack_env: 'production',
    };
    reporter.projectContext = {levelPath: '/levels/3', appName: 'spritelab'};
    setCookie('abc');
    rememberProjectCookie();
    state.lab.channel = {isOwner: true};
    state.progress.viewAsUserId = null;
    state.currentUser = {signInState: 'SignedIn', userId: 7};
  });

  afterEach(() => {
    fetchMock.mockRestore();
    setCookie(undefined);
  });

  it('sends a network failure at once, with no status and no sign-in check', () => {
    void reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: new TypeError('Failed to fetch'),
    });
    expect(sendEvent).toHaveBeenCalledWith('hoai2026-image-upload-failed', {
      picture: 'generated',
      reason: 'saveFailed',
      detail: 'Failed to fetch',
      online: true,
      isOwner: true,
      viewingStudent: false,
      projectCookie: 'same',
      levelPath: '/levels/3',
      appName: 'spritelab',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a refused file with no detail', () => {
    void reportUploadFailure({picture: 'uploaded', reason: 'tooBig'});
    expect(sentPayload()).not.toHaveProperty('detail');
    expect(sentPayload()).not.toHaveProperty('status');
  });

  it('sends the HTTP status of a failed request, and whether the image had a file', () => {
    void reportUploadFailure({
      picture: 'drawn',
      reason: 'uploadFailed',
      error: new NetworkError('500 ', {status: 500} as Response),
      hadFile: false,
    });
    expect(sentPayload()).toMatchObject({status: 500, hadFile: false});
    expect(sentPayload()).not.toHaveProperty('signIn');
  });

  it('says when the page has no project or a student is being viewed', () => {
    state.lab.channel = undefined;
    state.progress.viewAsUserId = 60;
    void reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: new Error('no uploader for this project'),
    });
    expect(sentPayload()).toMatchObject({
      isOwner: false,
      viewingStudent: true,
    });
  });

  it.each([
    [undefined, undefined, 'none'],
    ['abc', 'abc', 'same'],
    ['abc', 'xyz', 'changed'],
    [undefined, 'xyz', 'added'],
    ['abc', undefined, 'missing'],
  ])(
    'a project cookie of %s when the level loaded and %s when the picture failed sends projectCookie %s',
    (atLoad, atFailure, expected) => {
      setCookie(atLoad);
      rememberProjectCookie();
      setCookie(atFailure);
      void reportUploadFailure({picture: 'uploaded', reason: 'failed'});
      expect(sentPayload()).toMatchObject({projectCookie: expected});
    }
  );

  it.each([
    ['SignedIn', 7, {is_signed_in: true, id: 7}, 'unchanged'],
    ['SignedIn', 7, {is_signed_in: true, id: 8}, 'otherAccount'],
    ['SignedIn', 7, {is_signed_in: false}, 'signedOut'],
    ['SignedOut', null, {is_signed_in: true, id: 8}, 'signedIn'],
    ['SignedOut', null, {is_signed_in: false}, 'unchanged'],
    ['SignedIn', null, {is_signed_in: true, id: 7}, 'unknown'],
    ['SignedIn', null, {is_signed_in: false}, 'signedOut'],
  ])(
    'on a 401, a page loaded %s as %s with the server saying %j sends signIn %s',
    async (signInState, userId, user, expected) => {
      state.currentUser = {signInState, userId};
      serverUser(user);
      await reportUploadFailure({
        picture: 'generated',
        reason: 'saveFailed',
        error: unauthorized(),
      });
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/users/current',
        expect.anything()
      );
      expect(sentPayload()).toMatchObject({status: 401, signIn: expected});
    }
  );

  it('on a 401, sends what was true when the picture failed, not when the server answered', async () => {
    let answer: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(
      new Promise<Response>(resolve => {
        answer = resolve;
      })
    );
    const sent = reportUploadFailure({
      picture: 'drawn',
      reason: 'uploadFailed',
      error: unauthorized(),
    });
    reporter.projectContext = {levelPath: '/levels/4', appName: 'spritelab'};
    setCookie('xyz');
    answer({
      ok: true,
      json: () => Promise.resolve({is_signed_in: true, id: 7}),
    } as Response);
    await sent;
    expect(sentPayload()).toMatchObject({
      levelPath: '/levels/3',
      projectCookie: 'same',
      signIn: 'unchanged',
    });
  });

  it('on a 401, sends signIn unknown when the server answers with an error', async () => {
    fetchMock.mockResolvedValue({ok: false} as Response);
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(sentPayload()).toMatchObject({status: 401, signIn: 'unknown'});
  });

  it('on a 401, sends signIn unknown when the server cannot be asked', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(sentPayload()).toMatchObject({status: 401, signIn: 'unknown'});
  });

  it("on a 401, sends signIn unknown without a request when the page's sign-in state is Unknown", async () => {
    state.currentUser = {signInState: 'Unknown', userId: null};
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sentPayload()).toMatchObject({status: 401, signIn: 'unknown'});
  });
});
