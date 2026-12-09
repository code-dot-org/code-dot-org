import {
  navigateToNextLevel,
  sendSuccessReport,
} from '@cdo/apps/code-studio/progressRedux';
import continueOrFinishLesson from '@cdo/apps/lab2/progress/continueOrFinishLesson';
import {RootState} from '@cdo/apps/types/redux';

jest.mock('@cdo/apps/code-studio/progressRedux', () => ({
  navigateToNextLevel: jest.fn(() => ({type: 'test/navigateToNextLevel'})),
  sendSuccessReport: jest.fn(),
}));
jest.mock('@cdo/apps/code-studio/progressReduxSelectors', () => ({
  nextLevelId: () => 'next',
}));
jest.mock('@cdo/apps/lab2/header/lab2HeaderShare', () => ({
  shareLab2Project: jest.fn(),
}));

describe('continueOrFinishLesson', () => {
  let pendingReports: (() => void)[];
  let currentLevelId: string;
  let hasConditions: boolean;
  const reportAction = {type: 'test/sendSuccessReport'};

  const getState = () =>
    ({
      lab: {
        levelProperties: {appName: 'music'},
        validationState: {hasConditions},
      },
      progress: {currentLevelId},
    } as unknown as RootState);

  const dispatch = jest.fn((action: unknown) =>
    action === reportAction
      ? new Promise<void>(resolve => pendingReports.push(resolve))
      : undefined
  );

  const continueLesson = () =>
    continueOrFinishLesson()(dispatch as never, getState, undefined);

  const finishReports = async () => {
    pendingReports.splice(0).forEach(resolve => resolve());
    await new Promise(resolve => setTimeout(resolve, 0));
  };

  const navigationCount = () =>
    (navigateToNextLevel as jest.Mock).mock.calls.length;

  beforeEach(() => {
    jest.clearAllMocks();
    (sendSuccessReport as jest.Mock).mockReturnValue(reportAction);
    pendingReports = [];
    currentLevelId = '1';
    hasConditions = false;
  });

  // A report left pending would make continueOrFinishLesson ignore Continue
  // on that level in the next test.
  afterEach(finishReports);

  it('ignores a repeat Continue while the success report is pending', async () => {
    continueLesson();
    continueLesson();
    continueLesson();

    expect(sendSuccessReport).toHaveBeenCalledTimes(1);
    expect(navigationCount()).toBe(0);

    await finishReports();

    expect(navigationCount()).toBe(1);
  });

  it('accepts Continue again once the report has returned', async () => {
    continueLesson();
    await finishReports();

    continueLesson();
    await finishReports();

    expect(sendSuccessReport).toHaveBeenCalledTimes(2);
    expect(navigationCount()).toBe(2);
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
  });
});
