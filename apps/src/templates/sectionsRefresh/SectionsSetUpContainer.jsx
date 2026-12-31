import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import Link from '@code-dot-org/component-library/link';
import {Typography, Button as MuiButton} from '@mui/material';
import classnames from 'classnames';
import _ from 'lodash';
import PropTypes from 'prop-types';
import React, {useState, useCallback, useRef, useEffect} from 'react';
import {Provider, useSelector} from 'react-redux';

import {queryParams} from '@cdo/apps/code-studio/utils';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import {getStore} from '@cdo/apps/redux';
import InfoHelpTip from '@cdo/apps/sharedComponents/InfoHelpTip';
import Notification, {
  NotificationType,
} from '@cdo/apps/sharedComponents/Notification';
import Spinner from '@cdo/apps/sharedComponents/Spinner';
import GlobalEditionWrapper from '@cdo/apps/templates/GlobalEditionWrapper';
import CoteacherSettings from '@cdo/apps/templates/sectionsRefresh/coteacherSettings/CoteacherSettings';
import {navigateToHref} from '@cdo/apps/utils';
import {
  CapLinks,
  SectionLoginType,
} from '@cdo/generated-scripts/sharedConstants';
import i18n from '@cdo/locale';

import {
  COLORS,
  EMOJIS,
} from '../studioHomepages/teacherHomepageV2/sectionAvatars/avatarConstants';

import AdvancedSettingToggles from './AdvancedSettingToggles';
import {getCoteacherMetricInfoFromSection} from './coteacherSettings/CoteacherUtils';
import CurriculumQuickAssign from './CurriculumQuickAssign';
import SingleSectionSetUp from './SingleSectionSetUp';

import moduleStyles from './sections-refresh.module.scss';

const FORM_ID = 'sections-set-up-container';
const SECTIONS_API = '/api/v1/sections';
const NEW = 'New';

/**
 * Returns the course properties of the Section Setup Completed event.
 * @param {?{source: ('card'|'quick_assign_table'), courseKey: string}} courseSelection
 *   The section's course offering key and how it was picked; null when the
 *   section has no course.
 * @param {?Object[]} recommendedCourses The assignable recommended courses,
 *   whether or not the banner showed them, as CourseOffering#summarize_for_catalog hashes;
 *   null when recommendations are off.
 * @returns {{courseName: ?string, isRecommendedCourse: boolean, courseSelectionSource: ?string}}
 */
export const courseSelectionProperties = (
  courseSelection,
  recommendedCourses
) => {
  const courseKey = courseSelection?.courseKey ?? null;
  return {
    courseName: courseKey,
    isRecommendedCourse: !!recommendedCourses?.some(
      course => course.key === courseKey
    ),
    courseSelectionSource: courseSelection?.source ?? null,
  };
};

// Custom hook to update the list of sections to create
// Currently, this hook returns three things:
//   - sections: list of objects that represent the sections to create
//   - updateSection: function to update the section at the given index
//   - batchUpdateSection: function to update multiple section properties at once
const useSections = section => {
  const isNewStudentSection =
    !section && queryParams('participantType') === 'student';

  const gradesTeaching = useSelector(
    state => state.currentUser?.gradesTeaching || []
  );

  const [sections, setSections] = useState(() => {
    if (section) return [section];
    return [
      {
        pairingAllowed: true,
        restrictSection: false,
        ttsAutoplayEnabled: false,
        lessonExtras: true,
        course: {textToSpeechEnabled: false, lessonExtrasAvailable: false},
        avatar_color: _.random(0, COLORS.length - 1),
        avatar_emoji: _.random(0, EMOJIS.length - 1),
        ...(isNewStudentSection &&
          gradesTeaching.length > 0 && {grades: gradesTeaching}),
      },
    ];
  });

  // If gradesTeaching wasn't populated at mount time (async fetch not yet
  // complete), apply it once data arrives — unless the user already touched
  // the grades field.
  const gradesApplied = useRef(gradesTeaching.length > 0);
  useEffect(() => {
    if (
      isNewStudentSection &&
      !gradesApplied.current &&
      gradesTeaching.length > 0
    ) {
      gradesApplied.current = true;
      setSections(prev => [{...prev[0], grades: gradesTeaching}]);
    }
  }, [gradesTeaching, isNewStudentSection]);

  const updateSection = (sectionIdx, keyToUpdate, val) => {
    if (keyToUpdate === 'grades') {
      // User explicitly set grades; don't override with gradesTeaching.
      gradesApplied.current = true;
    }
    const newSections = sections.map((section, idx) => {
      if (idx === sectionIdx) {
        return {
          ...section,
          [keyToUpdate]: val,
        };
      } else {
        return section;
      }
    });

    setSections(newSections);
  };

  const batchUpdateSection = (sectionIdx, updateList) => {
    const newSections = sections.map((section, idx) => {
      if (idx === sectionIdx) {
        return {...section, ...updateList};
      }
    });

    setSections(newSections);
  };

  return [sections, updateSection, batchUpdateSection];
};

export default function SectionsSetUpContainer({
  isUsersFirstSection,
  sectionToBeEdited,
  userCountry,
  defaultRedirectUrl,
  setIsEditInProgress = value => {},
  isLoading = false,
}) {
  const [sections, updateSection, batchUpdateSection] =
    useSections(sectionToBeEdited);
  const updateSectionAndSetEditInProgress = (sectionIdx, keyToUpdate, val) => {
    updateSection(sectionIdx, keyToUpdate, val);

    setIsEditInProgress(true);
  };

  const batchUpdateSectionAndSetEditInProgress = (sectionIdx, updateList) => {
    batchUpdateSection(sectionIdx, updateList);
    setIsEditInProgress(true);
  };
  const [isCoteacherOpen, setIsCoteacherOpen] = useState(false);
  const [advancedSettingsOpen, setAdvancedSettingsOpen] = useState(false);
  const [isSaveInProgress, setIsSaveInProgress] = useState(false);
  const [coteachersToAdd, setCoteachersToAdd] = useState([]);

  const isNewSection = !sectionToBeEdited;
  const initialSectionRef = useRef(sectionToBeEdited);
  const recommendedCoursesRef = useRef(null);
  const courseSelectionRef = useRef(null);

  const caret = isOpen => (isOpen ? 'caret-down' : 'caret-right');

  const toggleIsCoteacherOpen = useCallback(
    () => setIsCoteacherOpen(!isCoteacherOpen),
    [isCoteacherOpen]
  );

  const toggleAdvancedSettingsOpen = useCallback(
    () => setAdvancedSettingsOpen(!advancedSettingsOpen),
    [advancedSettingsOpen]
  );

  // createdSectionId comes from the API response: for a new section, the
  // local form state has no id until the server assigns one.
  const recordSectionSetupEvent = (section, createdSectionId) => {
    const initialSection = initialSectionRef.current;
    /*
    We do not currently store version year on the section, and the version dropdown
    does not update it. We will need to query all course offerings or set up a new
    course offerings controller function to populate previousVersionYear and newVersionYear.
    */
    if (isNewSection) {
      analyticsReporter.sendEvent(EVENTS.SECTION_SETUP_COMPLETED, {
        sectionId: createdSectionId ?? null,
        sectionUnitId: section.course?.unitId,
        sectionCurriculumLocalizedName: section.course?.displayName,
        sectionCurriculum: section.course?.courseOfferingId, //this is course Offering id
        sectionCurriculumVersionYear: section.course?.versionYear,
        sectionGrade: section.grade ? section.grade[0] : null,
        sectionLockSelection: section.restrictSection,
        sectionName: section.name,
        sectionPairProgramSelection: section.pairingAllowed,
        flowVersion: NEW,
        isOnTeacherDashboard: location.pathname.includes('teacher_dashboard'),
        ...courseSelectionProperties(
          courseSelectionRef.current,
          recommendedCoursesRef.current
        ),
      });
    }
    /*
    We want to send a 'curriculum assigned' event if this is not a new section
    (the check for initialSection) and if we are changing the courseOffering
    or the unit (hence the checks before and after the ||).
    */
    if (
      (section.course?.courseOfferingId &&
        initialSection &&
        section.course?.courseOfferingId !==
          initialSection.course?.courseOfferingId) ||
      (section.course?.unitId &&
        initialSection &&
        section.course?.unitId !== initialSection.course?.unitId)
    ) {
      analyticsReporter.sendEvent(EVENTS.CURRICULUM_ASSIGNED, {
        sectionName: section.name,
        sectionId: section.id,
        sectionLoginType: section.loginType,
        previousUnitId: initialSection.course?.unitId,
        previousCourseId: initialSection.course?.courseOfferingId,
        previousCourseVersionId: initialSection.course?.versionId,
        previousVersionYear: null,
        newUnitId: section.course?.unitId,
        newCourseId: section.course?.courseOfferingId,
        newCourseVersionId: section.course?.courseVersionId,
        newVersionYear: null,
        flowVersion: NEW,
        isOnTeacherDashboard: location.pathname.includes('teacher_dashboard'),
      });
    }
  };

  const saveSection = (section, createAnotherSection, coteachersToAdd) => {
    setIsEditInProgress(false);

    const shouldShowCelebrationDialogOnRedirect = !!isUsersFirstSection;
    // Determine data sources and save method based on new vs edit section
    const dataUrl = isNewSection
      ? SECTIONS_API
      : `${SECTIONS_API}/${section.id}`;
    const method = isNewSection ? 'POST' : 'PATCH';
    const loginType = isNewSection
      ? queryParams('loginType')
      : section.loginType;
    const participantType = isNewSection
      ? queryParams('participantType')
      : section.participantType;
    const redirectUrl = queryParams('redirectToPage');

    const form = document.querySelector(`#${FORM_ID}`);
    // If we find a missing field in the form, report which one and reset save status
    if (!form.checkValidity()) {
      form.reportValidity();
      setIsSaveInProgress(false);
      return;
    }

    // Checking that the csrf-token exists since it is disabled on test
    const csrfToken = document.querySelector('meta[name="csrf-token"]')
      ? document.querySelector('meta[name="csrf-token"]').attributes['content']
          .value
      : null;

    const computedGrades =
      participantType === 'student' ? section.grade : ['pl'];

    const section_data = {
      login_type: loginType,
      participant_type: participantType,
      course_offering_id: section.course?.courseOfferingId,
      course_version_id: section.course?.versionId,
      unit_id: section.course?.unitId,
      restrict_section: section.restrictSection,
      lesson_extras: section.lessonExtras,
      pairing_allowed: section.pairingAllowed,
      tts_autoplay_enabled: section.ttsAutoplayEnabled,
      sharing_disabled: section.sharingDisabled,
      grades: computedGrades,
      instructor_emails: coteachersToAdd,
      ...section,
    };

    fetch(dataUrl, {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify(section_data),
    })
      .then(response => {
        return response.json();
      })
      .then(data => {
        recordSectionSetupEvent(section, data.id);
        coteachersToAdd.forEach(() => {
          analyticsReporter.sendEvent(
            EVENTS.COTEACHER_INVITE_SENT,
            getCoteacherMetricInfoFromSection(section)
          );
        });
        // Redirect to the given redirectUrl if present, otherwise redirect to the
        // sections list on the homepage.
        let url =
          window.location.origin +
          (redirectUrl ? `/${redirectUrl}` : defaultRedirectUrl);
        if (!redirectUrl) {
          if (createAnotherSection) {
            url += '?openAddSectionDialog=true';
          } else if (shouldShowCelebrationDialogOnRedirect) {
            url += '?showSectionCreationDialog=true';
          }
        }
        navigateToHref(url);
      })
      .catch(err => {
        setIsSaveInProgress(false);
        setIsEditInProgress(true);
        console.error(err);
      });
  };

  const consolidatedCourseData = () => {
    if (sections[0].courseOfferingId !== null) {
      return {
        courseOfferingId: sections[0].courseOfferingId,
        versionId: sections[0].courseVersionId,
        unitId: sections[0].unitId,
        lessonExtrasAvailable: sections[0].lessonExtras,
        textToSpeechEnabled: sections[0].ttsAutoplayEnabled,
        displayName: sections[0].courseDisplayName,
      };
    } else {
      return null;
    }
  };

  const renderChildAccountPolicyNotification = () => {
    const isEmailLoggin = queryParams('loginType') === 'email';
    const isStudentSection = queryParams('participantType') === 'student';
    const isCapCountry = ['US', 'RD'].includes(userCountry);
    // We want to display a Child Account Policy warning notification for US
    // teachers who are creating a new section with email logins.
    if (isCapCountry && isStudentSection && isEmailLoggin) {
      return (
        <Provider store={getStore()}>
          <Notification
            type={NotificationType.warning}
            notice=""
            details={i18n.childAccountPolicy_CreateSectionsWarning()}
            detailsLink={CapLinks.PARENTAL_CONSENT_GUIDE_URL}
            detailsLinkNewWindow={true}
            detailsLinkText={i18n.childAccountPolicy_LearnMore()}
            dismissible={false}
          />
        </Provider>
      );
    } else {
      return null;
    }
  };

  const renderExpandableSection = (
    sectionId,
    sectionTitle,
    sectionContent,
    isOpen,
    toggleIsOpen
  ) => {
    return (
      <div className={moduleStyles.withBorderBottom}>
        <MuiButton
          id={sectionId}
          className={moduleStyles.advancedSettingsButton}
          variant="text"
          color="tertiary"
          startIcon={<FontAwesomeV6Icon iconName={caret(isOpen)} />}
          onClick={toggleIsOpen}
          type="button"
        >
          <Typography variant="h3" gutterBottom>
            {sectionTitle()}
          </Typography>
        </MuiButton>
        <div>{isOpen && sectionContent()}</div>
      </div>
    );
  };

  const renderAdvancedSettings = () => {
    return renderExpandableSection(
      'uitest-expandable-settings',
      () => i18n.advancedSettings(),
      () => (
        <AdvancedSettingToggles
          updateSection={(key, val) =>
            updateSectionAndSetEditInProgress(0, key, val)
          }
          section={sections[0]}
          label={i18n.pairProgramming()}
        />
      ),
      advancedSettingsOpen,
      toggleAdvancedSettingsOpen
    );
  };

  const renderCoteacherSection = () => {
    const isCoTeacherManagementDisabled =
      sections[0].primaryInstructor?.ltiRosterSyncEnabled === true &&
      sections[0].loginType === SectionLoginType.lti_v1;

    return renderExpandableSection(
      'uitest-expandable-coteacher',
      () => (
        <div>
          {i18n.coteacherAdd()}
          <InfoHelpTip
            id={'coteacher-toggle-info'}
            content={i18n.coteacherAddTooltip()}
          />
        </div>
      ),
      () => (
        <CoteacherSettings
          sectionId={sections[0].id}
          sectionInstructors={sections[0].sectionInstructors}
          primaryTeacher={sections[0].primaryInstructor}
          setCoteachersToAdd={value => {
            setCoteachersToAdd(value);
            setIsEditInProgress(true);
          }}
          coteachersToAdd={coteachersToAdd}
          sectionMetricInformation={getCoteacherMetricInfoFromSection(
            sections[0]
          )}
          disabled={isCoTeacherManagementDisabled}
        />
      ),
      isCoteacherOpen,
      toggleIsCoteacherOpen
    );
  };

  return (
    <form id={FORM_ID}>
      {isNewSection && (
        <>
          <Typography
            className={moduleStyles.noMarginBottomParagraph}
            variant="body2"
            gutterBottom
          >
            {i18n.setUpClassSectionsSubheader()}
          </Typography>
          <Link
            size="m"
            type="primary"
            href="https://support.code.org/hc/en-us/articles/115000488132-Creating-a-Class-Section"
            openInNewTab
            className={moduleStyles.whyCreateSectionLink}
          >
            {i18n.setUpClassSectionsSubheaderLink()}
          </Link>
        </>
      )}
      {renderChildAccountPolicyNotification()}
      <SingleSectionSetUp
        sectionNum={1}
        section={sections[0]}
        updateSection={(key, val) =>
          updateSectionAndSetEditInProgress(0, key, val)
        }
        batchUpdateSection={updateList =>
          batchUpdateSectionAndSetEditInProgress(0, updateList)
        }
        isNewSection={isNewSection}
        isLoading={isLoading}
      />
      {isLoading ? (
        <>
          <Typography variant="h3" gutterBottom>
            {i18n.assignCurriculum()}
          </Typography>
          <div className={moduleStyles.loadingSpinner}>
            <Spinner />
          </div>
        </>
      ) : (
        <>
          {/* Allow the curriculum quick assign region to be configured per-region */}
          <GlobalEditionWrapper
            component={CurriculumQuickAssign}
            componentId="CurriculumQuickAssign"
            props={{
              id: 'uitest-curriculum-quick-assign',
              isNewSection: isNewSection,
              updateSection: (key, val) => updateSection(0, key, val),
              setIsEditInProgress: setIsEditInProgress,
              sectionCourse: sections[0].course || consolidatedCourseData(),
              initialParticipantType: sections[0].participantType,
              onRecommendedCoursesChange: courses => {
                recommendedCoursesRef.current = courses;
              },
              onCourseSelectionChange: selection => {
                courseSelectionRef.current = selection;
              },
            }}
          />

          <div
            className={classnames(
              moduleStyles.containerWithMarginTop,
              moduleStyles.withBorderTop
            )}
          >
            {renderCoteacherSection()}
            {renderAdvancedSettings()}
          </div>
          <div
            className={classnames(
              moduleStyles.splitButtonsContainer,
              moduleStyles.containerWithMarginTop
            )}
          >
            {isNewSection && ( // Only show 'save and add another' button when creating a new section
              <MuiButton
                className={moduleStyles.buttonLeft}
                variant="outlined"
                color="tertiary"
                startIcon={<FontAwesomeV6Icon iconName="plus" />}
                onClick={() => saveSection(sections[0], true, coteachersToAdd)}
                type="button"
              >
                {i18n.addAnotherClassSection()}
              </MuiButton>
            )}
            <MuiButton
              className={moduleStyles.buttonRight}
              id="uitest-save-section-changes"
              variant="contained"
              color="primary"
              disabled={isSaveInProgress}
              onClick={() => {
                setIsSaveInProgress(true);
                saveSection(sections[0], false, coteachersToAdd);
              }}
              type="button"
            >
              {isSaveInProgress
                ? i18n.saving()
                : isNewSection
                ? i18n.finishCreatingSections()
                : i18n.save()}
            </MuiButton>
          </div>
        </>
      )}
    </form>
  );
}

SectionsSetUpContainer.propTypes = {
  isUsersFirstSection: PropTypes.bool,
  sectionToBeEdited: PropTypes.object,
  userCountry: PropTypes.string,
  defaultRedirectUrl: PropTypes.string.isRequired,
  setIsEditInProgress: PropTypes.func,
  isLoading: PropTypes.bool,
};
