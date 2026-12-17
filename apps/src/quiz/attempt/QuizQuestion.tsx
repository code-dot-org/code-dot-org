import React from 'react';

import {QuizQuestionSummary} from '../types';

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

interface QuizQuestionProps {
  question: QuizQuestionSummary;
  questionLabel?: string;
  headingRef?: React.Ref<HTMLHeadingElement>;
  // Undefined until the student answers.
  response: QuizQuestionResponse | undefined;
  // Called with the student's whole answer to the question.
  onChange: (response: QuizQuestionResponse) => void;
  onBlur?: () => void;
  disabled?: boolean;
}

// One question of any type, for a student to answer.
const QuizQuestion: React.FunctionComponent<QuizQuestionProps> = ({
  question,
  questionLabel,
  headingRef,
  response,
  onChange,
  onBlur,
  disabled,
}) => {
  switch (question.type) {
    case 'MultipleChoiceQuestion':
      return (
        <MultiChoiceQuestionContainer
          headingRef={headingRef}
          question={question}
          questionLabel={questionLabel}
          selectedChoiceId={
            (response &&
              isMultipleChoiceResponse(response) &&
              response.responseData.selectedChoiceId) ||
            null
          }
          onSelectChoice={choiceId =>
            onChange({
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
          headingRef={headingRef}
          question={question}
          questionLabel={questionLabel}
          answerText={
            (response &&
              isFreeResponseResponse(response) &&
              response.responseData.answerText) ||
            ''
          }
          onChangeAnswerText={answerText =>
            onChange({
              questionType: 'FreeResponseQuestion',
              responseData: {answerText},
            })
          }
          onBlur={onBlur}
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
          headingRef={headingRef}
          question={question}
          questionLabel={questionLabel}
          selectedChoiceIds={selectedChoiceIds}
          onToggleChoice={choiceId =>
            onChange({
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
          headingRef={headingRef}
          question={question}
          questionLabel={questionLabel}
          pairs={
            (response &&
              isMatchResponse(response) &&
              response.responseData.pairs) ||
            []
          }
          onChangePairs={pairs =>
            onChange({questionType: 'MatchQuestion', responseData: {pairs}})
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

export default QuizQuestion;
