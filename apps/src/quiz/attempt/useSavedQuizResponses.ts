import {useCallback, useEffect, useRef, useState} from 'react';

import {MatchPairs} from './match/types';
import {
  isMultipleSelectResponse,
  QuizQuestionResponse,
  QuizQuestionResponseData,
} from './types';
import {UseQuizAttemptState} from './useQuizAttempt';

// How long typing must pause before a free response answer autosaves.
export const ANSWER_AUTOSAVE_DELAY_MS = 1000;

export interface QuizResponseProps {
  responsesByQuestionId: Record<number, QuizQuestionResponse>;
  onSelectChoice: (questionId: number, choiceId: string) => void;
  onToggleChoice: (questionId: number, choiceId: string) => void;
  onChangeAnswerText: (questionId: number, answerText: string) => void;
  onBlurAnswerText: (questionId: number) => void;
  onChangePairs: (questionId: number, pairs: MatchPairs) => void;
}

interface SavedQuizResponses extends QuizResponseProps {
  // Resolves once no answer is waiting to be saved or mid-save.
  settleSaves: () => Promise<void>;
}

// The student's answers to an in-progress attempt, saved as they change.
export default function useSavedQuizResponses({
  attempt,
  submitQuestionResponse,
}: Pick<
  UseQuizAttemptState,
  'attempt' | 'submitQuestionResponse'
>): SavedQuizResponses {
  // The student's answer to each question, as on screen.
  const [responsesByQuestionId, setResponsesByQuestionId] = useState<
    Record<number, QuizQuestionResponse>
  >({});
  // One chained promise per question, so a rapid second pick waits for the
  // first write to settle instead of racing it, and finishAttempt can wait
  // for all of them before the server locks the attempt.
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

  // Shows a choice-based answer at once and saves it; a failed save rolls
  // back to the previous answer.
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

  const handleSelectChoice = (questionId: number, choiceId: string) =>
    saveChoiceResponse(questionId, {
      questionType: 'MultipleChoiceQuestion',
      responseData: {selectedChoiceId: choiceId},
    });

  const handleToggleChoice = (questionId: number, choiceId: string) => {
    const previous = responsesByQuestionId[questionId];
    const selectedChoiceIds =
      (previous &&
        isMultipleSelectResponse(previous) &&
        previous.responseData.selectedChoiceIds) ||
      [];
    saveChoiceResponse(questionId, {
      questionType: 'MultipleSelectQuestion',
      responseData: {
        selectedChoiceIds: selectedChoiceIds.includes(choiceId)
          ? selectedChoiceIds.filter(id => id !== choiceId)
          : [...selectedChoiceIds, choiceId],
      },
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

  // Debounced - saves after typing pauses, not every keystroke.
  const handleChangeAnswerText = (questionId: number, answerText: string) => {
    setResponsesByQuestionId(prev => ({
      ...prev,
      [questionId]: {
        questionType: 'FreeResponseQuestion',
        responseData: {answerText},
      },
    }));
    unsavedAnswerTextsRef.current[questionId] = answerText;
    clearTimeout(answerAutosaveTimersRef.current[questionId]);
    answerAutosaveTimersRef.current[questionId] = setTimeout(
      () => saveAnswerText(questionId, answerText),
      ANSWER_AUTOSAVE_DELAY_MS
    );
  };

  // Do not rollback state update on failed save -- submit resends pairs.
  const handleChangePairs = (questionId: number, pairs: MatchPairs) => {
    const responseData = {pairs};
    setResponsesByQuestionId(prev => ({
      ...prev,
      [questionId]: {questionType: 'MatchQuestion', responseData},
    }));
    queueResponseWrite(questionId, responseData).catch(() => {
      // Already recorded as a user-facing error in useQuizAttempt.
    });
  };

  const handleBlurAnswerText = (questionId: number) => {
    const unsavedText = unsavedAnswerTextsRef.current[questionId];
    if (unsavedText !== undefined) {
      saveAnswerText(questionId, unsavedText);
    }
  };

  const settleSaves = async () => {
    // Submit sends every answer itself, so unsent autosaves are dropped.
    cancelAnswerAutosaves();
    // Every answer must reach the server before it locks the attempt -
    // otherwise a still-in-flight write loses the race and is recorded
    // as skipped.
    await Promise.allSettled(
      Object.values(pendingWritesByQuestionIdRef.current)
    );
  };

  return {
    responsesByQuestionId,
    onSelectChoice: handleSelectChoice,
    onToggleChoice: handleToggleChoice,
    onChangeAnswerText: handleChangeAnswerText,
    onBlurAnswerText: handleBlurAnswerText,
    onChangePairs: handleChangePairs,
    settleSaves,
  };
}
