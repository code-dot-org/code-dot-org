import {render} from '@testing-library/react';
import React from 'react';

import header from '@cdo/apps/code-studio/header';
import ProjectContainer from '@cdo/apps/lab2/projects/ProjectContainer';
import {LevelProperties} from '@cdo/apps/lab2/types';
import {useLevelProperties} from '@cdo/apps/lab2/views/LevelPropertiesWrapper';
import {useAppSelector} from '@cdo/apps/util/reduxHooks';

jest.mock('@cdo/apps/code-studio/header', () => ({
  __esModule: true,
  default: {
    showProjectHeader: jest.fn(),
    showHeaderForProjectBacked: jest.fn(),
    showMinimalProjectHeader: jest.fn(),
  },
}));
jest.mock('@cdo/apps/lab2/lab2Redux', () => ({setUpWithLevel: jest.fn()}));
jest.mock('@cdo/apps/lab2/hooks/useLifecycleNotifier');
jest.mock('@cdo/apps/lab2/redux/lab2ReduxSelectors', () => ({
  ...jest.requireActual('@cdo/apps/lab2/redux/lab2ReduxSelectors'),
  isReadOnlyAndShouldNotBeSaved: () => false,
}));
jest.mock('@cdo/apps/lab2/views/LevelPropertiesWrapper', () => ({
  useLevelProperties: jest.fn(),
}));
jest.mock('@cdo/apps/util/reduxHooks', () => ({
  useAppSelector: jest.fn(),
  useAppDispatch: () => mockDispatch,
}));
jest.mock('../../../../lab2EntryPoints', () => ({lab2EntryPoints: {}}));

const mockDispatch = jest.fn(() => ({abort: () => {}}));
const mockedUseAppSelector = useAppSelector as jest.Mock;
const mockedUseLevelProperties = useLevelProperties as jest.Mock;
const showHeaderForProjectBacked =
  header.showHeaderForProjectBacked as jest.Mock;

const LEVEL_ONE: LevelProperties = {
  id: 1,
  name: 'Level One',
  appName: 'weblab2',
  isProjectLevel: false,
  hideShareAndRemix: false,
};
const LEVEL_TWO: LevelProperties = {...LEVEL_ONE, id: 2, name: 'Level Two'};

interface PageState {
  levelProperties: LevelProperties;
  isLoadingProjectOrLevel?: boolean;
  pageError?: {errorMessage: string};
}

function mockPageState({
  levelProperties,
  isLoadingProjectOrLevel = false,
  pageError,
}: PageState) {
  mockedUseLevelProperties.mockReturnValue({levelProperties});
  mockedUseAppSelector.mockImplementation(selector =>
    selector({
      progress: {currentLevelId: `${levelProperties.id}`, scriptId: 7},
      lab: {
        channel: {id: 'sharedChannel', isOwner: true},
        isLoadingProjectOrLevel,
        pageError,
      },
    })
  );
}

const container = () => (
  <ProjectContainer>
    <div />
  </ProjectContainer>
);

function startMoveToLevelOnSameProject(nextLevel: LevelProperties) {
  mockPageState({levelProperties: LEVEL_ONE});
  const {rerender} = render(container());
  jest.clearAllMocks();

  mockPageState({levelProperties: nextLevel, isLoadingProjectOrLevel: true});
  rerender(container());
  return rerender;
}

function moveToLevelOnSameProject(
  nextLevel: LevelProperties,
  afterLoad: Partial<PageState> = {}
) {
  const rerender = startMoveToLevelOnSameProject(nextLevel);
  mockPageState({levelProperties: nextLevel, ...afterLoad});
  rerender(container());
}

function expectNoProjectHeaderShown() {
  expect(header.showProjectHeader).not.toHaveBeenCalled();
  expect(header.showHeaderForProjectBacked).not.toHaveBeenCalled();
  expect(header.showMinimalProjectHeader).not.toHaveBeenCalled();
}

describe('ProjectContainer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows share and remix on the first level', () => {
    mockPageState({levelProperties: LEVEL_ONE});
    render(container());

    expect(showHeaderForProjectBacked).toHaveBeenCalledTimes(1);
    expect(showHeaderForProjectBacked).toHaveBeenCalledWith({
      showShareAndRemix: true,
    });
  });

  it('shows no project header while the next level loads', () => {
    startMoveToLevelOnSameProject({...LEVEL_TWO, hideShareAndRemix: true});

    expectNoProjectHeaderShown();
  });

  it('shows share and remix again after moving to a level on the same project', () => {
    moveToLevelOnSameProject(LEVEL_TWO);

    expect(showHeaderForProjectBacked).toHaveBeenCalledTimes(1);
    expect(showHeaderForProjectBacked).toHaveBeenCalledWith({
      showShareAndRemix: true,
    });
  });

  it('hides share and remix when the next level on the same project hides them', () => {
    moveToLevelOnSameProject({...LEVEL_TWO, hideShareAndRemix: true});

    expect(showHeaderForProjectBacked).toHaveBeenLastCalledWith({
      showShareAndRemix: false,
    });
  });

  it('shows no project header when the next level fails to load', () => {
    moveToLevelOnSameProject(LEVEL_TWO, {
      pageError: {errorMessage: 'setUpWithLevel failed'},
    });

    expectNoProjectHeaderShown();
  });
});
