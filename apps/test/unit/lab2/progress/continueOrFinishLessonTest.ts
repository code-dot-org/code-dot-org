import {
  navigateToNextLevel,
  sendSuccessReport,
} from '@cdo/apps/code-studio/progressRedux';
import continueOrFinishLesson, {
  navigateToNextLevelOrFinish,
} from '@cdo/apps/lab2/progress/continueOrFinishLesson';
import {RootState} from '@cdo/apps/types/redux';

jest.mock('@cdo/apps/code-studio/progressRedux', () => ({
  navigateToNextLevel: jest.fn(),
  sendSuccessReport: jest.fn(),
}));
jest.mock('@cdo/apps/code-studio/progressReduxSelectors', () => ({
  nextLevelId: () => 'next',
}));
jest.mock('@cdo/apps/lab2/header/lab2HeaderShare', () => ({
  shareLab2Project: jest.fn(),
}));

const mockLogError = jest.fn();
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => ({logError: mockLogError}),
    }),
  },
}));

describe('continueOrFinishLesson', () => {
  let pendingReports: {resolve: () => void; reject: (error: Error) => void}[];
  let currentLevelId: string;
  let loadedLevelId: number;
  let now: number;
  let hasConditions: boolean;
  const reportAction = {type: 'test/sendSuccessReport'};

  const getState = () =>
    ({
      lab: {
        levelProperties: {id: loadedLevelId, appName: 'music'},
        validationState: {hasConditions},
      },
      progress: {currentLevelId},
    } as unknown as RootState);

  const dispatch = jest.fn((action: unknown) =>
    action === reportAction
      ? new Promise<void>((resolve, reject) =>
          pendingReports.push({resolve, reject})
        )
      : undefined
  );

  const continueLesson = () =>
    continueOrFinishLesson()(dispatch as never, getState, undefined);

  const finishReports = async () => {
    pendingReports.splice(0).forEach(report => report.resolve());
    await new Promise(resolve => setTimeout(resolve, 0));
  };

  const navigationCount = () =>
    (navigateToNextLevel as jest.Mock).mock.calls.length;

  beforeEach(() => {
    jest.clearAllMocks();
    (sendSuccessReport as jest.Mock).mockReturnValue(reportAction);
    (navigateToNextLevel as jest.Mock).mockImplementation(() => {
      currentLevelId = '2';
      return {type: 'test/navigateToNextLevel'};
    });
    pendingReports = [];
    currentLevelId = '1';
    loadedLevelId = 1;
    hasConditions = false;
    now = 1000000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });

  // A report left pending would make continueOrFinishLesson ignore Continue
  // on that level in the next test.
  afterEach(async () => {
    await finishReports();
    jest.restoreAllMocks();
  });

  it('ignores a repeat Continue while the success report is pending', async () => {
    continueLesson();
    continueLesson();
    continueLesson();

    expect(sendSuccessReport).toHaveBeenCalledTimes(1);
    expect(navigationCount()).toBe(0);

    await finishReports();

    expect(navigationCount()).toBe(1);
  });

  it('sends a second report, and still navigates once, when Continue is repeated after 5 seconds', async () => {
    continueLesson();
    now += 4999;
    continueLesson();
    expect(sendSuccessReport).toHaveBeenCalledTimes(1);

    now += 1;
    continueLesson();
    expect(sendSuccessReport).toHaveBeenCalledTimes(2);

    await finishReports();

    expect(navigationCount()).toBe(1);
  });

  it('still ignores Continue when an earlier report returns while a later one is pending', async () => {
    (navigateToNextLevel as jest.Mock).mockReturnValue({type: 'test/stay'});
    continueLesson();
    now += 5000;
    continueLesson();

    pendingReports.shift()?.resolve();
    await new Promise(resolve => setTimeout(resolve, 0));
    continueLesson();

    expect(sendSuccessReport).toHaveBeenCalledTimes(2);
  });

  it('accepts Continue again after a report fails', async () => {
    continueLesson();
    pendingReports.splice(0).forEach(report => report.reject(new Error()));
    await finishReports();

    expect(mockLogError).toHaveBeenCalledTimes(1);
    expect(navigationCount()).toBe(0);

    continueLesson();
    expect(sendSuccessReport).toHaveBeenCalledTimes(2);
  });

  it('accepts Continue again once the report has returned', async () => {
    continueLesson();
    await finishReports();

    loadedLevelId = 2;
    continueLesson();
    await finishReports();

    expect(sendSuccessReport).toHaveBeenCalledTimes(2);
    expect(navigationCount()).toBe(2);
  });

  it('ignores Continue until the level it navigated to has loaded', async () => {
    continueLesson();
    await finishReports();
    continueLesson();

    expect(sendSuccessReport).toHaveBeenCalledTimes(1);
    expect(navigationCount()).toBe(1);

    loadedLevelId = 2;
    continueLesson();

    expect(sendSuccessReport).toHaveBeenCalledTimes(2);
  });

  it('does not navigate if the level changed while the report was pending', async () => {
    continueLesson();
    currentLevelId = '5';
    await finishReports();

    expect(navigationCount()).toBe(0);
  });

  it('accepts Continue on another level while a report is pending', async () => {
    continueLesson();
    currentLevelId = '5';
    loadedLevelId = 5;
    continueLesson();

    expect(sendSuccessReport).toHaveBeenCalledTimes(2);

    await finishReports();

    expect(navigationCount()).toBe(1);
  });

  it('navigates at once, with no report, on a level with validation', () => {
    hasConditions = true;

    continueLesson();

    expect(sendSuccessReport).not.toHaveBeenCalled();
    expect(navigationCount()).toBe(1);

    continueLesson();

    expect(navigationCount()).toBe(1);
  });

  describe('navigateToNextLevelOrFinish', () => {
    const navigate = () =>
      navigateToNextLevelOrFinish()(dispatch as never, getState, undefined);

    it('navigates once when repeated before the next level has loaded', () => {
      navigate();
      navigate();

      expect(sendSuccessReport).not.toHaveBeenCalled();
      expect(navigationCount()).toBe(1);

      loadedLevelId = 2;
      navigate();

      expect(navigationCount()).toBe(2);
    });
  });
});
