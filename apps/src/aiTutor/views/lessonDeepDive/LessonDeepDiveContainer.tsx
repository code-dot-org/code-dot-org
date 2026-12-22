import {
  FizzyButton,
  InterventionBox,
  LessonSummaryCard,
  LevelsAttemptedBox,
  NextStepPicker,
  PreSkillsCheck,
  ReflectionBox,
  ReflectionData,
  ReflectionValue,
  SendEvent,
  SkillsCheck,
  TimeSpentBox,
  TutorSummaryBox,
  ValidatedLevelsBox,
  WelcomeBox,
} from '@code-dot-org/lesson-deep-dive';
import React, {FC, useCallback, useEffect, useMemo, useState} from 'react';
import {useNavigate, useParams} from 'react-router-dom';

import {useLessonDeepDiveChallengesEnabled} from '@cdo/apps/aiTutor/hooks/useLessonDeepDiveChallengesEnabled';
import TutorVideo from '@cdo/apps/jsonVideo/TutorVideo';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import experiments from '@cdo/apps/util/experiments';
import HttpClient from '@cdo/apps/util/HttpClient';
import {useAppSelector} from '@cdo/apps/util/reduxHooks';
import {LessonObjectiveReflectionValues} from '@cdo/generated-scripts/sharedConstants';

import TutorChat from './ReviewModalities/TutorChat';
import TutorFeedback from './SkillsCheck/TutorFeedback';
import {LessonDeepDiveData} from './types';

import styles from './lesson-deep-dive-container.module.scss';

const BOX_IDS = [
  'welcome',
  'levels-attempted',
  'time-spent',
  'validated-levels',
  'lesson-summary',
  'reflection',
  'next-step',
  'intervention',
  'pre-skills-check',
  'skills-check',
  'tutor-summary',
] as const;

type BoxId = (typeof BOX_IDS)[number];

// Screens that use the story card layout — they handle their own navigation
// and progress indicator internally.
const STORY_SCREENS = new Set([
  'welcome',
  'levels-attempted',
  'time-spent',
  'validated-levels',
  'lesson-summary',
]);

const STORY_SCREEN_ORDER = [
  'welcome',
  'levels-attempted',
  'time-spent',
  'validated-levels',
  'lesson-summary',
] as const;

const TOTAL_STORY_SLIDES = STORY_SCREEN_ORDER.length;

const STORY_CARD_DURATION_MS = 5_000;

const sendEvent: SendEvent = (name, payload) =>
  analyticsReporter.sendEvent(name, payload);

// Five gradients that rotate in a fixed order. A random starting index is
// picked on mount so the sequence begins on a different color each session.
const GRADIENT_CYCLE = [
  'linear-gradient(to bottom, #EC4899, #F9C8DF)', // pink
  'linear-gradient(to bottom, #38C8F8, #D0EFFC)', // blue
  'linear-gradient(to bottom, #22D45A, #BAFAD0)', // green
  'linear-gradient(to bottom, #F97316, #FDDAB0)', // orange
  'linear-gradient(to bottom, #8060E0, #CAC0F4)', // purple
] as const;

// Card positions in the original 6-card sequence. The streak card (position 4)
// is omitted here, so the summary lands at position 5 — which wraps back to 0
// mod 5, giving it the same color as the welcome card.
const CARD_SLOT_OFFSETS = {
  welcome: 0,
  levels: 1,
  time: 2,
  validated: 3,
  summary: 5,
} as const;

type RecapVariant = {
  welcome: string;
  levels: {headline: string; headlineFirst: boolean};
  time: {
    headline: string;
    headlineFirst: boolean;
    headlineAlign?: 'left' | 'right';
  };
  validated: {headline: string; headlineAlign: 'left' | 'right'};
  summary: string;
};

const RECAP_VARIANTS: RecapVariant[] = [
  {
    welcome: "THAT'S\nA WRAP",
    levels: {headline: 'YOU GOT\nIT DONE', headlineFirst: false},
    time: {headline: 'MINUTES IN\nTHE ZONE', headlineFirst: true},
    validated: {headline: 'VALIDATED\nAND PASSED', headlineAlign: 'left'},
    summary: 'THE WHOLE\nPICTURE',
  },
  {
    welcome: 'YOU CRUSHED IT',
    levels: {headline: 'LEVEL UP,\nLEGEND', headlineFirst: true},
    time: {headline: 'TIME WELL\nSPENT', headlineFirst: false},
    validated: {headline: 'CHECKED AND\nCLEARED', headlineAlign: 'right'},
    summary: 'EVERYTHING\nAT A GLANCE',
  },
  {
    welcome: 'DONE AND DONE',
    levels: {headline: 'YOU WENT\nAFTER IT', headlineFirst: false},
    time: {headline: 'LOCKED IN', headlineFirst: false, headlineAlign: 'right'},
    validated: {headline: 'RUNTIME:\nSUCCESS', headlineAlign: 'left'},
    summary: 'THE RECEIPT',
  },
  {
    welcome: 'LESSON HANDLED',
    levels: {headline: 'MISSION\nACCOMPLISHED', headlineFirst: false},
    time: {headline: 'FOCUS MODE\nON', headlineFirst: false},
    validated: {headline: 'YOU MADE\nIT WORK', headlineAlign: 'left'},
    summary: 'THAT WAS\nYOUR LESSON',
  },
  {
    welcome: 'NICELY DONE',
    levels: {headline: 'YOU LEVELED UP', headlineFirst: false},
    time: {headline: 'DIALED IN', headlineFirst: true},
    validated: {headline: 'PROBLEM SOLVED', headlineAlign: 'left'},
    summary: 'ALL OF IT\nAT ONCE',
  },
];

interface LessonDeepDiveContainerProps {
  lessonDeepDiveData: LessonDeepDiveData;
}

const LessonDeepDiveContainer: FC<LessonDeepDiveContainerProps> = ({
  lessonDeepDiveData,
}) => {
  const {screenId: screenParam} = useParams<{screenId: string}>();
  const navigate = useNavigate();
  const [reflectionData, setReflectionData] = useState<ReflectionData | null>(
    null
  );
  const [nextStepChoice, setNextStepChoice] = useState<
    'practice' | 'challenge'
  >('practice');
  const challengesEnabled = useLessonDeepDiveChallengesEnabled();
  // The next-step screen only offers a choice between practice and a challenge.
  const screenIds: readonly BoxId[] = useMemo(
    () =>
      challengesEnabled ? BOX_IDS : BOX_IDS.filter(id => id !== 'next-step'),
    [challengesEnabled]
  );

  // Both values are fixed for the lifetime of this component instance.
  const colorOffset = useMemo(
    () => Math.floor(Math.random() * GRADIENT_CYCLE.length),
    []
  );
  const variant = useMemo(
    () => RECAP_VARIANTS[Math.floor(Math.random() * RECAP_VARIANTS.length)],
    []
  );

  // Validate the URL param against the known screen list; fall back to
  // 'welcome' so a stale or hand-typed URL doesn't crash the container.
  const currentScreenId: BoxId = (screenIds as readonly string[]).includes(
    screenParam ?? ''
  )
    ? (screenParam as BoxId)
    : 'welcome';
  const currentIndex = screenIds.indexOf(currentScreenId);

  const getGradient = useCallback(
    (slotOffset: number) =>
      GRADIENT_CYCLE[(colorOffset + slotOffset) % GRADIENT_CYCLE.length],
    [colorOffset]
  );
  const goToNext = useCallback(() => {
    const next = screenIds[currentIndex + 1];
    if (next) navigate(`/${next}`);
  }, [screenIds, currentIndex, navigate]);

  const goToPrev = useCallback(() => {
    const prev = screenIds[currentIndex - 1];
    if (prev) navigate(`/${prev}`);
  }, [screenIds, currentIndex, navigate]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goToNext();
      if (e.key === 'ArrowLeft') goToPrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToNext, goToPrev]);

  useEffect(() => {
    if (
      !STORY_SCREENS.has(currentScreenId) ||
      currentScreenId === 'lesson-summary'
    )
      return;
    const id = setTimeout(goToNext, STORY_CARD_DURATION_MS);
    return () => clearTimeout(id);
  }, [currentScreenId, goToNext]);

  // Continue advances to the next box. When the student is on the reflection
  // step and hasn't submitted, this is a bypass: kick off podcast generation
  // with every objective treated as struggling so the podcast modality has
  // something to play. Fire and forget — the server enqueues a background job
  // and PodcastsBox retrieves it later.
  const handleContinue = useCallback(() => {
    if (currentScreenId === 'reflection' && !reflectionData) {
      HttpClient.post(
        '/ai_student_podcasts/generate_podcast',
        JSON.stringify({
          lesson_id: lessonDeepDiveData.lessonId,
          objective_ids: lessonDeepDiveData.objectives.map(o => o.id),
        }),
        true, // useAuthenticityToken
        {'Content-Type': 'application/json'}
      ).catch(() => {});
    }
    goToNext();
  }, [
    currentScreenId,
    reflectionData,
    lessonDeepDiveData.lessonId,
    lessonDeepDiveData.objectives,
    goToNext,
  ]);

  const handleReflectionComplete = useCallback(
    (data: ReflectionData) => {
      setReflectionData(data);
      Object.entries(data.objectiveReflections).forEach(
        ([objectiveId, rating]) => {
          if (rating) {
            analyticsReporter.sendEvent(EVENTS.TUTOR_PLUS_OBJECTIVE_RATED, {
              lesson_id: lessonDeepDiveData.lessonId,
              objective_id: objectiveId,
              rating,
            });
          }
        }
      );
      analyticsReporter.sendEvent(EVENTS.TUTOR_PLUS_REFLECTION_SUBMITTED, {
        lesson_id: lessonDeepDiveData.lessonId,
        has_success_note: data.success.trim().length > 0,
        has_confusion_note: data.struggle.trim().length > 0,
      });
    },
    [lessonDeepDiveData.lessonId]
  );

  // Returns the first struggling objective's description, shown as the focus
  // topic on the intervention screen to personalise the "Let's get to work" heading.
  const getFocusTopic = useCallback(
    (data: ReflectionData | null): string | undefined => {
      if (!data) return undefined;
      const priority: ReflectionValue[] = [
        LessonObjectiveReflectionValues.LOST,
        LessonObjectiveReflectionValues.UNSURE,
      ];
      for (const level of priority) {
        const match = lessonDeepDiveData.objectives.find(
          o => data.objectiveReflections[o.id] === level
        );
        if (match) return match.description;
      }
      return undefined;
    },
    [lessonDeepDiveData.objectives]
  );

  const userId = useAppSelector(state => state.currentUser.userId);
  const reportModalityClick = useCallback(
    (modality: string) =>
      analyticsReporter.sendEvent(
        EVENTS.AI_TUTOR_LESSON_DEEP_DIVE_MODALITY_CLICKED,
        {
          modality,
          lessonId: lessonDeepDiveData.lessonId,
          lessonName: lessonDeepDiveData.lessonName,
          userId,
        }
      ),
    [lessonDeepDiveData.lessonId, lessonDeepDiveData.lessonName, userId]
  );

  if (!experiments.isEnabledAllowingQueryString(experiments.LESSON_TUTOR)) {
    return null;
  }

  const isStoryScreen = STORY_SCREENS.has(currentScreenId);
  const isLast = currentIndex === screenIds.length - 1;

  // 1-indexed slide position within the story sequence.
  const currentStorySlide =
    (STORY_SCREEN_ORDER as readonly string[]).indexOf(currentScreenId) + 1;

  const lessonId = lessonDeepDiveData.lessonId;

  // Recap cards call onNext only on a click; auto-advance and arrow keys
  // call goToNext directly and are not logged.
  const handleRecapNext = () => {
    analyticsReporter.sendEvent(EVENTS.TUTOR_PLUS_RECAP_CARD_VIEWED, {
      lesson_id: lessonId,
      card_index: currentStorySlide,
    });
    goToNext();
  };

  const handleNextStepChosen = (choice: 'practice' | 'challenge') => {
    analyticsReporter.sendEvent(EVENTS.TUTOR_PLUS_NEXT_STEP_CHOSEN, {
      lesson_id: lessonId,
      choice,
      source: 'next_step_screen',
    });
    setNextStepChoice(choice);
    goToNext();
  };

  const handlePracticeNextChosen = (
    choice: 'keep_practicing' | 'test_skills'
  ) => {
    analyticsReporter.sendEvent(EVENTS.TUTOR_PLUS_PRACTICE_NEXT_CHOSEN, {
      lesson_id: lessonId,
      choice,
    });
    if (choice === 'keep_practicing') {
      goToPrev();
    } else {
      goToNext();
    }
  };

  const renderBox = () => {
    switch (currentScreenId) {
      case 'welcome':
        return (
          <WelcomeBox
            gradient={getGradient(CARD_SLOT_OFFSETS.welcome)}
            headline={variant.welcome}
            lessonName={lessonDeepDiveData.lessonName}
            autoAdvanceDurationMs={STORY_CARD_DURATION_MS}
            currentSlide={currentStorySlide}
            totalSlides={TOTAL_STORY_SLIDES}
            onNext={handleRecapNext}
          />
        );
      case 'levels-attempted':
        return (
          <LevelsAttemptedBox
            gradient={getGradient(CARD_SLOT_OFFSETS.levels)}
            headline={variant.levels.headline}
            headlineFirst={variant.levels.headlineFirst}
            lessonName={lessonDeepDiveData.lessonName}
            levelsAttempted={
              lessonDeepDiveData.progressCounts.levelsAttemptedCount
            }
            levelsTotal={lessonDeepDiveData.progressCounts.levelsTotalCount}
            autoAdvanceDurationMs={STORY_CARD_DURATION_MS}
            currentSlide={currentStorySlide}
            totalSlides={TOTAL_STORY_SLIDES}
            onNext={handleRecapNext}
          />
        );
      case 'time-spent':
        return (
          <TimeSpentBox
            gradient={getGradient(CARD_SLOT_OFFSETS.time)}
            headline={variant.time.headline}
            headlineFirst={variant.time.headlineFirst}
            headlineAlign={variant.time.headlineAlign}
            lessonName={lessonDeepDiveData.lessonName}
            timeSpentSeconds={lessonDeepDiveData.timeSpentSeconds}
            autoAdvanceDurationMs={STORY_CARD_DURATION_MS}
            currentSlide={currentStorySlide}
            totalSlides={TOTAL_STORY_SLIDES}
            onNext={handleRecapNext}
          />
        );
      case 'validated-levels':
        return (
          <ValidatedLevelsBox
            gradient={getGradient(CARD_SLOT_OFFSETS.validated)}
            headline={variant.validated.headline}
            headlineAlign={variant.validated.headlineAlign}
            lessonName={lessonDeepDiveData.lessonName}
            validatedLevelsTotalCount={
              lessonDeepDiveData.progressCounts.validatedLevelsTotalCount
            }
            validatedLevelsCorrectCount={
              lessonDeepDiveData.progressCounts.validatedLevelsCorrectCount
            }
            validatedLevelsIncorrectCount={
              lessonDeepDiveData.progressCounts.validatedLevelsIncorrectCount
            }
            autoAdvanceDurationMs={STORY_CARD_DURATION_MS}
            currentSlide={currentStorySlide}
            totalSlides={TOTAL_STORY_SLIDES}
            onNext={handleRecapNext}
          />
        );
      case 'lesson-summary':
        return (
          <LessonSummaryCard
            gradient={getGradient(CARD_SLOT_OFFSETS.summary)}
            headline={variant.summary}
            lessonName={lessonDeepDiveData.lessonName}
            levelsAttempted={
              lessonDeepDiveData.progressCounts.levelsAttemptedCount
            }
            levelsTotal={lessonDeepDiveData.progressCounts.levelsTotalCount}
            timeSpentSeconds={lessonDeepDiveData.timeSpentSeconds}
            validatedCorrect={
              lessonDeepDiveData.progressCounts.validatedLevelsCorrectCount
            }
            validatedTotal={
              lessonDeepDiveData.progressCounts.validatedLevelsTotalCount
            }
            autoAdvanceDurationMs={STORY_CARD_DURATION_MS}
            currentSlide={currentStorySlide}
            totalSlides={TOTAL_STORY_SLIDES}
            onNext={handleRecapNext}
          />
        );
      case 'reflection':
        return (
          <ReflectionBox
            lessonId={lessonDeepDiveData.lessonId}
            unitLabel={lessonDeepDiveData.unitLabel}
            objectives={lessonDeepDiveData.objectives}
            onSubmitComplete={handleReflectionComplete}
            onNext={goToNext}
            initialValues={reflectionData}
          />
        );
      case 'next-step':
        return (
          <NextStepPicker
            onPractice={() => handleNextStepChosen('practice')}
            onChallenge={() => handleNextStepChosen('challenge')}
          />
        );
      case 'intervention':
        return (
          <InterventionBox
            lessonId={lessonDeepDiveData.lessonId}
            lessonName={lessonDeepDiveData.lessonName}
            lessonSummary={lessonDeepDiveData.lessonSummary}
            vocabulary={lessonDeepDiveData.vocabulary}
            assessmentAnalysis={lessonDeepDiveData.assessmentAnalysis}
            objectives={lessonDeepDiveData.objectives}
            jsonVideos={lessonDeepDiveData.jsonVideos}
            reflectionData={reflectionData}
            focusTopic={getFocusTopic(reflectionData)}
            initialSelection={
              nextStepChoice === 'challenge' ? 'challenge' : null
            }
            challengeEnabled={challengesEnabled}
            VideoPlayer={TutorVideo}
            TutorChat={TutorChat}
            sendEvent={sendEvent}
            onModalitySelected={reportModalityClick}
            onDone={goToNext}
          />
        );
      case 'pre-skills-check':
        return (
          <PreSkillsCheck
            onKeepPracticing={() => handlePracticeNextChosen('keep_practicing')}
            onTestSkills={() => handlePracticeNextChosen('test_skills')}
          />
        );
      case 'skills-check':
        return (
          <SkillsCheck
            lessonId={lessonDeepDiveData.lessonId}
            lessonName={lessonDeepDiveData.lessonName}
            lessonSummary={lessonDeepDiveData.lessonSummary}
            vocabulary={lessonDeepDiveData.vocabulary}
            objectives={lessonDeepDiveData.objectives}
            reflectionData={reflectionData}
            onComplete={goToNext}
            TutorFeedback={TutorFeedback}
            sendEvent={sendEvent}
          />
        );
      case 'tutor-summary':
        return (
          <TutorSummaryBox nextLessonUrl={lessonDeepDiveData.nextLessonUrl} />
        );
    }
  };

  return (
    <div className={styles.container} data-theme={'Dark'}>
      <div className={styles.box}>{renderBox()}</div>

      {!isLast &&
        !isStoryScreen &&
        currentScreenId !== 'reflection' &&
        currentScreenId !== 'next-step' &&
        currentScreenId !== 'intervention' &&
        currentScreenId !== 'pre-skills-check' &&
        currentScreenId !== 'skills-check' && (
          <div className={styles.bottomNav}>
            <FizzyButton
              onClick={handleContinue}
              ariaLabel="Next"
              className={styles.scrollCue}
            >
              Continue
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M7 10l5 5 5-5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </FizzyButton>
          </div>
        )}
    </div>
  );
};

export default LessonDeepDiveContainer;
