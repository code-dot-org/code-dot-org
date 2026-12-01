# Shared by QuizQuestionResponsesController#create and QuizAttemptsController#update.
module QuizResponseGrading
  extend ActiveSupport::Concern

  # submitted_responses (question id => response data) wins over autosaved ones.
  # No-op once submitted.
  private def finalize_attempt!(attempt, submitted_responses = {})
    # Same row lock as QuizQuestionResponsesController#create.
    attempt.with_lock do
      if attempt.submitted_at.nil?
        in_quiz_question_ids = attempt.level&.question_ids || []
        stored_responses_by_question_id = attempt.quiz_question_responses.
          where(quiz_question_id: in_quiz_question_ids).
          index_by(&:quiz_question_id)

        # Regrades every response, not just missing ones.
        QuizQuestion.where(id: in_quiz_question_ids).find_each do |question|
          submitted = submitted_responses[question.id.to_s]
          response_data = (submitted.is_a?(Hash) ? submitted : nil) ||
            stored_responses_by_question_id[question.id]&.response_data || {}
          grade_and_save_response!(attempt, question, response_data)
        end

        auto_graded = attempt.quiz_question_responses.
          where(grading_status: 'auto_graded', quiz_question_id: in_quiz_question_ids)
        attempt.update!(
          submitted_at: Time.now,
          score: auto_graded.sum(:score),
          max_score: auto_graded.sum(:max_score)
        )
      end
    end
    attempt
  end

  private def grade_and_save_response!(attempt, question, response_data)
    if question.auto_gradable?
      grade = question.grade(response_data)
      grading_status = 'auto_graded'
    else
      grade = {score: nil, max_score: nil}
      grading_status = 'ungraded'
    end

    response = QuizQuestionResponse.find_or_initialize_by(quiz_attempt: attempt, quiz_question: question)
    response.update!(
      response_data: response_data,
      score: grade[:score],
      max_score: grade[:max_score],
      grading_status: grading_status
    )
    response
  end
end
