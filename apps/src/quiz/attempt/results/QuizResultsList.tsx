import React from 'react';

import {QuizQuestionSummary} from '../../types';
import {groupByPage} from '../../utils';
import PageDivider from '../PageDivider';
import {QuizQuestionResult} from '../types';

import QuestionResultCard from './QuestionResultCard';

interface QuizResultsListProps {
  quizQuestions: QuizQuestionSummary[];
  // A question with no result here is left out.
  results: QuizQuestionResult[];
  isSubmitted: boolean;
  showCorrectness: boolean;
  revealAnswerExplanation: boolean;
  isViewingStudent: boolean;
}

// Every question with its response, all pages at once.
const QuizResultsList: React.FunctionComponent<QuizResultsListProps> = ({
  quizQuestions,
  results,
  isSubmitted,
  showCorrectness,
  revealAnswerExplanation,
  isViewingStudent,
}) => {
  let questionNumber = 0;
  const pages = groupByPage(quizQuestions).map(({page, questions}) => {
    const firstQuestionNumber = questionNumber + 1;
    questionNumber += questions.length;
    return {
      page,
      questions,
      firstQuestionNumber,
      lastQuestionNumber: questionNumber,
    };
  });

  return (
    <>
      {pages.map(
        (
          {page, questions, firstQuestionNumber, lastQuestionNumber},
          pageIndex
        ) => (
          <React.Fragment key={page}>
            {pages.length > 1 && (
              <PageDivider
                pageNumber={pageIndex + 1}
                totalPages={pages.length}
                firstQuestionNumber={firstQuestionNumber}
                lastQuestionNumber={lastQuestionNumber}
              />
            )}
            {questions.map((question, indexInPage) => {
              const result = results.find(
                r => r.quizQuestionId === question.id
              );
              return (
                result && (
                  <QuestionResultCard
                    key={question.id}
                    question={question}
                    questionLabel={
                      quizQuestions.length > 1
                        ? `Question ${firstQuestionNumber + indexInPage} of ${
                            quizQuestions.length
                          }`
                        : undefined
                    }
                    result={result}
                    revealAnswerExplanation={revealAnswerExplanation}
                    isSubmitted={isSubmitted}
                    showCorrectness={showCorrectness}
                    isViewingStudent={isViewingStudent}
                  />
                )
              );
            })}
          </React.Fragment>
        )
      )}
    </>
  );
};

export default QuizResultsList;
