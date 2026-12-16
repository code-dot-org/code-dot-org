import React from 'react';

import {QuizQuestionSummary} from '../types';

import AttemptCard from './AttemptCard';
import MultiChoiceQuestionContainer from './choice/MultiChoiceQuestionContainer';
import MultipleSelectQuestionContainer from './choice/MultipleSelectQuestionContainer';
import FreeResponseQuestionContainer from './freeResponse/FreeResponseQuestionContainer';
import MatchQuestionContainer from './match/MatchQuestionContainer';
import {
  isFreeResponseResponse,
  isMatchResponse,
  isMultipleChoiceResponse,
  isMultipleSelectResponse,
  QuizQuestionResponse,
} from './types';

interface QuizQuestionsPageProps {
  // Every question in the quiz; only those on `page` are shown.
  quizQuestions: QuizQuestionSummary[];
  page: number;
  // Shown in a card above the questions when set.
  title?: string;
  // Goes to the title card, or without one to the first question.
  headingRef?: React.Ref<HTMLHeadingElement>;
  responsesByQuestionId: Record<number, QuizQuestionResponse>;
  onChangeResponse: (
    questionId: number,
    response: QuizQuestionResponse
  ) => void;
  onBlurResponse?: (questionId: number) => void;
  disabled?: boolean;
}

// One page of answerable questions.
const QuizQuestionsPage: React.FunctionComponent<QuizQuestionsPageProps> = ({
  quizQuestions,
  page,
  title,
  headingRef,
  responsesByQuestionId,
  onChangeResponse,
  onBlurResponse,
  disabled,
}) => {
  const renderQuestionContainer = (
    question: QuizQuestionSummary,
    indexOnPage: number
  ) => {
    const questionHeadingRef =
      title === undefined && indexOnPage === 0 ? headingRef : undefined;
    const questionLabel =
      quizQuestions.length > 1
        ? `Question ${
            quizQuestions.findIndex(q => q.id === question.id) + 1
          } of ${quizQuestions.length}`
        : undefined;
    const response = responsesByQuestionId[question.id];
    switch (question.type) {
      case 'MultipleChoiceQuestion':
        return (
          <MultiChoiceQuestionContainer
            key={question.id}
            headingRef={questionHeadingRef}
            question={question}
            questionLabel={questionLabel}
            selectedChoiceId={
              (response &&
                isMultipleChoiceResponse(response) &&
                response.responseData.selectedChoiceId) ||
              null
            }
            onSelectChoice={choiceId =>
              onChangeResponse(question.id, {
                questionType: 'MultipleChoiceQuestion',
                responseData: {selectedChoiceId: choiceId},
              })
            }
            disabled={disabled}
          />
        );
      case 'FreeResponseQuestion':
        return (
          <FreeResponseQuestionContainer
            key={question.id}
            headingRef={questionHeadingRef}
            question={question}
            questionLabel={questionLabel}
            answerText={
              (response &&
                isFreeResponseResponse(response) &&
                response.responseData.answerText) ||
              ''
            }
            onChangeAnswerText={answerText =>
              onChangeResponse(question.id, {
                questionType: 'FreeResponseQuestion',
                responseData: {answerText},
              })
            }
            onBlur={() => onBlurResponse?.(question.id)}
            disabled={disabled}
          />
        );
      case 'MultipleSelectQuestion': {
        const selectedChoiceIds =
          (response &&
            isMultipleSelectResponse(response) &&
            response.responseData.selectedChoiceIds) ||
          [];
        return (
          <MultipleSelectQuestionContainer
            key={question.id}
            headingRef={questionHeadingRef}
            question={question}
            questionLabel={questionLabel}
            selectedChoiceIds={selectedChoiceIds}
            onToggleChoice={choiceId =>
              onChangeResponse(question.id, {
                questionType: 'MultipleSelectQuestion',
                responseData: {
                  selectedChoiceIds: selectedChoiceIds.includes(choiceId)
                    ? selectedChoiceIds.filter(id => id !== choiceId)
                    : [...selectedChoiceIds, choiceId],
                },
              })
            }
            disabled={disabled}
          />
        );
      }
      case 'MatchQuestion':
        return (
          <MatchQuestionContainer
            key={question.id}
            headingRef={questionHeadingRef}
            question={question}
            questionLabel={questionLabel}
            pairs={
              (response &&
                isMatchResponse(response) &&
                response.responseData.pairs) ||
              []
            }
            onChangePairs={pairs =>
              onChangeResponse(question.id, {
                questionType: 'MatchQuestion',
                responseData: {pairs},
              })
            }
            disabled={disabled}
          />
        );
      default: {
        // A new question type fails to compile here until it gets a case.
        const unhandledType: never = question.type;
        return unhandledType;
      }
    }
  };

  return (
    <>
      {title !== undefined && (
        <AttemptCard title={title} headingRef={headingRef} />
      )}
      {quizQuestions
        .filter(question => question.page === page)
        .map(renderQuestionContainer)}
    </>
  );
};

export default QuizQuestionsPage;
