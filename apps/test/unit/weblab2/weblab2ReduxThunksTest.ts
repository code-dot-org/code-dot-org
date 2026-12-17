import HttpClient from '@cdo/apps/util/HttpClient';
import {acceptAiTutorVersion} from '@cdo/apps/weblab2/weblab2ReduxThunks';

const mockSetAndSaveProjectSources = jest.fn();
jest.mock('@cdo/apps/lab2/redux/lab2ProjectReduxThunks', () => ({
  setAndSaveProjectSources: (...args: unknown[]) => {
    mockSetAndSaveProjectSources(...args);
    return {type: 'test/setAndSaveProjectSources'};
  },
}));
jest.mock('@cdo/apps/aichat/redux/thunks/addChatEvent', () => ({
  addChatEvent: () => ({type: 'test/addChatEvent'}),
}));
jest.mock('@cdo/apps/lab2/utils', () => ({sendLab2AnalyticsEvent: jest.fn()}));
let mockProjectManager:
  | {getCurrentVersionId: jest.Mock; setForceNewVersion: jest.Mock}
  | undefined;
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  getInstance: () => ({
    getProjectManager: () => mockProjectManager,
    getMetricsReporter: () => ({logError: jest.fn()}),
  }),
}));
jest.mock('@cdo/apps/util/HttpClient', () => ({post: jest.fn()}));
let mockIsEditingStartCode = false;
jest.mock('@cdo/apps/lab2/projects/utils', () => ({
  getIsEditingStartCode: () => mockIsEditingStartCode,
}));

const file = {id: '1', name: 'main.py', contents: 'new', folderId: '0'};
const labConfig = {miniApp: {name: 'neighborhood'}};
const state = {
  lab: {channel: {id: 'channel'}},
  lab2Project: {
    projectSources: {
      source: {files: {'1': {...file, isAiTutorVersionUpdated: true}}},
      labConfig,
    },
    projectSourceBeforeAiTutorVersion: {
      files: {'1': {...file, contents: 'old'}},
    },
  },
};

const accept = () =>
  acceptAiTutorVersion({files: [file], commitDescription: 'x'})(
    jest.fn(),
    () => state as never,
    undefined
  );

describe('acceptAiTutorVersion', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProjectManager = undefined;
    mockIsEditingStartCode = false;
  });

  it('keeps labConfig in both saved versions', async () => {
    await accept();

    const saved = mockSetAndSaveProjectSources.mock.calls.map(([s]) => s);
    expect(saved).toHaveLength(2);
    expect(saved[0]).toMatchObject({
      labConfig,
      source: state.lab2Project.projectSourceBeforeAiTutorVersion,
    });
    expect(saved[1].labConfig).toEqual(labConfig);
    expect(saved[1].source.files['1'].isAiTutorVersionUpdated).toBe(false);
  });

  it('comments on the version the saves wrote', async () => {
    mockProjectManager = {
      getCurrentVersionId: jest
        .fn()
        .mockReturnValueOnce('before')
        .mockReturnValue('after'),
      setForceNewVersion: jest.fn(),
    };

    await accept();

    expect(HttpClient.post).toHaveBeenCalledTimes(1);
    const [url, body] = (HttpClient.post as jest.Mock).mock.calls[0];
    expect(url).toBe('/project_commits');
    expect(JSON.parse(body).version_id).toBe('after');
  });

  it('does not comment when only the save before the tutor change wrote', async () => {
    // Entry n is the version after n saves: the first writes v1, the second
    // writes nothing.
    const versionAfterSaves = ['v0', 'v1', 'v1'];
    mockProjectManager = {
      getCurrentVersionId: jest.fn(
        () => versionAfterSaves[mockSetAndSaveProjectSources.mock.calls.length]
      ),
      setForceNewVersion: jest.fn(),
    };

    await accept();

    expect(HttpClient.post).not.toHaveBeenCalled();
  });

  it('applies the tutor change without saving versions when editing start code', async () => {
    mockIsEditingStartCode = true;
    const dispatch = jest.fn();
    await acceptAiTutorVersion({files: [file], commitDescription: 'x'})(
      dispatch,
      () => ({...state, lab: {channel: undefined}} as never),
      undefined
    );

    expect(mockSetAndSaveProjectSources).not.toHaveBeenCalled();
    expect(HttpClient.post).not.toHaveBeenCalled();
    const applied = dispatch.mock.calls
      .map(([action]) => action)
      .find(action => action.type === 'lab2Project/setSource');
    expect(applied.payload.files['1']).toMatchObject({
      contents: 'new',
      isAiTutorVersionUpdated: false,
    });
  });

  it('neither applies nor saves when there is no channel outside start code editing', async () => {
    const dispatch = jest.fn();
    await acceptAiTutorVersion({files: [file], commitDescription: 'x'})(
      dispatch,
      () => ({...state, lab: {channel: undefined}} as never),
      undefined
    );

    expect(mockSetAndSaveProjectSources).not.toHaveBeenCalled();
    expect(
      dispatch.mock.calls.some(
        ([action]) => action.type === 'lab2Project/setSource'
      )
    ).toBe(false);
  });

  it('does not comment when the saves wrote no version', async () => {
    mockProjectManager = {
      getCurrentVersionId: jest.fn().mockReturnValue('before'),
      setForceNewVersion: jest.fn(),
    };

    await accept();

    expect(HttpClient.post).not.toHaveBeenCalled();
  });
});
