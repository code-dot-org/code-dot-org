import {defaultUnitFields} from '@cdo/apps/templates/sectionsRefresh/QuickAssignTableHelpers';

describe('defaultUnitFields', () => {
  it('selects the lowest-positioned unit of a multi-unit version', () => {
    const courseVersion = {
      units: {
        10: {
          id: 10,
          position: 2,
          lesson_extras_available: false,
          text_to_speech_enabled: false,
        },
        20: {
          id: 20,
          position: 1,
          lesson_extras_available: true,
          text_to_speech_enabled: true,
        },
      },
    };

    expect(defaultUnitFields(courseVersion)).toEqual({
      unitId: 20,
      lessonExtrasAvailable: true,
      textToSpeechEnabled: true,
    });
  });

  it('selects no unit for a single-unit version but keeps its settings', () => {
    const courseVersion = {
      units: {
        10: {
          id: 10,
          position: null,
          lesson_extras_available: true,
          text_to_speech_enabled: false,
        },
      },
    };

    expect(defaultUnitFields(courseVersion)).toEqual({
      unitId: null,
      lessonExtrasAvailable: true,
      textToSpeechEnabled: false,
    });
  });

  it('skips hidden units when choosing a default, even with one visible unit', () => {
    const courseVersion = {
      units: {
        10: {id: 10, position: 1, hide_within_course: true},
        20: {
          id: 20,
          position: 2,
          hide_within_course: false,
          lesson_extras_available: true,
          text_to_speech_enabled: false,
        },
      },
    };

    expect(defaultUnitFields(courseVersion)).toEqual({
      unitId: 20,
      lessonExtrasAvailable: true,
      textToSpeechEnabled: false,
    });
  });

  it('selects no unit when all units are hidden', () => {
    expect(
      defaultUnitFields({
        units: {
          10: {id: 10, position: 1, hide_within_course: true},
          20: {id: 20, position: 2, hide_within_course: true},
        },
      })
    ).toEqual({
      unitId: null,
      lessonExtrasAvailable: undefined,
      textToSpeechEnabled: undefined,
    });
  });

  it('selects no unit when the version is unknown', () => {
    expect(defaultUnitFields(undefined)).toEqual({
      unitId: null,
      lessonExtrasAvailable: undefined,
      textToSpeechEnabled: undefined,
    });
  });
});
