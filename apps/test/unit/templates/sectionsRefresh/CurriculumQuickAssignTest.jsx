import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {mount} from 'enzyme'; // eslint-disable-line no-restricted-imports
import React, {act} from 'react';

import DCDO from '@cdo/apps/dcdo';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import statsigReporter from '@cdo/apps/metrics/StatsigReporter';
import Spinner from '@cdo/apps/sharedComponents/Spinner';
import CurriculumQuickAssign from '@cdo/apps/templates/sectionsRefresh/CurriculumQuickAssign';
import experiments from '@cdo/apps/util/experiments';
import i18n from '@cdo/locale';

window.fetch = jest.fn().mockResolvedValue({json: jest.fn()});

// The banner renders Redux-connected catalog cards; RecommendedCoursesBannerTest
// covers it, so here it only needs to be findable with its props.
jest.mock(
  '@cdo/apps/templates/sectionsRefresh/RecommendedCoursesBanner',
  () => {
    const RecommendedCoursesBanner = () => null;
    return RecommendedCoursesBanner;
  }
);

// Track mounted trees so each test tears its component down. The component
// fetches on mount; leaving instances mounted lets their pending promises
// resolve during later tests and starve those tests' effect cascades.
let wrappers = [];
const render = props => {
  const wrapper = mount(<CurriculumQuickAssign {...props} />);
  wrappers.push(wrapper);
  return wrapper;
};

afterEach(async () => {
  // Drain each component's pending fetch before unmounting; otherwise the
  // promise resolves during a later test's act flushes and steals its cycles.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  wrappers.forEach(wrapper => wrapper.unmount());
  wrappers = [];
});

// Drive the fetch -> json -> setState -> filter -> selection cascade to a
// resting point. Each hop is a separate commit whose passive effects flush on
// the next act, so pump act cycles until the predicate holds (or we give up).
const settle = async (wrapper, done) => {
  for (let i = 0; i < 50; i++) {
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    wrapper.update();
    if (done()) return;
  }
};

describe('CurriculumQuickAssign', () => {
  it('shows spinner when isLoading is true', () => {
    const wrapper = render({
      updateSection: () => {},
      sectionCourse: {},
      initialParticipantType: 'student',
      isNewSection: false,
    });

    expect(wrapper.find(Spinner)).toHaveLength(1);
    expect(wrapper.find('h3').length).toBe(1);
    expect(wrapper.find('MarketingAudienceButton')).toHaveLength(0);
  });

  it('renders headers and the top row of buttons', () => {
    const wrapper = render({
      updateSection: () => {},
      sectionCourse: {},
      isNewSection: true,
    });

    expect(wrapper.find('h3').length).toBe(1);
    expect(wrapper.find('p').length).toBe(1);
    // We haven't specified participantType = student, so all 6 buttons appear
    expect(wrapper.find('MarketingAudienceButton').length).toBe(6);
    expect(wrapper.find('MarketingAudienceButton').at(0).props().text).toBe(
      i18n.courseBlocksGradeBandsElementary()
    );
    expect(wrapper.find('button[id="uitest-high-button"]').text()).toContain(
      i18n.courseBlocksGradeBandsHigh()
    );
    expect(wrapper.find('input[type="checkbox"]').length).toBe(1);
  });

  it('hides recommendations when the DCDO and experiment flags are off', () => {
    const wrapper = render({
      updateSection: () => {},
      sectionCourse: {},
      isNewSection: true,
    });

    expect(wrapper.find('RecommendedCoursesBanner')).toHaveLength(0);
  });

  describe('recommended courses', () => {
    const RECOMMENDED_URL = '/course_offerings/recommended_course_offerings';

    const OFFERED = {
      key: 'ai-discoveries',
      display_name: 'AI Discoveries',
      course_offering_id: 73,
    };
    const NOT_OFFERED = {
      key: 'not-offered',
      display_name: 'Not Offered',
      course_offering_id: 99,
    };

    const offerings = () => ({
      middle: {
        Course: {
          'Year Long': [
            {
              id: 73,
              key: 'ai-discoveries',
              display_name: 'AI Discoveries',
              course_versions: [
                [
                  700,
                  {
                    id: 700,
                    key: '2026',
                    name: 'AI Discoveries (2026)',
                    type: 'UnitGroup',
                    is_stable: true,
                    is_recommended: true,
                    locale_codes: ['en-US'],
                    units: {
                      900: {id: 900, name: 'U1', position: 1},
                      901: {id: 901, name: 'U2', position: 2},
                    },
                  },
                ],
              ],
            },
          ],
        },
      },
    });

    let originalFetch, fetchSpy, experimentsSpy, sendEventSpy, statsigSpy;
    beforeEach(() => {
      experimentsSpy = jest.spyOn(experiments, 'isEnabled');
      statsigSpy = jest
        .spyOn(statsigReporter, 'getIsInExperimentAsync')
        .mockResolvedValue(false);
      sendEventSpy = jest
        .spyOn(analyticsReporter, 'sendEvent')
        .mockImplementation(() => {});
      originalFetch = window.fetch;
      fetchSpy = window.fetch = jest.fn(url =>
        Promise.resolve({
          json: () =>
            Promise.resolve(
              url === RECOMMENDED_URL ? [OFFERED, NOT_OFFERED] : offerings()
            ),
        })
      );
    });

    afterEach(() => {
      window.fetch = originalFetch;
      experimentsSpy.mockRestore();
      sendEventSpy.mockRestore();
      statsigSpy.mockRestore();
      DCDO.reset();
    });

    const fetchedRecommendations = () =>
      fetchSpy.mock.calls.some(([url]) => url === RECOMMENDED_URL);

    const eventsNamed = name =>
      sendEventSpy.mock.calls.filter(([eventName]) => eventName === name);

    const renderWithBanner = async props => {
      DCDO.set('curriculum-quick-assign-recs-enabled', true);
      experimentsSpy.mockReturnValue(true);

      const wrapper = render({isNewSection: true, ...props});
      const banner = () => wrapper.find('RecommendedCoursesBanner');
      await settle(wrapper, () => banner().length > 0);
      return {wrapper, banner};
    };

    it('fetches and shows the offered ones when the DCDO and experiment flags are on', async () => {
      const {banner} = await renderWithBanner({
        updateSection: () => {},
        sectionCourse: {},
      });

      expect(fetchedRecommendations()).toBe(true);
      expect(banner().prop('recommendedCourses')).toEqual([OFFERED]);
    });

    it('assigns a course from its card without opening its grade band', async () => {
      const updateSection = jest.fn();
      const setIsEditInProgress = jest.fn();
      const onCourseSelectionChange = jest.fn();
      const {wrapper, banner} = await renderWithBanner({
        updateSection,
        setIsEditInProgress,
        onCourseSelectionChange,
        sectionCourse: {},
      });

      act(() => banner().prop('onAssignClick')(OFFERED));
      wrapper.update();

      expect(updateSection).toHaveBeenCalledWith(
        'course',
        expect.objectContaining({
          courseOfferingId: 73,
          versionId: 700,
          unitId: 900,
        })
      );
      expect(setIsEditInProgress).toHaveBeenCalledWith(true);
      expect(wrapper.find('QuickAssignTable')).toHaveLength(0);
      expect(wrapper.text()).toContain(i18n.clearAssignedCurriculum());
      expect(sendEventSpy).toHaveBeenCalledWith(
        EVENTS.RECOMMENDED_COURSE_TILE_CLICKED,
        {course_name: 'ai-discoveries', action: 'assign'}
      );
      expect(onCourseSelectionChange).toHaveBeenLastCalledWith({
        source: 'card',
        courseKey: 'ai-discoveries',
      });
    });

    it('un-assigns the course when its card is already assigned', async () => {
      const updateSection = jest.fn();
      const {wrapper, banner} = await renderWithBanner({
        updateSection,
        sectionCourse: {courseOfferingId: 73, versionId: 700, unitId: 900},
      });
      expect(banner().prop('assignedCourseOfferingId')).toBe(73);

      act(() => banner().prop('onAssignClick')(OFFERED));
      wrapper.update();

      expect(updateSection).toHaveBeenCalledWith('course', {});
      expect(sendEventSpy).toHaveBeenCalledWith(
        EVENTS.RECOMMENDED_COURSE_TILE_CLICKED,
        {course_name: 'ai-discoveries', action: 'unassign'}
      );
    });

    it('reports the banner once when it shows', async () => {
      const {wrapper, banner} = await renderWithBanner({
        updateSection: () => {},
        sectionCourse: {},
      });
      act(() => banner().prop('onAssignClick')(OFFERED));
      await settle(wrapper, () => false);

      expect(
        eventsNamed(EVENTS.RECOMMENDED_COURSES_SECTION_SETUP_VISITED)
      ).toHaveLength(1);
    });

    it('logs which Decide later checkbox action was clicked', async () => {
      const {wrapper, banner} = await renderWithBanner({
        updateSection: () => {},
        sectionCourse: {},
      });
      const checkbox = () => wrapper.find('input[type="checkbox"]');

      checkbox().simulate('change');
      checkbox().simulate('change');
      act(() => banner().prop('onAssignClick')(OFFERED));
      wrapper.update();
      checkbox().simulate('change');

      expect(
        eventsNamed(EVENTS.DECIDE_LATER_CHECKBOX_CLICKED).map(
          ([, payload]) => payload.action
        )
      ).toEqual([
        'decide_later_checked',
        'decide_later_unchecked',
        'clear_assigned_curriculum',
      ]);
    });

    it('logs no Decide later click when the banner is not shown', () => {
      const wrapper = render({
        updateSection: () => {},
        sectionCourse: {},
        isNewSection: true,
      });

      wrapper.find('input[type="checkbox"]').simulate('change');

      expect(eventsNamed(EVENTS.DECIDE_LATER_CHECKBOX_CLICKED)).toHaveLength(0);
    });

    it('does not fetch them when editing an existing section', () => {
      DCDO.set('curriculum-quick-assign-recs-enabled', true);
      experimentsSpy.mockReturnValue(true);

      render({
        updateSection: () => {},
        sectionCourse: {},
        initialParticipantType: 'student',
        isNewSection: false,
      });

      expect(fetchedRecommendations()).toBe(false);
    });

    it('shows them to the Statsig test group without the experiment flag', async () => {
      DCDO.set('curriculum-quick-assign-recs-enabled', true);
      experimentsSpy.mockReturnValue(false);
      statsigSpy.mockResolvedValue(true);

      const wrapper = render({
        updateSection: () => {},
        sectionCourse: {},
        isNewSection: true,
      });
      const banner = () => wrapper.find('RecommendedCoursesBanner');
      await settle(wrapper, () => banner().length > 0);

      expect(statsigSpy).toHaveBeenCalledWith(
        'Assigning_Recommended_Curriculum_2026',
        'showRecommendedCourses',
        false
      );
      expect(banner().prop('recommendedCourses')).toEqual([OFFERED]);
    });

    it('reports but does not show them to the Statsig control group', async () => {
      DCDO.set('curriculum-quick-assign-recs-enabled', true);
      experimentsSpy.mockReturnValue(false);
      const onRecommendedCoursesChange = jest.fn();

      const wrapper = render({
        updateSection: () => {},
        sectionCourse: {},
        isNewSection: true,
        onRecommendedCoursesChange,
      });
      await settle(wrapper, () => false);

      expect(statsigSpy).toHaveBeenCalledTimes(1);
      expect(onRecommendedCoursesChange).toHaveBeenLastCalledWith([OFFERED]);
      expect(wrapper.find('RecommendedCoursesBanner')).toHaveLength(0);
      expect(
        eventsNamed(EVENTS.RECOMMENDED_COURSES_SECTION_SETUP_VISITED)
      ).toHaveLength(0);
    });

    it('allocates only new sections with the DCDO flag on and the experiment flag off', () => {
      experimentsSpy.mockReturnValue(false);
      render({updateSection: () => {}, sectionCourse: {}, isNewSection: true});

      DCDO.set('curriculum-quick-assign-recs-enabled', true);
      render({
        updateSection: () => {},
        sectionCourse: {},
        initialParticipantType: 'student',
        isNewSection: false,
      });

      experimentsSpy.mockReturnValue(true);
      render({updateSection: () => {}, sectionCourse: {}, isNewSection: true});

      expect(statsigSpy).not.toHaveBeenCalled();
    });

    it('does not fetch them when only the experiment flag is on', () => {
      experimentsSpy.mockReturnValue(true);

      render({updateSection: () => {}, sectionCourse: {}, isNewSection: true});

      expect(fetchedRecommendations()).toBe(false);
    });
  });

  it('updates caret direction when clicked', () => {
    const wrapper = render({
      updateSection: () => {},
      sectionCourse: {},
      isNewSection: true,
    });

    const elementaryButton = () =>
      wrapper.find('button[id="uitest-elementary-button"]');
    expect(elementaryButton().find(FontAwesomeV6Icon).prop('iconName')).toBe(
      'caret-right'
    );
    elementaryButton().simulate('click', {preventDefault: () => {}});
    expect(elementaryButton().find(FontAwesomeV6Icon).prop('iconName')).toBe(
      'caret-down'
    );
  });

  it('opens and closes version dropdowns with table open and collapse', () => {
    const wrapper = render({
      updateSection: () => {},
      sectionCourse: {},
      isNewSection: true,
    });

    const elementaryButton = () =>
      wrapper.find('button[id="uitest-elementary-button"]');

    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(0);
    elementaryButton().simulate('click', {preventDefault: () => {}});
    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(1);
    elementaryButton().simulate('click', {preventDefault: () => {}});
    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(0);
  });

  it('leaves dropdowns alone when decide later clicked', () => {
    const wrapper = render({
      updateSection: () => {},
      sectionCourse: {},
      isNewSection: true,
    });

    const checkbox = () => wrapper.find('input[type="checkbox"]');
    const elementaryButton = () =>
      wrapper.find('button[id="uitest-elementary-button"]');

    // No dropdowns active at beginning
    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(0);

    // Toggle decide later, verify its state changes.
    expect(checkbox().props().checked).toBe(false);
    checkbox().simulate('change');
    expect(checkbox().props().checked).toBe(true);

    // Still no dropdowns active
    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(0);

    // Uncheck decide later, still no dropdowns active
    checkbox().simulate('change');
    expect(checkbox().props().checked).toBe(false);
    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(0);

    // Open elementary dropdown
    elementaryButton().simulate('click', {preventDefault: () => {}});
    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(1);

    // Toggle decide later on and off, dropdown remains active
    checkbox().simulate('change');
    expect(checkbox().props().checked).toBe(true);
    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(1);
    checkbox().simulate('change');
    expect(checkbox().props().checked).toBe(false);
    expect(wrapper.find('VersionUnitDropdowns')).toHaveLength(1);
  });

  // Regression: an existing section's assigned version is not offered in the
  // requested language, but a sibling version keeps the course from being
  // filtered out entirely. The assigned version must still be selectable rather
  // than crashing on a missing course_version lookup.
  it('keeps the assigned version when locale filtering would drop it', async () => {
    // Two versions: 700 is offered in the current locale (en-US) and keeps the
    // course alive; 726 is the section's assigned version, offered only in it-IT.
    const offerings = {
      high: {
        Course: {
          'Year Long': [
            {
              id: 73,
              key: 'csa',
              display_name: 'Computer Science A',
              course_versions: [
                [
                  700,
                  {
                    id: 700,
                    key: '2020',
                    name: 'CSA (en-US)',
                    type: 'UnitGroup',
                    is_stable: true,
                    is_recommended: true,
                    locale_codes: ['en-US'],
                    units: {900: {id: 900, name: 'U1', position: 1}},
                  },
                ],
                [
                  726,
                  {
                    id: 726,
                    key: '2022',
                    name: 'CSA (it-IT)',
                    type: 'UnitGroup',
                    is_stable: true,
                    is_recommended: false,
                    locale_codes: ['it-IT'],
                    units: {
                      3159: {
                        id: 3159,
                        name: 'OOP',
                        position: 1,
                        lesson_extras_available: true,
                        text_to_speech_enabled: true,
                      },
                    },
                  },
                ],
              ],
            },
          ],
        },
      },
    };

    window.fetch = jest
      .fn()
      .mockResolvedValue({json: () => Promise.resolve(offerings)});
    const updateSection = jest.fn();

    let wrapper;
    await act(async () => {
      wrapper = render({
        updateSection,
        sectionCourse: {courseOfferingId: 73, versionId: 726, unitId: 3159},
        initialParticipantType: 'student',
        courseFilters: {currentLocale: true},
        isNewSection: false,
      });
    });
    await settle(wrapper, () => updateSection.mock.calls.length > 0);

    // The component settled instead of crashing on courseVersion.units, and the
    // assigned (out-of-locale) version was selected with its unit metadata.
    expect(wrapper.find(Spinner)).toHaveLength(0);
    expect(updateSection).toHaveBeenCalledWith(
      'course',
      expect.objectContaining({
        courseOfferingId: 73,
        versionId: 726,
        unitId: 3159,
        lessonExtrasAvailable: true,
        textToSpeechEnabled: true,
      })
    );
  });
});
