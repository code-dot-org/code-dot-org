import {
  ChallengeGallery,
  ChallengeRoute,
  LessonDeepDiveContainer,
  LessonDeepDiveData,
  SendEvent,
  TutorGalleryData,
} from '@code-dot-org/lesson-deep-dive';
import React, {FC, useCallback} from 'react';
import {Navigate, Route, Routes} from 'react-router-dom';

import AichatContextManager from '@cdo/apps/aichat/aichatContextManager';
import {getClientApi} from '@cdo/apps/aichat/api/client';
import TutorVideo from '@cdo/apps/jsonVideo/TutorVideo';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import experiments from '@cdo/apps/util/experiments';
import {useAppSelector} from '@cdo/apps/util/reduxHooks';
import {AiChatClientTypes} from '@cdo/generated-scripts/sharedConstants';

import {useLessonDeepDiveChallengesEnabled} from '../hooks/useLessonDeepDiveChallengesEnabled';

import {STICKER_SECTIONS} from './lessonDeepDive/ChallengeActivities/stickers';
import WhiteboardChallenge from './lessonDeepDive/ChallengeActivities/WhiteboardChallenge';
import TutorChat from './lessonDeepDive/ReviewModalities/TutorChat';
import TutorFeedback from './lessonDeepDive/SkillsCheck/TutorFeedback';

const sendEvent: SendEvent = (name, payload) =>
  analyticsReporter.sendEvent(name, payload);

interface TutorAppProps {
  lessonDeepDiveData: LessonDeepDiveData | null;
  tutorGalleryData: TutorGalleryData | null;
}

const TutorApp: FC<TutorAppProps> = ({
  lessonDeepDiveData,
  tutorGalleryData,
}) => {
  const defaultRoute = lessonDeepDiveData ? 'welcome' : 'gallery';
  const challengesEnabled = useLessonDeepDiveChallengesEnabled();
  // The gallery events measure teacher review only.
  const isTeacher = !!tutorGalleryData?.is_teacher;

  const handleGalleryViewed = (sectionId: number | null, unitId: number) => {
    if (!isTeacher) return;
    analyticsReporter.sendEvent(EVENTS.TUTOR_PLUS_GALLERY_VIEWED, {
      section_id: sectionId,
      unit_id: unitId,
    });
  };

  const handleVisibilityToggled = (
    sectionId: number | null,
    responseId: number,
    approved: boolean
  ) => {
    if (!isTeacher) return;
    analyticsReporter.sendEvent(EVENTS.TUTOR_PLUS_GALLERY_VISIBILITY_TOGGLED, {
      section_id: sectionId,
      project_id: responseId,
      is_visible: approved,
    });
  };

  const handleReactionAdded = (
    sectionId: number | null,
    responseId: number
  ) => {
    if (!isTeacher) return;
    analyticsReporter.sendEvent(EVENTS.TUTOR_PLUS_GALLERY_REACTION_ADDED, {
      section_id: sectionId,
      project_id: responseId,
    });
  };
  const userId = useAppSelector(state => state.currentUser.userId);
  const lessonId = lessonDeepDiveData?.lessonId;
  const lessonName = lessonDeepDiveData?.lessonName;

  const reportModalityClick = useCallback(
    (modality: string) =>
      analyticsReporter.sendEvent(
        EVENTS.AI_TUTOR_LESSON_DEEP_DIVE_MODALITY_CLICKED,
        {modality, lessonId, lessonName, userId}
      ),
    [lessonId, lessonName, userId]
  );

  const transcribeAudio = useCallback(
    async (audio: Blob) => {
      AichatContextManager.setContext({
        clientType: AiChatClientTypes.LESSON_DEEP_DIVE,
        currentLevelId: null,
        scriptId: null,
        channelId: undefined,
        lessonId,
      });
      const aichatClientApi = await getClientApi();
      return aichatClientApi.transcribeAudio(audio);
    },
    [lessonId]
  );

  return (
    <Routes>
      <Route index element={<Navigate to={defaultRoute} replace />} />
      {lessonDeepDiveData && (
        <>
          <Route
            path=":screenId"
            element={
              experiments.isEnabledAllowingQueryString(
                experiments.LESSON_TUTOR
              ) && (
                <LessonDeepDiveContainer
                  lessonDeepDiveData={lessonDeepDiveData}
                  challengesEnabled={challengesEnabled}
                  VideoPlayer={TutorVideo}
                  TutorChat={TutorChat}
                  TutorFeedback={TutorFeedback}
                  sendEvent={sendEvent}
                  onModalitySelected={reportModalityClick}
                />
              )
            }
          />
          <Route
            path="challenge/:challengeId/:modality"
            element={
              <ChallengeRoute
                lessonId={lessonDeepDiveData.lessonId}
                challengesEnabled={challengesEnabled}
                WhiteboardChallenge={WhiteboardChallenge}
                transcribeAudio={transcribeAudio}
                stickerSections={STICKER_SECTIONS}
                sendEvent={sendEvent}
              />
            }
          />
        </>
      )}
      {tutorGalleryData && challengesEnabled && (
        <Route
          path="gallery"
          element={
            <ChallengeGallery
              tutorGalleryData={tutorGalleryData}
              onViewed={handleGalleryViewed}
              onVisibilityToggled={handleVisibilityToggled}
              onReactionAdded={handleReactionAdded}
            />
          }
        />
      )}
    </Routes>
  );
};

export default TutorApp;
