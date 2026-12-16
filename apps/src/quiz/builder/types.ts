import {
  QuizPage,
  QuizPurpose,
  QuizQuestionItem,
  QuizQuestionType,
} from '../types';

// The fields read from Standard#summarize_for_lesson_edit.
export interface StandardSummary {
  frameworkShortcode: string;
  shortcode: string;
  description: string;
}

interface QuizQuestionSharedFields {
  questionName: string;
  questionTitle: string;
  description: string | null;
  explanation: string | null;
}

// A card edits either choice type as a ChoiceQuestionDraft.
export interface MultipleChoiceFields extends QuizQuestionSharedFields {
  type: 'MultipleChoiceQuestion';
  choices: QuizQuestionItem[];
  correctChoiceId: string | null;
}

export interface MultipleSelectFields extends QuizQuestionSharedFields {
  type: 'MultipleSelectQuestion';
  choices: QuizQuestionItem[];
  correctChoiceIds: string[];
}

// Multiple choice holds at most one correct id.
export interface ChoiceQuestionDraft extends QuizQuestionSharedFields {
  type: 'MultipleChoiceQuestion' | 'MultipleSelectQuestion';
  choices: QuizQuestionItem[];
  correctChoiceIds: string[];
}

export interface FreeResponseDraft extends QuizQuestionSharedFields {
  type: 'FreeResponseQuestion';
}

export interface MatchPair {
  id: string;
  items: [QuizQuestionItem, QuizQuestionItem];
}

export interface MatchDraft extends QuizQuestionSharedFields {
  type: 'MatchQuestion';
  pairs: MatchPair[];
}

export type QuizQuestionPayload =
  | MultipleChoiceFields
  | MultipleSelectFields
  | FreeResponseDraft
  | MatchDraft;

export type QuizQuestionDraft =
  | ChoiceQuestionDraft
  | FreeResponseDraft
  | MatchDraft;

export function isChoiceQuestionDraft(
  draft: QuizQuestionDraft
): draft is ChoiceQuestionDraft {
  return (
    draft.type === 'MultipleChoiceQuestion' ||
    draft.type === 'MultipleSelectQuestion'
  );
}

export function isMultipleSelectDraft(draft: QuizQuestionDraft): boolean {
  return draft.type === 'MultipleSelectQuestion';
}

export function isMatchDraft(draft: QuizQuestionDraft): draft is MatchDraft {
  return draft.type === 'MatchQuestion';
}

// QuizQuestionSerialization#quiz_question_json, without page.
export type QuizBuilderQuestion = QuizQuestionPayload & {
  id: number;
  // TODO: move to QuizQuestionSharedFields when we allow editing standards.
  standards: StandardSummary[];
  attachedToOtherQuizzes: boolean;
  // Unused by other quizzes and unanswered.
  deletable: boolean;
  usedInPublishedUnit: boolean;
};

// As GET /quiz_questions returns it.
export type BankQuestion = QuizBuilderQuestion & {
  page: number | null;
  attached: boolean;
};

// Unsaved local questions have negative ids.
export function isPendingQuestionId(id: number): boolean {
  return id < 0;
}

export interface QuizPlacement {
  quizQuestionId: number;
  page: number;
  position: number;
}

export type QuizBuilderPage = QuizPage<QuizBuilderQuestion>;

export interface QuizConfigurationData {
  displayName?: string;
  customIntroText?: string;
  timeLimitMinutes?: number;
  showCorrectness: boolean;
  revealAnswerExplanation: boolean;
  showIntroScreen: boolean;
  purpose?: QuizPurpose;
  allowMultipleAttempts: boolean;
  showQuestionsAfterSubmit: boolean;
}

export interface QuizBuilderQuestionsState {
  // In page order.
  questions: QuizBuilderQuestion[];
  pages: QuizBuilderPage[];
  isLoading: boolean;
  hasLoaded: boolean;
  isSavingQuiz: boolean;
  error: string | null;
  // The question `error` belongs to, or null for a general error.
  errorQuestionId: number | null;
  hasUnsavedLayout: boolean;
  // Bumped by each successful save; the question bank refetches on it.
  bankRefreshKey: number;
  // Inserts an empty page at atPage, or at the end.
  addPage: (atPage?: number) => void;
  movePage: (page: number, offset: -1 | 1) => void;
  // Only deletes an empty page.
  deletePage: (page: number) => void;
  // Moves within its page.
  moveQuestion: (id: number, offset: -1 | 1) => void;
  // Appends to the other page.
  moveQuestionToPage: (id: number, page: number) => void;
  // Adds an unsaved question locally and returns its id.
  addPendingQuestion: (page: number, type: QuizQuestionType) => number;
  // Adds a bank question to the end of a page, locally.
  addBankQuestion: (question: QuizBuilderQuestion, page: number) => void;
  // Resolves with the saved id (new on create or fork), or undefined.
  saveQuestion: (
    id: number,
    payload: QuizQuestionPayload
  ) => Promise<number | undefined>;
  // Removes question from the quiz. Save quiz also deletes it if
  // `permanently` is set or the question was created since the load.
  removeQuestion: (
    id: number,
    options: {permanently: boolean}
  ) => Promise<boolean>;
  // Resolves false on failure, including a stale quiz version.
  saveQuiz: (config?: Partial<QuizConfigurationData>) => Promise<boolean>;
  load: () => Promise<void>;
}
