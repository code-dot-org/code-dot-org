type ReportModule =
  typeof import('@cdo/apps/p5lab/spritelab/lab2/views/images/reportUploadFailure');
type HttpClientModule = typeof import('@cdo/apps/util/HttpClient');

const sendEvent = jest.fn();
jest.mock('@cdo/apps/metrics/AnalyticsReporter', () => ({
  __esModule: true,
  default: {sendEvent: (...args: unknown[]) => sendEvent(...args)},
}));
const recordError = jest.fn();
jest.mock('@code-dot-org/core/plugins/observability', () => ({
  recordError: (...args: unknown[]) => recordError(...args),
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

let reportUploadFailure: ReportModule['default'];
let rememberProjectCookie: ReportModule['rememberProjectCookie'];
let NetworkError: HttpClientModule['NetworkError'];

const unauthorized = () => new NetworkError('401 ', {status: 401} as Response);
const recordedTags = () => recordError.mock.calls[0][2];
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
    // The server's answer about who is signed in is module state, so each
    // case loads the module afresh. `NetworkError` is loaded with it so that
    // the module's `instanceof NetworkError` check matches the errors made
    // here.
    jest.isolateModules(() => {
      ({
        default: reportUploadFailure,
        rememberProjectCookie,
      } = require('@cdo/apps/p5lab/spritelab/lab2/views/images/reportUploadFailure'));
      ({NetworkError} = require('@cdo/apps/util/HttpClient'));
    });
    sendEvent.mockClear();
    recordError.mockClear();
    fetchMock = jest.spyOn(window, 'fetch');
    (window as unknown as {dashboard: object}).dashboard = {
      rack_env: 'production',
    };
    window.history.pushState({}, '', '/s/unit/lessons/1/levels/3');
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

  it('sends the analytics event at once, with the project properties', () => {
    void reportUploadFailure({
      picture: 'drawn',
      reason: 'uploadFailed',
      error: new NetworkError('500 ', {status: 500} as Response),
      hadFile: true,
    });
    expect(sendEvent).toHaveBeenCalledTimes(1);
    expect(sendEvent).toHaveBeenCalledWith(
      'hoai2026-image-upload-failed',
      {picture: 'drawn', reason: 'uploadFailed', detail: '500 ', hadFile: true},
      true
    );
  });

  it('sends the analytics event once on a 401, before the sign-in check answers', async () => {
    serverUser({is_signed_in: true, id: 7});
    const recorded = reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(sendEvent).toHaveBeenCalledWith(
      'hoai2026-image-upload-failed',
      {picture: 'generated', reason: 'saveFailed', detail: '401 '},
      true
    );
    expect(recordError).not.toHaveBeenCalled();
    await recorded;
    expect(sendEvent).toHaveBeenCalledTimes(1);
    expect(recordError).toHaveBeenCalledTimes(1);
  });

  it('sends a refused file to analytics with no detail, and records no error', async () => {
    await reportUploadFailure({picture: 'uploaded', reason: 'tooBig'});
    expect(sendEvent).toHaveBeenCalledWith(
      'hoai2026-image-upload-failed',
      {picture: 'uploaded', reason: 'tooBig'},
      true
    );
    expect(recordError).not.toHaveBeenCalled();
  });

  it('records a network failure with no status and no sign-in check', async () => {
    const error = new TypeError('Failed to fetch');
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error,
    });
    expect(recordError).toHaveBeenCalledTimes(1);
    expect(recordError).toHaveBeenCalledWith(
      error,
      {levelPath: '/s/unit/lessons/1/levels/3'},
      {
        feature: 'spritelab-lab2-image-upload',
        'upload.picture': 'generated',
        'upload.reason': 'saveFailed',
        'upload.online': 'true',
        'upload.signedInAtLoad': 'true',
        'upload.isOwner': 'true',
        'upload.viewingStudent': 'false',
        'upload.projectCookie': 'same',
      }
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('records the HTTP status of a failed request, and whether the image had a file', async () => {
    await reportUploadFailure({
      picture: 'drawn',
      reason: 'uploadFailed',
      error: new NetworkError('500 ', {status: 500} as Response),
      hadFile: false,
    });
    expect(recordedTags()).toMatchObject({
      'upload.status': 500,
      'upload.hadFile': 'false',
    });
    expect(recordedTags()).not.toHaveProperty('upload.signInChange');
  });

  it('says when the page has no project, a student is being viewed, or the page loaded signed out', async () => {
    state.lab.channel = undefined;
    state.progress.viewAsUserId = 60;
    state.currentUser = {signInState: 'SignedOut', userId: null};
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: new Error('no uploader for this project'),
    });
    expect(recordedTags()).toMatchObject({
      'upload.isOwner': 'false',
      'upload.viewingStudent': 'true',
      'upload.signedInAtLoad': 'false',
    });
  });

  it.each([
    [undefined, undefined, 'none'],
    ['abc', 'abc', 'same'],
    ['abc', 'xyz', 'changed'],
    [undefined, 'xyz', 'added'],
    ['abc', undefined, 'missing'],
  ])(
    'a project cookie of %s when the level loaded and %s when the picture failed records projectCookie %s',
    async (atLoad, atFailure, expected) => {
      setCookie(atLoad);
      rememberProjectCookie();
      setCookie(atFailure);
      await reportUploadFailure({
        picture: 'uploaded',
        reason: 'failed',
        error: new Error('no'),
      });
      expect(recordedTags()).toMatchObject({'upload.projectCookie': expected});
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
    'on a 401, a page loaded %s as %s with the server saying %j records signInChange %s',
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
      expect(recordedTags()).toMatchObject({
        'upload.status': 401,
        'upload.signInChange': expected,
      });
    }
  );

  it('on a 401, records what was true when the picture failed, not when the server answered', async () => {
    let answer: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(
      new Promise<Response>(resolve => {
        answer = resolve;
      })
    );
    const recorded = reportUploadFailure({
      picture: 'drawn',
      reason: 'uploadFailed',
      error: unauthorized(),
    });
    window.history.pushState({}, '', '/s/unit/lessons/1/levels/4');
    setCookie('xyz');
    answer({
      ok: true,
      json: () => Promise.resolve({is_signed_in: true, id: 7}),
    } as Response);
    await recorded;
    expect(recordError.mock.calls[0][1]).toEqual({
      levelPath: '/s/unit/lessons/1/levels/3',
    });
    expect(recordedTags()).toMatchObject({
      'upload.projectCookie': 'same',
      'upload.signInChange': 'unchanged',
    });
  });

  it('asks the server once for several 401s, and records its answer on each', async () => {
    serverUser({is_signed_in: false});
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    await reportUploadFailure({
      picture: 'drawn',
      reason: 'uploadFailed',
      error: unauthorized(),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(recordError).toHaveBeenCalledTimes(2);
    expect(recordError.mock.calls[1][2]).toMatchObject({
      'upload.picture': 'drawn',
      'upload.signInChange': 'signedOut',
    });
  });

  it('asks the server once for two 401s that arrive before it answers', async () => {
    serverUser({is_signed_in: true, id: 8});
    await Promise.all([
      reportUploadFailure({
        picture: 'generated',
        reason: 'saveFailed',
        error: unauthorized(),
      }),
      reportUploadFailure({
        picture: 'uploaded',
        reason: 'failed',
        error: unauthorized(),
      }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(recordError.mock.calls.map(call => call[2])).toEqual([
      expect.objectContaining({'upload.signInChange': 'otherAccount'}),
      expect.objectContaining({'upload.signInChange': 'otherAccount'}),
    ]);
  });

  it("compares the server's one answer with the page's sign-in at each 401", async () => {
    serverUser({is_signed_in: true, id: 7});
    state.currentUser = {signInState: 'SignedIn', userId: null};
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    state.currentUser = {signInState: 'SignedIn', userId: 7};
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      recordError.mock.calls.map(call => call[2]['upload.signInChange'])
    ).toEqual(['unknown', 'unchanged']);
  });

  it('does not ask the server again after it could not be asked', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    serverUser({is_signed_in: true, id: 7});
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(recordError.mock.calls[1][2]).toMatchObject({
      'upload.signInChange': 'unknown',
    });
  });

  it('on a 401, records signInChange unknown when the server answers with an error', async () => {
    fetchMock.mockResolvedValue({ok: false} as Response);
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(recordedTags()).toMatchObject({'upload.signInChange': 'unknown'});
  });

  it('on a 401, records signInChange unknown when the server cannot be asked', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(recordedTags()).toMatchObject({'upload.signInChange': 'unknown'});
  });

  it("on a 401, records signInChange unknown without a request when the page's sign-in state is Unknown", async () => {
    state.currentUser = {signInState: 'Unknown', userId: null};
    await reportUploadFailure({
      picture: 'generated',
      reason: 'saveFailed',
      error: unauthorized(),
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(recordedTags()).toMatchObject({'upload.signInChange': 'unknown'});
    expect(recordedTags()).not.toHaveProperty('upload.signedInAtLoad');
  });
});
