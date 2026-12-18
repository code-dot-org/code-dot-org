import {render, screen} from '@testing-library/react';
import React from 'react';

import hiddenLesson from '@cdo/apps/code-studio/hiddenLessonRedux';
import {ViewType} from '@cdo/apps/code-studio/viewAsRedux';
import {UnconnectedCourseScript as CourseScript} from '@cdo/apps/templates/courseOverview/CourseScript';
import experiments from '@cdo/apps/util/experiments';
import i18n from '@cdo/locale';

const defaultProps = {
  title: 'CSA Unit 1',
  name: 'csa1-2025',
  id: 1,
  path: '/courses/csa-2025/units/1',
  description: 'desc',
  viewAs: ViewType.Instructor,
  selectedSectionId: 11,
  hiddenLessonState: hiddenLesson(undefined, {}),
  hasNoSections: true,
  toggleHiddenScript: () => {},
  sectionsForDropdown: [],
};

describe('CourseScript', () => {
  beforeEach(() => {
    jest
      .spyOn(experiments, 'isEnabled')
      .mockImplementation(key => key === experiments.MODULARITY);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete document.documentElement.dataset.geRegion;
    window.history.pushState({}, '', '/');
  });

  const goToUnitHref = () =>
    screen.getByRole('link', {name: i18n.goToUnit()}).getAttribute('href');

  it('links to the teacher dashboard unit overview', () => {
    window.history.pushState(
      {},
      '',
      '/teacher_dashboard/sections/11/courses/csa-2025'
    );
    render(<CourseScript {...defaultProps} />);

    expect(goToUnitHref()).toBe(
      '/teacher_dashboard/sections/11/courses/csa-2025/units/1'
    );
  });

  it('drops the Global Edition prefix from the unit path in a region', () => {
    document.documentElement.dataset.geRegion = 'de';
    window.history.pushState(
      {},
      '',
      '/de/teacher_dashboard/sections/11/courses/csa-2025'
    );
    render(
      <CourseScript {...defaultProps} path="/de/courses/csa-2025/units/1" />
    );

    expect(goToUnitHref()).toBe(
      '/teacher_dashboard/sections/11/courses/csa-2025/units/1'
    );
  });
});
