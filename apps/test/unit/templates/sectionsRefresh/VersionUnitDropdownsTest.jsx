import {mount} from 'enzyme'; // eslint-disable-line no-restricted-imports
import React from 'react';

import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import VersionUnitDropdowns from '@cdo/apps/templates/sectionsRefresh/VersionUnitDropdowns';
import AssignmentVersionSelector from '@cdo/apps/templates/teacherDashboard/AssignmentVersionSelector';

import {highSchoolCourseOfferings} from './CourseOfferingsTestData';

const csdOffering = highSchoolCourseOfferings['high']['Course'][
  'Year Long'
].find(obj => obj.id === 74);

const DEFAULT_PROPS = {
  courseOffering: csdOffering,
  updateCourse: () => {},
  sectionCourse: {
    courseOfferingId: 74,
    displayName: 'Computer Science Discoveries',
    versionId: 737,
  },
};

const setUpMount = (overrideProps = {}) => {
  console.log();
  const props = {...DEFAULT_PROPS, ...overrideProps};
  return mount(<VersionUnitDropdowns {...props} />);
};

describe('VersionUnitDropdowns', () => {
  it('renders the CSD unit selections', () => {
    const wrapper = setUpMount();

    // Counts all dropdown options across the two lists
    expect(wrapper.find('option').length).toBe(5);
    expect(wrapper.contains("Problem Solving and Computing ('22-'23)")).toBe(
      true
    );
    expect(wrapper.contains("Web Development ('22-'23)")).toBe(true);
  });

  it('assigns correct tts and lesson extras when unit selected', () => {
    const updateSpy = jest.fn();
    const wrapper = setUpMount({updateCourse: updateSpy});

    expect(updateSpy).not.toHaveBeenCalled();
    wrapper
      .find('select')
      .at(1)
      .simulate('change', {target: {value: 5080}});
    expect(updateSpy).toHaveBeenCalledWith({
      courseOfferingId: 74,
      displayName: 'Computer Science Discoveries',
      versionId: 737,
      unitId: 5080,
      lessonExtrasAvailable: false,
      textToSpeechEnabled: true,
    });
  });

  it('selects the first unit of a newly chosen version', () => {
    const updateSpy = jest.fn();
    const wrapper = setUpMount({
      updateCourse: updateSpy,
      sectionCourse: {
        courseOfferingId: 74,
        displayName: 'Computer Science Discoveries',
        versionId: 737,
        unitId: 5089,
      },
    });

    wrapper.find(AssignmentVersionSelector).prop('onChangeVersion')(736);
    expect(updateSpy).toHaveBeenCalledWith({
      courseOfferingId: 74,
      displayName: 'Computer Science Discoveries',
      versionId: 736,
      unitId: 182,
      lessonExtrasAvailable: false,
      textToSpeechEnabled: true,
    });
  });

  it('hides hidden units unless they are already assigned', () => {
    const courseOffering = {
      course_versions: [
        [
          1,
          {
            id: 1,
            units: {
              10: {
                id: 10,
                name: 'Hidden unit',
                position: 1,
                hide_within_course: true,
              },
              20: {id: 20, name: 'Visible unit', position: 2},
            },
          },
        ],
      ],
    };
    const sectionCourse = {versionId: 1, unitId: 20};
    const wrapper = setUpMount({courseOffering, sectionCourse});

    expect(wrapper.find('option').map(option => option.text())).toEqual([
      'Visible unit',
      '',
    ]);

    wrapper.setProps({sectionCourse: {...sectionCourse, unitId: 10}});
    expect(wrapper.find('select').prop('value')).toBe(10);
    expect(wrapper.find('option').map(option => option.text())).toEqual([
      'Hidden unit',
      'Visible unit',
      '',
    ]);
  });

  describe('unit change event', () => {
    let sendEventSpy;

    beforeEach(() => {
      sendEventSpy = jest
        .spyOn(analyticsReporter, 'sendEvent')
        .mockImplementation(() => {});
    });

    afterEach(() => {
      sendEventSpy.mockRestore();
    });

    const changeUnit = (wrapper, value) =>
      wrapper.find('select').at(1).simulate('change', {target: {value}});

    it('sends the course, unit path and page on Section Setup', () => {
      changeUnit(setUpMount({isNewSection: true}), 5080);
      expect(sendEventSpy).toHaveBeenCalledWith(
        EVENTS.COURSE_UNIT_CHANGED_IN_DROPDOWN,
        {
          course_name: 'csd',
          unit_path: '/courses/csd-2022/units/1',
          page: 'section_setup',
        }
      );
    });

    it('sends section_settings when editing a section', () => {
      changeUnit(setUpMount({isNewSection: false}), 5080);
      expect(sendEventSpy).toHaveBeenCalledWith(
        EVENTS.COURSE_UNIT_CHANGED_IN_DROPDOWN,
        expect.objectContaining({page: 'section_settings'})
      );
    });

    it('sends a null unit path for the blank option', () => {
      changeUnit(setUpMount({isNewSection: true}), '__noAssignment__');
      expect(sendEventSpy).toHaveBeenCalledWith(
        EVENTS.COURSE_UNIT_CHANGED_IN_DROPDOWN,
        expect.objectContaining({unit_path: null})
      );
    });

    it('sends nothing when the version changes', () => {
      const wrapper = setUpMount({isNewSection: true});
      wrapper.find(AssignmentVersionSelector).prop('onChangeVersion')(736);
      expect(sendEventSpy).not.toHaveBeenCalled();
    });
  });
});
