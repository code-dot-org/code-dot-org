import {render, screen} from '@testing-library/react';
import Immutable from 'immutable';
import React from 'react';

import {ViewType} from '@cdo/apps/code-studio/viewAsRedux';
import {UnconnectedCourseScript as CourseScript} from '@cdo/apps/templates/courseOverview/CourseScript';

const defaultProps = {
  id: 1,
  title: 'Unit 1',
  path: '/courses/example/units/1',
  description: 'Unit description',
  viewAs: ViewType.Instructor,
  hiddenLessonState: Immutable.fromJS({scriptsBySection: {}}),
  hasNoSections: true,
  toggleHiddenScript: jest.fn(),
  sectionsForDropdown: [],
};

describe('CourseScript', () => {
  it('identifies a unit hidden within its course', () => {
    render(<CourseScript {...defaultProps} hideWithinCourse />);

    expect(
      screen.getByText(
        'Hidden within this course (visible to levelbuilders only)'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('link', {name: /go to unit/i})).toBeInTheDocument();
  });

  it('does not label a visible unit as hidden', () => {
    render(<CourseScript {...defaultProps} hideWithinCourse={false} />);

    expect(
      screen.queryByText(/Hidden within this course/)
    ).not.toBeInTheDocument();
  });

  it('does not confuse section visibility with course visibility', () => {
    render(
      <CourseScript
        {...defaultProps}
        selectedSectionId={2}
        hiddenLessonState={Immutable.fromJS({scriptsBySection: {2: {1: true}}})}
      />
    );

    expect(
      screen.queryByText(/Hidden within this course/)
    ).not.toBeInTheDocument();
  });
});
