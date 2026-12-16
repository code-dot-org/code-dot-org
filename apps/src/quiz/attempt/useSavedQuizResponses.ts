import {useCallback, useEffect, useRef, useState} from 'react';

import {
  QuizAttemptData,
  QuizQuestionResponse,
  QuizQuestionResponseData,
} from './types';

// How long typing must pause before a free response answer autosaves.
export const ANSWER_AUTOSAVE_DELAY_MS = 1000;

interface UseSavedQuizResponsesArgs {
  attempt: QuizAttemptData | null | undefined;
  submitQuestionResponse: (
    quizQuestionId: number,
    responseData: QuizQuestionResponseData
  ) => Promise<void>;
}

interface UseSavedQuizResponsesState {
  // The student's answer to each question, as on screen.
  responsesByQuestionId: Record<number, QuizQuestionResponse>;
  // Shows the answer at once and saves it.
  changeResponse: (questionId: number, response: QuizQuestionResponse) => void;
  blurResponse: (questionId: number) => void;
  // Drops unsent autosaves and waits for the saves in flight.
  settleSaves: () => Promise<void>;
}

// The answers of the attempt in progress, saved to the server as they change.
export default function useSavedQuizResponses({
  attempt,
  submitQuestionResponse,
}: UseSavedQuizResponsesArgs): UseSavedQuizResponsesState {
  const [responsesByQuestionId, setResponsesByQuestionId] = useState<
    Record<number, QuizQuestionResponse>
  >({});
  // One chained promise per question, so a rapid second pick waits for the
  // first write to settle instead of racing it, and submit can wait for all
  // of them before the server locks the attempt.
  const pendingWritesByQuestionIdRef = useRef<Record<number, Promise<unknown>>>(
    {}
  );
  const answerAutosaveTimersRef = useRef<
    Record<number, ReturnType<typeof setTimeout>>
  >({});
  // Answer text not yet confirmed saved, kept apart from the timers so a
  // failed save is retried on blur.
  const unsavedAnswerTextsRef = useRef<Record<number, string>>({});
  const cancelAnswerAutosaves = useCallback(() => {
    Object.values(answerAutosaveTimersRef.current).forEach(clearTimeout);
    answerAutosaveTimersRef.current = {};
  }, []);

  useEffect(() => {
    const responses: Record<number, QuizQuestionResponse> = {};
    for (const result of attempt?.questionResultsInProgress ?? []) {
      responses[result.quizQuestionId] = result;
    }
    setResponsesByQuestionId(responses);
    pendingWritesByQuestionIdRef.current = {};
    unsavedAnswerTextsRef.current = {};
    cancelAnswerAutosaves();
  }, [attempt?.id, attempt?.questionResultsInProgress, cancelAnswerAutosaves]);

  useEffect(() => cancelAnswerAutosaves, [cancelAnswerAutosaves]);

  // Chains onto this question's own pending write, if any, so writes for
  // the same question reach the server in the order they were made.
  const queueResponseWrite = (
    questionId: number,
    responseData: QuizQuestionResponseData
  ) => {
    const previousWrite =
      pendingWritesByQuestionIdRef.current[questionId] ?? Promise.resolve();
    const thisWrite = previousWrite
      .catch(() => {
        // An earlier write's failure shouldn't stop this one from sending.
      })
      .then(() => submitQuestionResponse(questionId, responseData));
    pendingWritesByQuestionIdRef.current[questionId] = thisWrite;
    return thisWrite;
  };

  // A failed save rolls back to the previous answer.
  const saveChoiceResponse = (
    questionId: number,
    response: QuizQuestionResponse
  ) => {
    const previousResponse = responsesByQuestionId[questionId];
    setResponsesByQuestionId(prev => ({...prev, [questionId]: response}));

    queueResponseWrite(questionId, response.responseData).catch(() => {
      // Already recorded as a user-facing error in useQuizAttempt. Only
      // roll back if nothing newer has been picked since this write
      // started - a later choice landing after this failure must stand.
      setResponsesByQuestionId(prev => {
        if (prev[questionId] !== response) {
          return prev;
        }
        const next = {...prev};
        if (previousResponse === undefined) {
          delete next[questionId];
        } else {
          next[questionId] = previousResponse;
        }
        return next;
      });
    });
  };

  // Unlike a choice, a failed save keeps the text: rolling back would
  // erase what the student typed.
  const saveAnswerText = (questionId: number, answerText: string) => {
    clearTimeout(answerAutosaveTimersRef.current[questionId]);
    delete answerAutosaveTimersRef.current[questionId];
    queueResponseWrite(questionId, {answerText})
      .then(() => {
        // A newer edit made while this was in flight is still unsaved.
        if (unsavedAnswerTextsRef.current[questionId] === answerText) {
          delete unsavedAnswerTextsRef.current[questionId];
        }
      })
      .catch(() => {
        // Already recorded as a user-facing error in useQuizAttempt.
      });
  };

  const changeResponse = (
    questionId: number,
    response: QuizQuestionResponse
  ) => {
    switch (response.questionType) {
      case 'MultipleChoiceQuestion':
      case 'MultipleSelectQuestion':
        saveChoiceResponse(questionId, response);
        break;
      case 'FreeResponseQuestion': {
        // Debounced - saves after typing pauses, not every keystroke.
        const answerText = response.responseData.answerText ?? '';
        setResponsesByQuestionId(prev => ({...prev, [questionId]: response}));
        unsavedAnswerTextsRef.current[questionId] = answerText;
        clearTimeout(answerAutosaveTimersRef.current[questionId]);
        answerAutosaveTimersRef.current[questionId] = setTimeout(
          () => saveAnswerText(questionId, answerText),
          ANSWER_AUTOSAVE_DELAY_MS
        );
        break;
      }
      case 'MatchQuestion':
        // Do not rollback state update on failed save -- submit resends pairs.
        setResponsesByQuestionId(prev => ({...prev, [questionId]: response}));
        queueResponseWrite(questionId, response.responseData).catch(() => {
          // Already recorded as a user-facing error in useQuizAttempt.
        });
        break;
    }
  };

  const blurResponse = (questionId: number) => {
    const unsavedText = unsavedAnswerTextsRef.current[questionId];
    if (unsavedText !== undefined) {
      saveAnswerText(questionId, unsavedText);
    }
  };

  const settleSaves = async () => {
    cancelAnswerAutosaves();
    await Promise.allSettled(
      Object.values(pendingWritesByQuestionIdRef.current)
    );
  };

  return {responsesByQuestionId, changeResponse, blurResponse, settleSaves};
}
