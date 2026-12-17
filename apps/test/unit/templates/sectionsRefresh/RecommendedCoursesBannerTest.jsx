import {fireEvent, render, screen} from '@testing-library/react';
import React from 'react';
import {Provider} from 'react-redux';

import {
  getStore,
  registerReducers,
  restoreRedux,
  stubRedux,
} from '@cdo/apps/redux';
import RecommendedCoursesBanner from '@cdo/apps/templates/sectionsRefresh/RecommendedCoursesBanner';
import teacherSections from '@cdo/apps/templates/teacherDashboard/teacherSectionsRedux';

const course = (key, displayName, courseOfferingId = 1) => ({
  key,
  display_name: displayName,
  display_name_with_latest_year: `${displayName} (2026)`,
  grade_levels: '6,7,8',
  duration: 'school_year',
  ai_chat_tools_dependency: 'none',
  course_version_path: `/courses/${key}`,
  course_version_id: 1,
  course_id: 1,
  course_offering_id: courseOfferingId,
});

describe('RecommendedCoursesBanner', () => {
  beforeEach(() => {
    stubRedux();
    registerReducers({teacherSections});
  });

  afterEach(() => {
    restoreRedux();
  });

  it('renders the heading and a card for each course, in order', () => {
    render(
      <Provider store={getStore()}>
        <RecommendedCoursesBanner
          recommendedCourses={[
            course('ai-discoveries', 'AI Discoveries'),
            course('ai-foundations-year1', 'AI Foundations Year 1'),
          ]}
          isEnglish
          onAssignClick={() => {}}
        />
      </Provider>
    );

    screen.getByRole('heading', {name: 'Recommended for you'});
    const assignButtons = screen.getAllByRole('button', {name: /^Assign /});
    expect(
      assignButtons.map(button => button.getAttribute('aria-label'))
    ).toEqual([
      'Assign AI Discoveries to your classroom',
      'Assign AI Foundations Year 1 to your classroom',
    ]);
    expect(screen.queryByText('Learn more')).toBeNull();
  });

  it('skips courses without grade levels, as the catalog does', () => {
    render(
      <Provider store={getStore()}>
        <RecommendedCoursesBanner
          recommendedCourses={[
            course('ai-discoveries', 'AI Discoveries'),
            {...course('no-grades', 'No Grades'), grade_levels: null},
          ]}
          isEnglish
          onAssignClick={() => {}}
        />
      </Provider>
    );

    screen.getByText('AI Discoveries');
    expect(screen.queryByText('No Grades')).toBeNull();
  });

  it('renders nothing when no course can be shown', () => {
    const {container} = render(
      <Provider store={getStore()}>
        <RecommendedCoursesBanner
          recommendedCourses={[
            {...course('no-grades', 'No Grades'), grade_levels: null},
          ]}
          isEnglish
          onAssignClick={() => {}}
        />
      </Provider>
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('shows at most three courses, counting only ones it can show', () => {
    render(
      <Provider store={getStore()}>
        <RecommendedCoursesBanner
          recommendedCourses={[
            {...course('no-grades', 'No Grades'), grade_levels: null},
            course('first', 'First'),
            course('second', 'Second'),
            course('third', 'Third'),
            course('fourth', 'Fourth'),
          ]}
          isEnglish
          onAssignClick={() => {}}
        />
      </Provider>
    );

    ['First', 'Second', 'Third'].forEach(name => screen.getByText(name));
    expect(screen.queryByText('Fourth')).toBeNull();
  });

  it('marks only the assigned course, and a click passes its course', () => {
    const discoveries = course('ai-discoveries', 'AI Discoveries', 10);
    const foundations = course(
      'ai-foundations-year1',
      'AI Foundations Year 1',
      20
    );
    const onAssignClick = jest.fn();
    render(
      <Provider store={getStore()}>
        <RecommendedCoursesBanner
          recommendedCourses={[discoveries, foundations]}
          isEnglish
          assignedCourseOfferingId={20}
          onAssignClick={onAssignClick}
        />
      </Provider>
    );

    screen.getByRole('button', {
      name: 'Assign AI Discoveries to your classroom',
    });
    fireEvent.click(
      screen.getByRole('button', {name: 'Assigned: AI Foundations Year 1'})
    );

    expect(onAssignClick).toHaveBeenCalledTimes(1);
    expect(onAssignClick).toHaveBeenCalledWith(foundations);
  });
});
