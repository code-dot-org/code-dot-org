import {assert} from 'chai'; // eslint-disable-line no-restricted-imports
import _ from 'lodash';
import sinon from 'sinon'; // eslint-disable-line no-restricted-imports

import reducer, {
  navigateToLevelId,
  sendAdaptiveStepReport,
  initProgress,
  mergeResults,
  mergePeerReviewProgress,
  disablePostMilestone,
  setIsAge13Required,
  setIsSummaryView,
  setStudentDefaultsSummaryView,
  setCurrentLessonId,
  setLessonExtrasEnabled,
  processedLessons,
  __testonly__,
} from '@cdo/apps/code-studio/progressRedux';
import {
  nextLevelId,
  getLessonCount,
  getNextLevel,
  getParentLevel,
  isPerfect,
  levelsByLesson,
  levelsForLessonId,
  progressionsFromLevels,
  groupedLessons,
  lessonExtrasUrl,
  __testonly__ as __testonly__selectors,
} from '@cdo/apps/code-studio/progressReduxSelectors';
import * as progressReduxSelectors from '@cdo/apps/code-studio/progressReduxSelectors';
import {ViewType, setViewType} from '@cdo/apps/code-studio/viewAsRedux';
import {TestResults} from '@cdo/apps/constants';
import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import ProjectManager from '@cdo/apps/lab2/projects/ProjectManager';
import {getLevelResult} from '@cdo/apps/templates/progress/progressHelpers';
import {PUZZLE_PAGE_NONE} from '@cdo/apps/templates/progress/progressTypes';
import {LevelStatus, LevelKind} from '@cdo/generated-scripts/sharedConstants';

const BUBBLE_CHOICE_LEVEL_ID = '103';

// This is some sample lesson data taken from a course. I truncated to the first two
// lessons, and also truncated the second lesson to the first 3 levels
const lessonData = [
  // lesson 1
  {
    script_id: 36,
    script_name: 'course3',
    script_stages: 21,
    id: 264,
    position: 1,
    name: 'Computational Thinking',
    title: 'Lesson 1: Computational Thinking',
    lesson_group_display_name: null,
    lockable: false,
    num_script_lessons: 2,
    levels: [
      {
        id: '101',
        ids: ['2106'],
        activeId: '2106',
        position: 1,
        kind: LevelKind.unplugged,
        icon: null,
        title: 'Unplugged Activity',
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/1',
        previous: false,
        is_concept_level: false,
        bonus: false,
        display_as_unplugged: true,
        sublevels: [],
        app: 'maze',
        uses_lab2: false,
        is_validated: true,
        path: '/courses/course3/units/1/lessons/1/levels/1',
      },
      {
        id: '102',
        ids: ['323'],
        activeId: '323',
        position: 2,
        page_number: 1,
        kind: LevelKind.assessment,
        icon: null,
        title: 1,
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/2',
        is_concept_level: false,
        bonus: false,
        display_as_unplugged: false,
        sublevels: [],
        app: 'maze',
        uses_lab2: false,
        is_validated: true,
        path: '/courses/course3/units/1/lessons/1/levels/2',
      },
      {
        id: BUBBLE_CHOICE_LEVEL_ID,
        ids: ['322'],
        activeId: '322',
        position: 3,
        page_number: 2,
        kind: LevelKind.assessment,
        icon: null,
        title: 2,
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/3',
        next: [2, 1],
        is_concept_level: false,
        bonus: true,
        display_as_unplugged: false,
        app: 'maze',
        uses_lab2: false,
        is_validated: false,
        path: '/courses/course3/units/1/lessons/1/levels/3',
        sublevels: [
          {
            id: '10301',
            position: 1,
            icon: null,
            url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/3/sublevel/1',
            path: 's/course3/lessons/1/levels/3/sublevel/1',
            uses_lab2: false,
            type: 'maze',
            letter: 'a',
            navigation_type: 'next_level',
          },
          {
            id: '10302',
            position: 2,
            icon: null,
            url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/3/sublevel/2',
            path: 's/course3/lessons/1/levels/3/sublevel/2',
            uses_lab2: false,
            type: 'maze',
            letter: 'b',
            navigation_type: 'parent',
          },
        ],
      },
    ],
    lesson_plan_html_url:
      '//localhost.code.org:3000/curriculum/course3/1/Teacher',
    lesson_plan_pdf_url:
      '//localhost.code.org:3000/curriculum/course3/1/Teacher.pdf',
    student_lesson_plan_html_url:
      '//localhost.code.org:3000/courses/fake-course/units/1/lessons/1/student',
  },
  // lesson 2 (hacked to have 3 levels)
  {
    script_id: 36,
    script_name: 'course3',
    script_stages: 3,
    id: 265,
    position: 2,
    name: 'Maze',
    title: 'Lesson 2: Maze',
    lesson_group_display_name: null,
    lockable: false,
    num_script_lessons: 2,
    levels: [
      {
        id: '201',
        ids: ['330'],
        activeId: '330',
        position: 1,
        kind: LevelKind.puzzle,
        icon: null,
        title: 1,
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/2/levels/1',
        previous: [1, 3],
        is_concept_level: false,
        bonus: false,
        display_as_unplugged: false,
        sublevels: [],
        app: 'maze',
        uses_lab2: false,
        is_validated: true,
        path: '/courses/course3/units/1/lessons/2/levels/1',
      },
      {
        id: '202',
        ids: ['339'],
        activeId: '339',
        position: 2,
        kind: LevelKind.puzzle,
        icon: null,
        title: 2,
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/2/levels/2',
        is_concept_level: false,
        bonus: false,
        display_as_unplugged: false,
        sublevels: [],
        app: 'maze',
        uses_lab2: false,
        is_validated: false,
        path: '/courses/course3/units/1/lessons/2/levels/2',
      },
      {
        id: '203',
        ids: ['341'],
        activeId: '341',
        position: 3,
        kind: LevelKind.puzzle,
        icon: null,
        title: 3,
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/2/levels/3',
        is_concept_level: false,
        bonus: false,
        display_as_unplugged: false,
        sublevels: [],
        app: 'maze',
        uses_lab2: false,
        is_validated: false,
        path: '/courses/course3/units/1/lessons/2/levels/3',
      },
    ],
    lesson_plan_html_url:
      '//localhost.code.org:3000/curriculum/course3/2/Teacher',
    lesson_plan_pdf_url:
      '//localhost.code.org:3000/curriculum/course3/2/Teacher.pdf',
    lesson_extras_level_url:
      '//localhost.code.org:3000/courses/course3/units/1/lessons/2/extras',
  },
];

const lockableLessonData = [
  {
    script_id: 36,
    script_name: 'course3',
    script_stages: 21,
    id: 264,
    position: 1,
    name: 'Computational Thinking',
    title: 'Lesson 1: Computational Thinking',
    lesson_group_display_name: null,
    lockable: true,
    levels: [
      {
        ids: ['2106'],
        activeId: '2106',
        position: 1,
        kind: LevelKind.unplugged,
        icon: null,
        title: 'Unplugged Activity',
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/1',
        previous: false,
        is_concept_level: false,
        bonus: false,
        display_as_unplugged: true,
        sublevels: [],
        uses_lab2: false,
        path: '/courses/course3/units/1/lessons/1/levels/1',
      },
    ],
  },
];

// In the app, this is passed to the client as part of the initial page load. We
// get this data by running Script::summarize
const initialUnitOverviewProgress = {
  currentLevelId: undefined,
  deeperLearningCourse: false,
  saveAnswersBeforeNavigation: false,
  lessonGroups: [],
  lessons: lessonData,
  scriptName: 'course3',
};

// The initial progress passed to the puzzle page
const initialPuzzlePageProgress = {
  currentLevelId: '341',
  deeperLearningCourse: false,
  saveAnswersBeforeNavigation: false,
  lessonGroups: [],
  // We're on a puzzle in lesson 2. That is the only provided lesson
  lessons: [lessonData[1]],
  scriptName: 'course3',
};

describe('progressReduxTest', () => {
  describe('reducer', () => {
    const initialState = reducer(undefined, {});

    it('can initialize progress on script overview page', () => {
      // Simulate progress initialization from script overview page
      const action = initProgress(initialUnitOverviewProgress);
      const nextState = reducer(undefined, action);

      assert.equal(nextState.currentLevelId, undefined);
      assert.equal(nextState.deeperLearningCourse, false);
      assert.equal(nextState.saveAnswersBeforeNavigation, false);

      assert.deepEqual(
        nextState.lessons,
        processedLessons(initialUnitOverviewProgress.lessons)
      );
      assert.equal(nextState.scriptName, 'course3');
      assert.equal(nextState.currentLessonId, undefined);
    });

    it('can initialize progress on puzzle page', () => {
      const action = initProgress(initialPuzzlePageProgress);
      const nextState = reducer(undefined, action);

      assert.equal(nextState.currentLevelId, '341');
      assert.equal(nextState.deeperLearningCourse, false);
      assert.equal(nextState.saveAnswersBeforeNavigation, false);
      assert.deepEqual(
        nextState.lessons,
        processedLessons(initialPuzzlePageProgress.lessons)
      );
      assert.equal(nextState.scriptName, 'course3');
      assert.equal(nextState.currentLessonId, 265);
    });

    it('can merge in fresh progress', () => {
      const initializedState = reducer(
        undefined,
        initProgress(initialUnitOverviewProgress)
      );

      // Create a mergeResults action with level progress, but no peer reviews
      const action = mergeResults({
        // lesson 2 level 2 is pass
        339: TestResults.ALL_PASS,
        // lesson 2 level 3 is incomplete
        341: TestResults.MISSING_RECOMMENDED_BLOCK_UNFINISHED,
      });
      const nextState = reducer(initializedState, action);

      assert.deepEqual(nextState.levelResults, {
        339: TestResults.ALL_PASS,
        341: TestResults.MISSING_RECOMMENDED_BLOCK_UNFINISHED,
      });

      // lessons are unchanged
      assert.strictEqual(nextState.lessons, initializedState.lessons);
    });

    it('can update progress', () => {
      // Construct state with a single lesson/level that has progress, but is
      // not perfect
      const state = {
        levelResults: {
          341: TestResults.MISSING_RECOMMENDED_BLOCK_UNFINISHED,
        },
        lessons: [
          {
            lockable: false,
            levels: [
              {
                ids: ['341'],
                kind: 'puzzle',
                status: LevelStatus.not_tried,
              },
            ],
          },
        ],
      };

      // update progress to perfect
      const action = mergeResults({341: TestResults.ALL_PASS});
      const nextState = reducer(state, action);
      assert.equal(nextState.levelResults['341'], TestResults.ALL_PASS);
    });

    it('cannot move progress backwards', () => {
      // Construct state with a single lesson/level that has progress, which is
      // perfect
      const state = {
        levelResults: {
          339: TestResults.ALL_PASS,
        },
        lessons: [
          {
            lockable: false,
            levels: [
              {
                ids: ['341'],
                kind: 'puzzle',
                status: LevelStatus.perfect,
              },
            ],
          },
        ],
      };

      // try to update progress to a worse result
      const action = mergeResults({
        341: TestResults.MISSING_RECOMMENDED_BLOCK_UNFINISHED,
      });
      const nextState = reducer(state, action);
      assert.equal(nextState.levelResults['339'], TestResults.ALL_PASS);
    });

    it('initially sets postMilestoneDisabled to false', () => {
      assert.equal(initialState.postMilestoneDisabled, false);
    });

    it('can update postMilestoneDisabled', () => {
      const nextState = reducer(initialState, disablePostMilestone());
      assert.equal(nextState.postMilestoneDisabled, true);
    });

    it('can update isAge13Required', () => {
      assert.equal(initialState.isAge13Required, false);
      const state = reducer(initialState, setIsAge13Required(true));
      assert.equal(state.isAge13Required, true);
    });

    it('can update isSummaryView', () => {
      const stateSummary = reducer(initialState, setIsSummaryView(true));
      assert.strictEqual(stateSummary.isSummaryView, true);

      const stateDetail = reducer(initialState, setIsSummaryView(false));
      assert.strictEqual(stateDetail.isSummaryView, false);
    });

    it('can update studentDefaultsSummaryView', () => {
      const stateDefaultsSummary = reducer(
        initialState,
        setStudentDefaultsSummaryView(true)
      );
      assert.strictEqual(stateDefaultsSummary.studentDefaultsSummaryView, true);

      const stateDefaultsDetail = reducer(
        initialState,
        setStudentDefaultsSummaryView(false)
      );
      assert.strictEqual(stateDefaultsDetail.studentDefaultsSummaryView, false);
    });

    it('can enable lesson extras', () => {
      assert.strictEqual(initialState.lessonExtrasEnabled, false);

      const nextState = reducer(initialState, setLessonExtrasEnabled(true));
      assert.strictEqual(nextState.lessonExtrasEnabled, true);
    });

    // The changeViewType exported by viewAsRedux is a thunk that handles some
    // stuff like updating query param. We just want to test the core action
    // it ultimately dispatches.
    describe('setViewType', () => {
      it('toggles to detail view when setting viewAs to instructor', () => {
        const state = {
          ...initialState,
          isSummaryView: true,
        };
        const nextState = reducer(state, setViewType(ViewType.Instructor));
        assert.strictEqual(nextState.isSummaryView, false);
      });

      it('toggles to summary view when setting viewAs to Student if studentDefaultsSummaryView', () => {
        const state = {
          ...initialState,
          studentDefaultsSummaryView: true,
          isSummaryView: false,
        };
        const nextState = reducer(state, setViewType(ViewType.Instructor));
        assert.strictEqual(nextState.isSummaryView, false);
      });

      it('toggles to detail view when setting viewAs to Student if not studentDefaultsSummaryView', () => {
        const state = {
          ...initialState,
          studentDefaultsSummaryView: false,
          isSummaryView: true,
        };
        const nextState = reducer(state, setViewType(ViewType.Instructor));
        assert.strictEqual(nextState.isSummaryView, false);
      });
    });

    it('can setCurrentLessonId', () => {
      const nextState = reducer(initialState, setCurrentLessonId(1234));
      assert.strictEqual(nextState.currentLessonId, 1234);
    });

    it('does not allow setCurrentLessonId to replace an existing lesson id', () => {
      const state = {
        ...initialState,
        currentLessonId: 111,
      };
      const nextState = reducer(state, setCurrentLessonId(222));
      assert.strictEqual(nextState.currentLessonId, 111);
    });
  });

  describe('with peer reviews', () => {
    // Sample lesson of peer review
    const peerReviewLessonInfo = {
      name: 'You must complete 2 reviews for this unit',
      lesson_group_display_name: 'Peer Review',
      levels: [
        {
          ids: ['0'],
          kind: LevelKind.peer_review,
          title: '',
          url: '',
          name: 'Reviews unavailable at this time',
          icon: 'fa-lock',
          locked: true,
        },
        {
          ids: ['1'],
          kind: LevelKind.peer_review,
          title: '',
          url: '',
          name: 'Reviews unavailable at this time',
          icon: 'fa-lock',
          locked: true,
        },
      ],
      lockable: false,
    };

    const intialOverviewProgressWithPeerReview = {
      currentLevelId: undefined,
      deeperLearningCourse: true,
      saveAnswersBeforeNavigation: false,
      lessons: lessonData,
      peerReviewLessonInfo: peerReviewLessonInfo,
      scriptName: 'alltheplcthings',
    };

    it('can initialize progress with peer reviews on overview page', () => {
      const action = initProgress(intialOverviewProgressWithPeerReview);
      const nextState = reducer(undefined, action);

      assert.equal(nextState.currentLevelId, undefined);
      assert.equal(nextState.deeperLearningCourse, true);
      assert.equal(nextState.saveAnswersBeforeNavigation, false);

      assert.deepEqual(
        nextState.lessons,
        processedLessons(intialOverviewProgressWithPeerReview.lessons, true)
      );
      assert.deepEqual(nextState.peerReviewLessonInfo, peerReviewLessonInfo);
      assert.equal(nextState.scriptName, 'alltheplcthings');
      assert.equal(nextState.currentLessonId, undefined);
    });

    it('can provide progress for peer reviews', () => {
      // construct an initial state where we have 1 lesson of non-peer reviews
      // with some progress, and 1 lesson of peer reviews
      const lesson = _.cloneDeep(lessonData[1]);
      const state = {
        levelResults: {
          341: TestResults.MISSING_RECOMMENDED_BLOCK_UNFINISHED,
        },
        lessons: [lesson],
        peerReviewLessonInfo: peerReviewLessonInfo,
      };
      assert.equal(state.lessons[0].levels[2].ids[0], '341');
      state.lessons[0].levels[2].status = LevelStatus.attempted;

      assert.deepEqual(peerReviewLessonInfo.levels[0], {
        ids: ['0'],
        kind: LevelKind.peer_review,
        title: '',
        url: '',
        name: 'Reviews unavailable at this time',
        icon: 'fa-lock',
        locked: true,
      });

      const action = mergePeerReviewProgress([
        {
          id: '13',
          locked: false,
          name: 'Ready to review',
          result: TestResults.UNSUBMITTED_ATTEMPT,
          status: 'not_started',
          url: '/peer_reviews/13',
        },
      ]);

      const nextState = reducer(state, action);

      assert.deepEqual(
        nextState.levelResults,
        state.levelResults,
        'no change to levelResults'
      );
      const peerReviewLevels = nextState.peerReviewLessonInfo.levels;
      assert.equal(
        peerReviewLevels.length,
        state.peerReviewLessonInfo.levels.length,
        'same number of peer review levels in lesson'
      );

      // First assert about previous state, to make sure that we didn't mutate it
      assert.deepEqual(state.peerReviewLessonInfo.levels[0], {
        ids: ['0'],
        kind: LevelKind.peer_review,
        title: '',
        url: '',
        name: 'Reviews unavailable at this time',
        icon: 'fa-lock',
        locked: true,
      });

      // Now assert for our new state
      assert.deepEqual(nextState.peerReviewLessonInfo.levels[0], {
        // TODO: Seems strange to have both an id and ids. Can we make this better?
        id: '13',
        ids: ['0'],
        // TODO: Seems strange to have an fa-lock icon even tho we're not locked.
        icon: 'fa-lock',
        locked: false,
        kind: LevelKind.peer_review,
        result: TestResults.UNSUBMITTED_ATTEMPT,
        title: '',
        url: '/peer_reviews/13',
        name: 'Ready to review',
        status: 'not_started',
      });
    });
  });

  describe('levelsByLesson', () => {
    it('extracts relevant properties on a per level basis', () => {
      const initializedState = reducer(
        undefined,
        initProgress(initialUnitOverviewProgress)
      );

      // merge some progress so that we have statuses
      const action = mergeResults({
        // lesson 2 level 2 is pass
        339: TestResults.ALL_PASS,
        // lesson 2 level 3 is incomplete
        341: TestResults.MISSING_RECOMMENDED_BLOCK_UNFINISHED,
      });
      const state = reducer(initializedState, action);

      const expected = [
        [
          {
            id: '2106',
            status: 'not_tried',
            url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/1',
            name: undefined,
            progression: undefined,
            progressionDisplayName: undefined,
            kind: LevelKind.unplugged,
            icon: null,
            isUnplugged: true,
            levelNumber: undefined,
            pageNumber: PUZZLE_PAGE_NONE,
            bubbleText: undefined,
            isCurrentLevel: false,
            isConceptLevel: false,
            paired: undefined,
            isLocked: false,
            bonus: false,
            sublevels: [],
            teacherFeedbackReviewState: null,
            app: 'maze',
            usesLab2: false,
            isValidated: true,
            canHaveFeedback: undefined,
            path: '/courses/course3/units/1/lessons/1/levels/1',
            scriptLevelId: '101',
            parentLevelId: undefined,
            navigationType: undefined,
            headerLabel: undefined,
          },
          {
            id: '323',
            status: 'not_tried',
            url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/2',
            name: undefined,
            progression: undefined,
            progressionDisplayName: undefined,
            kind: LevelKind.assessment,
            icon: null,
            isUnplugged: false,
            levelNumber: 1,
            pageNumber: 1,
            bubbleText: '1',
            isCurrentLevel: false,
            isConceptLevel: false,
            paired: undefined,
            isLocked: false,
            bonus: false,
            sublevels: [],
            teacherFeedbackReviewState: null,
            app: 'maze',
            usesLab2: false,
            isValidated: true,
            canHaveFeedback: undefined,
            path: '/courses/course3/units/1/lessons/1/levels/2',
            scriptLevelId: '102',
            parentLevelId: undefined,
            navigationType: undefined,
            headerLabel: undefined,
          },
          {
            id: '322',
            status: 'not_tried',
            url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/3',
            name: undefined,
            progression: undefined,
            progressionDisplayName: undefined,
            kind: LevelKind.assessment,
            icon: null,
            isUnplugged: false,
            levelNumber: 2,
            pageNumber: 2,
            bubbleText: '2',
            isCurrentLevel: false,
            isConceptLevel: false,
            paired: undefined,
            isLocked: false,
            bonus: true,
            teacherFeedbackReviewState: null,
            app: 'maze',
            usesLab2: false,
            isValidated: false,
            canHaveFeedback: undefined,
            path: '/courses/course3/units/1/lessons/1/levels/3',
            scriptLevelId: '103',
            parentLevelId: undefined,
            navigationType: undefined,
            headerLabel: undefined,
            sublevels: [
              {
                id: '10301',
                url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/3/sublevel/1',
                name: undefined,
                app: undefined,
                usesLab2: false,
                progression: undefined,
                progressionDisplayName: undefined,
                kind: undefined,
                icon: null,
                isCurrentLevel: false,
                isLocked: false,
                isUnplugged: undefined,
                levelNumber: 1,
                bubbleText: 'a',
                isConceptLevel: undefined,
                isValidated: undefined,
                canHaveFeedback: undefined,
                bonus: undefined,
                pageNumber: -1,
                paired: undefined,
                status: 'not_tried',
                scriptLevelId: undefined,
                sublevels: undefined,
                teacherFeedbackReviewState: null,
                path: 's/course3/lessons/1/levels/3/sublevel/1',
                parentLevelId: '322',
                navigationType: 'next_level',
                headerLabel: undefined,
              },
              {
                id: '10302',
                url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/3/sublevel/2',
                name: undefined,
                app: undefined,
                usesLab2: false,
                progression: undefined,
                progressionDisplayName: undefined,
                kind: undefined,
                icon: null,
                isCurrentLevel: false,
                isLocked: false,
                isUnplugged: undefined,
                levelNumber: 2,
                bubbleText: 'b',
                isConceptLevel: undefined,
                isValidated: undefined,
                canHaveFeedback: undefined,
                bonus: undefined,
                pageNumber: -1,
                paired: undefined,
                status: 'not_tried',
                scriptLevelId: undefined,
                sublevels: undefined,
                teacherFeedbackReviewState: null,
                path: 's/course3/lessons/1/levels/3/sublevel/2',
                parentLevelId: '322',
                navigationType: 'parent',
                headerLabel: undefined,
              },
            ],
          },
        ],
        [
          {
            id: '330',
            status: 'not_tried',
            url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/2/levels/1',
            name: undefined,
            progression: undefined,
            progressionDisplayName: undefined,
            kind: LevelKind.puzzle,
            icon: null,
            isUnplugged: false,
            levelNumber: 1,
            pageNumber: PUZZLE_PAGE_NONE,
            bubbleText: '1',
            isCurrentLevel: false,
            isConceptLevel: false,
            paired: undefined,
            isLocked: false,
            bonus: false,
            sublevels: [],
            teacherFeedbackReviewState: null,
            app: 'maze',
            usesLab2: false,
            isValidated: true,
            canHaveFeedback: undefined,
            path: '/courses/course3/units/1/lessons/2/levels/1',
            scriptLevelId: '201',
            parentLevelId: undefined,
            navigationType: undefined,
            headerLabel: undefined,
          },
          {
            id: '339',
            status: 'perfect',
            url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/2/levels/2',
            name: undefined,
            progression: undefined,
            progressionDisplayName: undefined,
            kind: LevelKind.puzzle,
            icon: null,
            isUnplugged: false,
            levelNumber: 2,
            pageNumber: PUZZLE_PAGE_NONE,
            bubbleText: '2',
            isCurrentLevel: false,
            isConceptLevel: false,
            paired: undefined,
            isLocked: false,
            bonus: false,
            sublevels: [],
            teacherFeedbackReviewState: null,
            app: 'maze',
            usesLab2: false,
            isValidated: false,
            canHaveFeedback: undefined,
            path: '/courses/course3/units/1/lessons/2/levels/2',
            scriptLevelId: '202',
            parentLevelId: undefined,
            navigationType: undefined,
            headerLabel: undefined,
          },
          {
            id: '341',
            status: 'attempted',
            url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/2/levels/3',
            name: undefined,
            progression: undefined,
            progressionDisplayName: undefined,
            kind: LevelKind.puzzle,
            icon: null,
            isUnplugged: false,
            levelNumber: 3,
            pageNumber: PUZZLE_PAGE_NONE,
            bubbleText: '3',
            isCurrentLevel: false,
            isConceptLevel: false,
            paired: undefined,
            isLocked: false,
            bonus: false,
            sublevels: [],
            teacherFeedbackReviewState: null,
            app: 'maze',
            usesLab2: false,
            isValidated: false,
            canHaveFeedback: undefined,
            path: '/courses/course3/units/1/lessons/2/levels/3',
            scriptLevelId: '203',
            parentLevelId: undefined,
            navigationType: undefined,
            headerLabel: undefined,
          },
        ],
      ];
      const results = levelsByLesson(state);
      assert.equal(expected.length, results.length);
      for (let i = 0; i < expected.length; i++) {
        assert.equal(expected[i].length, results[i].length);
        for (let j = 0; j < expected[i].length; j++) {
          assert.deepEqual(
            expected[i][j],
            results[i][j],
            `Mismatch for lesson at index ${i}, level at index ${j}`
          );
        }
      }
    });

    it('Only numbers non-unplugged lesson', () => {
      const results = levelsByLesson({
        lessons: [
          {
            levels: [
              {
                kind: LevelKind.unplugged,
                title: 'Unplugged Activity',
                ids: ['123'],
                activeId: '123',
                display_as_unplugged: true,
              },
              {
                kind: LevelKind.puzzle,
                title: 1,
                ids: ['124'],
                activeId: '123',
                display_as_unplugged: false,
              },
            ],
          },
        ],
        unitProgress: {},
        levelResults: {},
      });
      assert.equal(results[0][0].isUnplugged, true);
      assert.equal(results[0][0].levelNumber, null);
      assert.equal(results[0][1].isUnplugged, false);
      assert.equal(results[0][1].levelNumber, 1);
    });

    it('sets isLocked to true if lesson is lockabe', () => {
      const results = levelsByLesson({
        lessons: lockableLessonData,
        unitProgress: {},
        levelResults: {},
      });
      assert.equal(results[0][0].isLocked, true);
    });
  });

  describe('getParentLevel', () => {
    it('returns undefined if this is a standalone level', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: '341',
        currentLessonId: undefined,
        lessons: undefined,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(getParentLevel(state), undefined);
    });

    it('returns undefined if this is not a sublevel', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: lessonData[0].levels[1].activeId,
        currentLessonId: lessonData[0].id,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(getParentLevel(state), undefined);
    });

    it('returns the parent level of a sublevel', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: lessonData[0].levels[2].sublevels[1].id,
        currentLessonId: lessonData[0].id,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(
        getParentLevel(state).id,
        initializedState.lessons[0].levels[2].activeId
      );
    });
  });

  describe('nextLevelId', () => {
    it('returns undefined when not on a level', () => {
      const initializedState = reducer(
        undefined,
        initProgress(initialUnitOverviewProgress)
      );

      const state = {
        progress: initializedState,
      };

      assert.equal(nextLevelId(state), undefined);
    });

    it('returns undefined if this is a standalone level', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: '341',
        currentLessonId: undefined,
        lessons: undefined,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(nextLevelId(state), undefined);
    });

    it('returns the next level id for a standard level within a lesson', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: lessonData[0].levels[1].activeId,
        currentLessonId: lessonData[0].id,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(
        nextLevelId(state),
        initializedState.lessons[0].levels[2].activeId
      );
    });

    it('returns the parent level id when this is a sublevel without the "next_level" navigation', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: lessonData[0].levels[2].sublevels[1].id,
        currentLessonId: lessonData[0].id,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(
        nextLevelId(state),
        initializedState.lessons[0].levels[2].activeId
      );
    });

    it('returns the next level when this is a sublevel with the "next_level" navigation and there is a level after the parent', () => {
      const finalLevel = {
        id: '104',
        ids: ['324'],
        activeId: '324',
        position: 4,
        page_number: 3,
        kind: LevelKind.assessment,
        icon: null,
        title: 3,
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/4',
        is_concept_level: false,
        bonus: false,
        display_as_unplugged: false,
        sublevels: [],
        app: 'maze',
        uses_lab2: false,
        is_validated: true,
        path: '/courses/course3/units/1/lessons/1/levels/4',
      };

      const initializedState = {
        ...reducer(
          undefined,
          initProgress({
            ...initialUnitOverviewProgress,
            lessons: [
              ...lessonData.map((lesson, i) =>
                i === 0
                  ? {
                      ...lesson,
                      levels: [...lesson.levels, finalLevel],
                    }
                  : lesson
              ),
            ],
          })
        ),
        currentLevelId: lessonData[0].levels[2].sublevels[0].id,
        currentLessonId: lessonData[0].id,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(nextLevelId(state), finalLevel.activeId);
    });
  });

  describe('getLessonCount', () => {
    it('returns the number of lessons given by num_script_lessons', () => {
      const initializedState = reducer(
        undefined,
        initProgress(initialUnitOverviewProgress)
      );

      const state = {
        progress: initializedState,
      };

      assert.equal(getLessonCount(state), 2);
    });

    it('returns 1 even if there are no lessons (a standalone level)', () => {
      const initializedState = reducer(
        undefined,
        initProgress({
          ...initialUnitOverviewProgress,
        })
      );

      const state = {
        progress: {
          ...initializedState,
          lessons: undefined,
        },
      };

      assert.equal(getLessonCount(state), 1);
    });

    it('returns 1 if the num_script_lessons is not provided', () => {
      const initializedState = reducer(
        undefined,
        initProgress({
          ...initialUnitOverviewProgress,
          lessons: lessonData.map(lesson => ({
            ...lesson,
            num_script_lessons: undefined,
          })),
        })
      );

      const state = {
        progress: initializedState,
      };

      assert.equal(getLessonCount(state), 1);
    });
  });

  describe('getNextLevel', () => {
    // A bubble choice level that can be appended after the existing bubble
    // choice level (id 103). Its sublevels share positions 1 and 2 with
    // sublevels 10301/10302, which is what 'next_sublevel' matches on.
    const nextBubbleChoiceLevel = {
      id: '104',
      ids: ['324'],
      activeId: '324',
      position: 4,
      kind: LevelKind.puzzle,
      icon: null,
      title: 3,
      url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/4',
      is_concept_level: false,
      bonus: false,
      display_as_unplugged: false,
      app: 'maze',
      uses_lab2: false,
      is_validated: false,
      path: '/courses/course3/units/1/lessons/1/levels/4',
      sublevels: [
        {
          id: '10401',
          position: 1,
          icon: null,
          url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/4/sublevel/1',
          path: 's/course3/lessons/1/levels/4/sublevel/1',
          uses_lab2: false,
          type: 'maze',
          letter: 'a',
          navigation_type: 'next_sublevel',
        },
        {
          id: '10402',
          position: 2,
          icon: null,
          url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/4/sublevel/2',
          path: 's/course3/lessons/1/levels/4/sublevel/2',
          uses_lab2: false,
          type: 'maze',
          letter: 'b',
          navigation_type: 'next_sublevel',
        },
      ],
    };

    // Lesson 1's levels with every sublevel of the bubble choice level set
    // to the given navigation type.
    const withSublevelNavigation = navigationType =>
      lessonData[0].levels.map(level =>
        level.id === BUBBLE_CHOICE_LEVEL_ID
          ? {
              ...level,
              sublevels: level.sublevels.map(sublevel => ({
                ...sublevel,
                navigation_type: navigationType,
              })),
            }
          : level
      );

    // Build a state on the given level in lesson 1, optionally replacing
    // lesson 1's levels.
    const buildState = (currentLevelId, lessonOneLevels) => {
      const lessons = lessonOneLevels
        ? lessonData.map((lesson, i) =>
            i === 0 ? {...lesson, levels: lessonOneLevels} : lesson
          )
        : lessonData;
      return {
        progress: {
          ...reducer(
            undefined,
            initProgress({...initialUnitOverviewProgress, lessons})
          ),
          currentLevelId,
          currentLessonId: lessonData[0].id,
        },
      };
    };

    it('returns undefined when not on a level', () => {
      const initializedState = reducer(
        undefined,
        initProgress(initialUnitOverviewProgress)
      );

      const state = {
        progress: initializedState,
      };

      assert.equal(getNextLevel(state), undefined);
    });

    it('returns undefined if this is a standalone level', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: '341',
        currentLessonId: undefined,
        lessons: undefined,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(getNextLevel(state), undefined);
    });

    it('returns the next level for a standard level within a lesson', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: lessonData[0].levels[1].activeId,
        currentLessonId: lessonData[0].id,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(
        getNextLevel(state).id,
        initializedState.lessons[0].levels[2].activeId
      );
    });

    it('returns the parent level when this is a sublevel without the "next_level" navigation', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: lessonData[0].levels[2].sublevels[1].id,
        currentLessonId: lessonData[0].id,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(
        getNextLevel(state).id,
        initializedState.lessons[0].levels[2].activeId
      );
    });

    it('returns the next level when this is a sublevel with the "next_level" navigation and there is a level after the parent', () => {
      const finalLevel = {
        id: '104',
        ids: ['324'],
        activeId: '324',
        position: 4,
        page_number: 3,
        kind: LevelKind.assessment,
        icon: null,
        title: 3,
        url: 'http://localhost-studio.code.org:3000/courses/course3/units/1/lessons/1/levels/4',
        is_concept_level: false,
        bonus: false,
        display_as_unplugged: false,
        sublevels: [],
        app: 'maze',
        uses_lab2: false,
        is_validated: true,
        path: '/courses/course3/units/1/lessons/1/levels/4',
      };

      const initializedState = {
        ...reducer(
          undefined,
          initProgress({
            ...initialUnitOverviewProgress,
            lessons: [
              ...lessonData.map((lesson, i) =>
                i === 0
                  ? {
                      ...lesson,
                      levels: [...lesson.levels, finalLevel],
                    }
                  : lesson
              ),
            ],
          })
        ),
        currentLevelId: lessonData[0].levels[2].sublevels[0].id,
        currentLessonId: lessonData[0].id,
      };

      const state = {
        progress: initializedState,
      };

      assert.equal(getNextLevel(state).id, finalLevel.activeId);
    });

    it('returns undefined when on the last level of the lesson', () => {
      const state = buildState(lessonData[0].levels[2].activeId);

      assert.equal(getNextLevel(state), undefined);
    });

    it('returns undefined for a sublevel with the "next_level" navigation when the parent is the last level', () => {
      // Sublevel 10301 has the 'next_level' navigation type, and its parent
      // (id 103) is the last level of lesson 1.
      const state = buildState(lessonData[0].levels[2].sublevels[0].id);

      assert.equal(getNextLevel(state), undefined);
    });

    it('returns the matching sublevel of the next level for a sublevel with the "next_sublevel" navigation', () => {
      // Current level is sublevel 10302 (position 2); the next level's
      // sublevel at position 2 is 10402.
      const state = buildState(lessonData[0].levels[2].sublevels[1].id, [
        ...withSublevelNavigation('next_sublevel'),
        nextBubbleChoiceLevel,
      ]);

      assert.equal(getNextLevel(state).id, '10402');
    });

    it('falls back to the next level when the "next_sublevel" navigation finds no matching sublevel', () => {
      // The next level only has a sublevel at position 1, so sublevel 10302
      // (position 2) has no counterpart to jump to.
      const state = buildState(lessonData[0].levels[2].sublevels[1].id, [
        ...withSublevelNavigation('next_sublevel'),
        {
          ...nextBubbleChoiceLevel,
          sublevels: nextBubbleChoiceLevel.sublevels.slice(0, 1),
        },
      ]);

      assert.equal(getNextLevel(state).id, nextBubbleChoiceLevel.activeId);
    });

    it('falls back to the next level when the "next_sublevel" navigation is followed by a level without sublevels', () => {
      const state = buildState(lessonData[0].levels[2].sublevels[1].id, [
        ...withSublevelNavigation('next_sublevel'),
        {...nextBubbleChoiceLevel, sublevels: []},
      ]);

      assert.equal(getNextLevel(state).id, nextBubbleChoiceLevel.activeId);
    });

    it('returns undefined for a sublevel with the "next_sublevel" navigation when the parent is the last level', () => {
      const state = buildState(
        lessonData[0].levels[2].sublevels[1].id,
        withSublevelNavigation('next_sublevel')
      );

      assert.equal(getNextLevel(state), undefined);
    });
  });

  describe('levelsForLessonId', () => {
    it('returns levels for the given lesson', () => {
      const initializedState = reducer(
        undefined,
        initProgress(initialUnitOverviewProgress)
      );

      const lessonId = lessonData[0].id;
      const levels = levelsForLessonId(initializedState, lessonId);
      assert.strictEqual(levels.length, 3);
    });

    it('sets isCurrentLevel to true for current level only', () => {
      const initializedState = {
        ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
        currentLevelId: lessonData[0].levels[1].activeId,
      };

      const lessonId = lessonData[0].id;
      const levels = levelsForLessonId(initializedState, lessonId);

      assert.strictEqual(
        levels[0].isCurrentLevel,
        false,
        'first level is not current'
      );
      assert.strictEqual(
        levels[1].isCurrentLevel,
        true,
        'second level is current'
      );
      assert.strictEqual(
        levels[2].isCurrentLevel,
        false,
        'third level is not current'
      );
    });
  });

  it('correctly sets isCurrentLevel if current level is a sublevel', () => {
    const initializedState = {
      ...reducer(undefined, initProgress(initialUnitOverviewProgress)),
      currentLevelId: lessonData[0].levels[2].sublevels[0].id,
    };

    const lessonId = lessonData[0].id;
    const levels = levelsForLessonId(initializedState, lessonId);

    assert.strictEqual(
      levels[0].isCurrentLevel,
      false,
      'first level is not current'
    );
    assert.strictEqual(
      levels[1].isCurrentLevel,
      false,
      'second level is not current'
    );
    assert.strictEqual(
      levels[2].isCurrentLevel,
      false,
      'third level is not current'
    );
    assert.strictEqual(
      levels[2].sublevels[0].isCurrentLevel,
      true,
      'first sublevel of first level is current'
    );
    assert.strictEqual(
      levels[2].sublevels[1].isCurrentLevel,
      false,
      'second sublevel of first level is not current'
    );
  });

  describe('progressionsFromLevels', () => {
    it('returns a single progression when no levels have names', () => {
      const levels = [
        {
          status: 'not_tried',
          url: '/step1/level1',
        },
        {
          status: 'perfect',
          url: '/step2/level1',
        },
        {
          status: 'not_tried',
          url: '/step2/level2',
        },
      ];

      assert.deepEqual(progressionsFromLevels(levels), [
        {
          name: undefined,
          displayName: undefined,
          start: 0,
          levels: levels,
        },
      ]);
    });

    it('puts adjacent levels with the same name in the same progression', () => {
      const levels = [
        {
          status: 'not_tried',
          url: '/step1/level1',
          name: 'Progression 1',
        },
        {
          status: 'perfect',
          url: '/step2/level1',
          name: 'Progression 1',
        },
        {
          status: 'not_tried',
          url: '/step2/level2',
          name: 'Progression 2',
        },
      ];

      const progressions = progressionsFromLevels(levels);
      assert.equal(progressions.length, 2);
      assert.deepEqual(progressions[0], {
        name: 'Progression 1',
        displayName: 'Progression 1',
        start: 0,
        levels: levels.slice(0, 2),
      });
    });

    it('puts non-adjacent levels with the same name in different progressions', () => {
      const levels = [
        {
          status: 'not_tried',
          url: '/step1/level1',
          name: 'One',
        },
        {
          status: 'perfect',
          url: '/step2/level1',
          name: 'Two',
        },
        {
          status: 'not_tried',
          url: '/step2/level2',
          name: 'One',
        },
      ];

      const progressions = progressionsFromLevels(levels);
      assert.equal(progressions.length, 3);
      assert.equal(progressions[0].levels.length, 1);
      assert.equal(progressions[1].levels.length, 1);
      assert.equal(progressions[2].levels.length, 1);
    });

    it('puts adjacent levels with the same progression name in the same progression', () => {
      const levels = [
        {
          status: 'not_tried',
          url: '/step1/level1',
          progression: 'Progression 1',
          progressionDisplayName: 'Progression 1',
        },
        {
          status: 'perfect',
          url: '/step2/level1',
          progression: 'Progression 1',
          progressionDisplayName: 'Progression 1',
        },
        {
          status: 'not_tried',
          url: '/step2/level2',
          progression: 'Progression 2',
          progressionDisplayName: 'Progression 2',
        },
      ];

      const progressions = progressionsFromLevels(levels);
      assert.equal(progressions.length, 2);
      assert.deepEqual(progressions[0], {
        name: 'Progression 1',
        displayName: 'Progression 1',
        start: 0,
        levels: levels.slice(0, 2),
      });
    });

    it('puts non-adjacent levels with the same progression name in different progressions', () => {
      const levels = [
        {
          status: 'not_tried',
          url: '/step1/level1',
          progression: 'One',
        },
        {
          status: 'perfect',
          url: '/step2/level1',
          progression: 'Two',
        },
        {
          status: 'not_tried',
          url: '/step2/level2',
          progression: 'One',
        },
      ];

      const progressions = progressionsFromLevels(levels);
      assert.equal(progressions.length, 3);
      assert.equal(progressions[0].levels.length, 1);
      assert.equal(progressions[1].levels.length, 1);
      assert.equal(progressions[2].levels.length, 1);
    });

    it('takes progression name over level name if both are provided', () => {
      const levels = [
        {
          status: 'not_tried',
          url: '/step1/level1',
          name: 'Level 1',
          progression: 'ProgressionOne',
        },
        {
          status: 'perfect',
          url: '/step2/level1',
          name: 'Level 2',
          progression: 'ProgressionOne',
        },
        {
          status: 'not_tried',
          url: '/step2/level2',
          name: 'Level 3',
          progression: 'ProgressionTwo',
        },
      ];

      const progressions = progressionsFromLevels(levels);
      assert.equal(progressions.length, 2);
      assert.equal(progressions[0].levels.length, 2);
      assert.equal(progressions[0].name, 'ProgressionOne');
      assert.equal(progressions[1].name, 'ProgressionTwo');
    });

    it('sets the right start value for progressions that arent the first one', () => {
      const levels = [
        {
          status: 'not_tried',
          url: '/step1/level1',
          progression: 'Progression 1',
        },
        {
          status: 'perfect',
          url: '/step2/level1',
          progression: 'Progression 1',
        },
        {
          status: 'not_tried',
          url: '/step2/level2',
          progression: 'Progression 2',
        },
      ];

      const progressions = progressionsFromLevels(levels);
      assert.equal(progressions.length, 2);
      assert.equal(progressions[1].start, 2);
    });
  });

  describe('groupedLessons', () => {
    // helper method that creates a fake lesson
    const fakeLesson = (groupName, lessonName, lessonId) => ({
      lesson_group_display_name: groupName,
      name: lessonName,
      id: lessonId,
      levels: [
        {
          url: '',
          name: 'fake level',
          ids: ['1'],
          activeId: 1,
          title: 1,
        },
      ],
    });

    it('returns lesson group', () => {
      const state = {
        lessonGroups: [
          {
            id: '1',
            display_name: 'Lesson Group',
            description: 'This is a lesson group',
            user_facing: false,
            big_questions: ' - Why',
          },
        ],
        lessons: [fakeLesson('Lesson Group', 'lesson1', 1)],
        unitProgress: {},
        levelResults: {},
        focusAreaLessonIds: [],
      };

      const groups = groupedLessons(state);
      assert.equal(groups.length, 1);
      assert.equal(groups[0].lessonGroup.displayName, 'Lesson Group');
      assert.equal(groups[0].lessonGroup.description, 'This is a lesson group');
      assert.equal(groups[0].lessonGroup.userFacing, false);
    });

    it('returns a single group if all lessons have the same lesson group', () => {
      const state = {
        lessonGroups: [
          {
            id: 1,
            display_name: 'Lesson Group',
            description: 'This is a lesson group',
            user_facing: false,
            big_questions: 'Why?',
          },
        ],
        lessons: [
          fakeLesson('Lesson Group', 'lesson1', 1),
          fakeLesson('Lesson Group', 'lesson2', 2),
          fakeLesson('Lesson Group', 'lesson3', 3),
        ],
        unitProgress: {},
        levelResults: {},
        focusAreaLessonIds: [],
      };

      const groups = groupedLessons(state);
      assert.equal(groups.length, 1);
      assert.equal(groups[0].lessonGroup.displayName, 'Lesson Group');
    });

    it('includes bonus levels in groups if includeBonusLevels is true', () => {
      const bonusLevel = {
        activeId: 2106,
        ids: ['2106'],
        title: 1,
        bonus: true,
      };
      const state = {
        lessonGroups: [
          {
            id: 1,
            display_name: 'Lesson Group',
            description: null,
            big_questions: null,
            user_facing: false,
          },
        ],
        lessons: [
          {
            lesson_group_display_name: 'Lesson Group',
            levels: [bonusLevel],
            lessons: [],
          },
        ],
        unitProgress: {},
        levelResults: {},
        focusAreaLessonIds: [],
      };

      let groups = groupedLessons(state, false);
      assert.equal(groups.length, 1);
      assert.equal(groups[0].levelsByLesson.length, 1);
      assert.equal(groups[0].levelsByLesson[0].length, 0);

      groups = groupedLessons(state, true);
      assert.equal(groups.length, 1);
      assert.equal(groups[0].levelsByLesson.length, 1);
      assert.equal(groups[0].levelsByLesson[0].length, 1);
      assert.equal(groups[0].levelsByLesson[0][0]['bonus'], true);
    });
  });

  describe('processedLessons', () => {
    it('strips "hidden" field from lessons', () => {
      const lessons = [
        {
          name: 'lesson1',
          id: 123,
          hidden: false,
        },
        {
          name: 'lesson2',
          id: 124,
          hidden: true,
        },
      ];

      const processed = processedLessons(lessons);
      assert.strictEqual(processed[0].hidden, undefined);
      assert.strictEqual(processed[1].hidden, undefined);
    });

    it('adds lessonNumber to numbered lessons', () => {
      const lessons = [
        {
          name: 'lesson1',
          id: 123,
          numberedLesson: true,
        },
        {
          name: 'lesson2',
          id: 124,
          numberedLesson: true,
        },
        {
          name: 'survey1',
          id: 125,
          numberedLesson: false,
        },
        {
          name: 'lesson3',
          id: 126,
          numberedLesson: true,
        },
      ];

      const processed = processedLessons(lessons);
      assert.strictEqual(processed[0].lessonNumber, 1);
      assert.strictEqual(processed[1].lessonNumber, 2);
      assert.strictEqual(processed[2].lessonNumber, undefined);
      assert.strictEqual(processed[3].lessonNumber, 3);
    });
  });

  describe('lessonExtrasUrl', () => {
    it('derives url from state by lessonId', () => {
      const stateWithProgress = reducer(
        undefined,
        initProgress(initialPuzzlePageProgress)
      );
      const state = reducer(stateWithProgress, setLessonExtrasEnabled(true));

      assert.strictEqual(
        lessonExtrasUrl(state, state.lessons[0].id),
        '//localhost.code.org:3000/courses/course3/units/1/lessons/2/extras'
      );
    });
  });

  describe('peerReviewLesson', () => {
    const {peerReviewLesson, PEER_REVIEW_ID} = __testonly__selectors;
    it('extracts lesson data from our peerReviewLessonInfo', () => {
      const state = {
        peerReviewLessonInfo: {
          lesson_group_display_name: 'Peer Review',
          levels: [],
          lockable: false,
          name: 'You must complete 5 reviews for this unit',
        },
      };

      const lesson = peerReviewLesson(state);
      assert.strictEqual(lesson.id, PEER_REVIEW_ID);
      assert.strictEqual(lesson.lockable, false);
      assert.strictEqual(lesson.isFocusArea, false);
    });
  });

  describe('peerReviewLevels', () => {
    const {peerReviewLevels, PEER_REVIEW_ID} = __testonly__selectors;

    it('sets icon to locked when locked', () => {
      const state = {
        peerReviewLessonInfo: {
          levels: [
            {
              icon: 'fa-lock',
              ids: ['0'],
              kind: LevelKind.peer_review,
              locked: true,
              name: 'Reviews Unavailable at this time',
              title: '',
              url: '',
            },
          ],
        },
      };
      const levels = peerReviewLevels(state);
      assert.equal(levels.length, 1);
      assert.equal(levels[0].id, PEER_REVIEW_ID);
      assert.equal(levels[0].isLocked, true);
      assert.equal(levels[0].url, '');
      assert.equal(levels[0].name, state.peerReviewLessonInfo.levels[0].name);
      assert.equal(levels[0].icon, 'fa-lock');
    });

    it('uses given status, no icon when not locked', () => {
      const state = {
        peerReviewLessonInfo: {
          levels: [
            {
              icon: '',
              id: '1',
              ids: ['0'],
              kind: LevelKind.peer_review,
              locked: false,
              name: 'Link to submitted review',
              result: 100,
              status: LevelStatus.perfect,
              title: '',
              url: '/peer_reviews/1',
            },
          ],
        },
      };
      const levels = peerReviewLevels(state);
      assert.equal(levels.length, 1);
      assert.equal(levels[0].id, PEER_REVIEW_ID);
      assert.equal(levels[0].status, LevelStatus.perfect);
      assert.equal(levels[0].url, '/peer_reviews/1');
      assert.equal(levels[0].name, state.peerReviewLessonInfo.levels[0].name);
      assert.equal(levels[0].icon, '');
    });
  });

  describe('isPerfect', () => {
    const levelId = '1';

    it('returns false if progress was not initialized', () => {
      const state = {};
      assert.isFalse(isPerfect(state, levelId));
    });

    it('returns false if the level was not started', () => {
      const state = {
        levelResults: {},
      };
      assert.isFalse(isPerfect(state, levelId));
    });

    it('returns false if the level was not perfected', () => {
      const state = {
        levelResults: {
          1: TestResults.MINIMUM_PASS_RESULT,
        },
      };
      assert.isFalse(isPerfect(state, levelId));
    });

    it('returns true if the level was perfected', () => {
      const state = {
        levelResults: {
          1: TestResults.ALL_PASS,
        },
      };
      assert.isTrue(isPerfect(state, levelId));
    });
  });

  describe('getLevelResult', () => {
    it('returns the provided result for standard levels', () => {
      const result = getLevelResult({
        status: LevelStatus.perfect,
        result: TestResults.ALL_PASS,
      });
      assert.strictEqual(result, TestResults.ALL_PASS);
    });

    it('gets result from status if no result provided', () => {
      const result = getLevelResult({
        status: LevelStatus.submitted,
        pages_completed: [-50, null, null, null, null],
      });
      assert.strictEqual(result, TestResults.SUBMITTED_RESULT);
    });
  });

  describe('userProgressFromServer', () => {
    let server, state, dispatch;
    const {userProgressFromServer} = __testonly__;

    beforeEach(() => {
      server = sinon.fakeServer.create();
      state = {scriptName: 'my-script'};
      dispatch = sinon.spy();
    });

    afterEach(() => server.restore());

    const serverResponse = data => {
      server.respondWith([
        200,
        {'Content-Type': 'application/json'},
        JSON.stringify(data),
      ]);
    };

    const getDispatchActions = () => {
      return dispatch.getCalls().map(call => call.args[0].type);
    };

    it('requests user progress and does not set new progress with no data', () => {
      serverResponse({});
      const promise = userProgressFromServer(state, dispatch, 1);
      server.respond();
      return promise.then(responseData => {
        assert.deepEqual(['progress/clearResults'], getDispatchActions());
        assert.deepEqual({}, responseData);
      });
    });

    it('does not clear progress with no userId', () => {
      serverResponse({});
      const promise = userProgressFromServer(state, dispatch);
      server.respond();
      return promise.then(responseData => {
        assert.equal(0, dispatch.callCount);
        assert.deepEqual({}, responseData);
      });
    });

    it('requests user progress and dispatches appropriate actions (default)', () => {
      const responseData = {
        isVerifiedInstructor: true,
        teacherViewingStudent: true,
        deeperLearningCourse: false,
        focusAreaLessonIds: [1, 2],
        lockableAuthorized: true,
        completed: true,
        progress: {},
        peerReviewsPerformed: true,
        current_lesson: 1,
      };
      serverResponse(responseData);
      const promise = userProgressFromServer(state, dispatch, 1, true);
      server.respond();

      const expectedDispatchActions = [
        'progress/clearResults',
        'verifiedInstructor/SET_VERIFIED',
        'progress/setIsSummaryView',
        'progress/updateFocusArea',
        'lessonLock/AUTHORIZE_LOCKABLE',
        'progress/setScriptCompleted',
        'progress/setScriptProgress',
        'progress/mergeResults',
        'progress/mergePeerReviewProgress',
        'progress/setCurrentLessonId',
      ];
      return promise.then(serverResponseData => {
        assert.deepEqual(expectedDispatchActions, getDispatchActions());
        assert.deepEqual(responseData, serverResponseData);
      });
    });

    it('requests user progress and dispatches appropriate actions (no merge)', () => {
      const responseData = {
        isVerifiedInstructor: true,
        teacherViewingStudent: true,
        deeperLearningCourse: false,
        focusAreaLessonIds: [1, 2],
        lockableAuthorized: true,
        completed: true,
        progress: {},
        peerReviewsPerformed: true,
        current_lesson: 1,
      };
      serverResponse(responseData);
      const promise = userProgressFromServer(state, dispatch, 1, false);
      server.respond();

      const expectedDispatchActions = [
        'progress/clearResults',
        'verifiedInstructor/SET_VERIFIED',
        'progress/setIsSummaryView',
        'progress/updateFocusArea',
        'lessonLock/AUTHORIZE_LOCKABLE',
        'progress/setScriptCompleted',
        'progress/setScriptProgress',
        'progress/mergePeerReviewProgress',
        'progress/setCurrentLessonId',
      ];
      return promise.then(serverResponseData => {
        assert.deepEqual(expectedDispatchActions, getDispatchActions());
        assert.deepEqual(responseData, serverResponseData);
      });
    });
  });

  describe('navigateToLevelId', () => {
    const channel = {id: 'abc', isOwner: true, projectType: 'music'};
    let sourcesStore;
    let projectManager;

    beforeEach(async () => {
      sourcesStore = {
        load: jest.fn().mockResolvedValue({source: 'loaded'}),
        save: jest.fn().mockImplementation(async () => new Response('')),
        getCurrentVersionId: jest.fn().mockReturnValue(null),
      };
      const channelsStore = {
        load: jest.fn().mockResolvedValue(channel),
        save: jest
          .fn()
          .mockImplementation(
            async () => new Response(JSON.stringify(channel))
          ),
        getAbuseScore: jest.fn().mockResolvedValue(0),
        getSharingDisabled: jest.fn().mockResolvedValue(false),
        getIsTeacherOfProjectOwner: jest.fn().mockResolvedValue(false),
      };
      projectManager = new ProjectManager({
        sourcesStore,
        channelsStore,
        channelId: channel.id,
        reduceChannelUpdates: false,
        isStandaloneProjectLevel: false,
        metricsReporter: {
          logError: jest.fn(),
          logWarning: jest.fn(),
          publishMetric: jest.fn(),
        },
      });
      await projectManager.load();
      Lab2Registry.getInstance().setProjectManager(projectManager);
      // A Lab2 level, and a next level that needs a page load.
      jest
        .spyOn(progressReduxSelectors, 'getCurrentLevel')
        .mockReturnValue({id: '1', usesLab2: true});
      jest
        .spyOn(progressReduxSelectors, 'levelById')
        .mockReturnValue({id: '2', usesLab2: false, path: '/s/test/2'});
    });

    afterEach(() => {
      projectManager.destroy();
      Lab2Registry.getInstance().clearProjectManager(projectManager);
      jest.restoreAllMocks();
    });

    const navigate = () =>
      navigateToLevelId('2')(
        jest.fn(),
        () => ({progress: {currentLessonId: 1, currentLevelId: '1'}}),
        undefined
      );

    it('saves unsaved work before leaving for a level that needs a page load', async () => {
      await projectManager.save({source: 'first'}, true);
      // The first save started the save interval, so this save is queued
      // until the interval ends.
      await projectManager.save({source: 'second'});
      expect(sourcesStore.save).toHaveBeenCalledTimes(1);

      await navigate();

      expect(sourcesStore.save).toHaveBeenCalledTimes(2);
      expect(sourcesStore.save.mock.calls[1][1]).toEqual({source: 'second'});
      expect(projectManager.hasUnsavedChanges()).toBe(false);
    });

    it('leaves the project manager saving when the page stays in use', async () => {
      await navigate();

      await projectManager.save({source: 'later'}, true);

      expect(sourcesStore.save).toHaveBeenCalledTimes(1);
      expect(sourcesStore.save.mock.calls[0][1]).toEqual({source: 'later'});
    });
  });

  describe('sendAdaptiveStepReport', () => {
    let fetchSpy;
    const dispatch = jest.fn();
    const getState = () => ({progress: {courseId: undefined}});

    beforeEach(() => {
      fetchSpy = jest
        .spyOn(window, 'fetch')
        .mockResolvedValue({ok: true, status: 200});
    });

    afterEach(() => {
      jest.restoreAllMocks();
      dispatch.mockReset();
    });

    it('posts the step level under the adaptive script level', async () => {
      jest
        .spyOn(progressReduxSelectors, 'getCurrentScriptLevelId')
        .mockReturnValue(77);

      await sendAdaptiveStepReport(
        12,
        'weblab2',
        TestResults.ALL_PASS,
        4500
      )(dispatch, getState, undefined);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, options] = fetchSpy.mock.calls[0];
      expect(url).toBe('/milestone/0/77/12');
      expect(JSON.parse(options.body)).toEqual({
        app: 'weblab2',
        result: true,
        testResult: TestResults.ALL_PASS,
        timeSinceLastMilestone: 4500,
      });
      expect(dispatch).not.toHaveBeenCalled();
    });

    it('posts nothing without a script level', async () => {
      jest
        .spyOn(progressReduxSelectors, 'getCurrentScriptLevelId')
        .mockReturnValue(undefined);

      await sendAdaptiveStepReport(
        12,
        'weblab2',
        TestResults.LEVEL_STARTED,
        0
      )(dispatch, getState, undefined);

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('rejects when the server refuses the report', async () => {
      jest
        .spyOn(progressReduxSelectors, 'getCurrentScriptLevelId')
        .mockReturnValue(77);
      fetchSpy.mockResolvedValue({ok: false, status: 403});

      await expect(
        sendAdaptiveStepReport(
          12,
          'weblab2',
          TestResults.ALL_PASS,
          0
        )(dispatch, getState, undefined)
      ).rejects.toThrow('403');
    });
  });
});
