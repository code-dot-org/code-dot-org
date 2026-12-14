class QuizAttemptsController < ApplicationController
  include QuizResponseGrading

  before_action :authenticate_user!

  # GET /quiz_attempts?levelId=&unitId=&userId=
  #
  # Read-only check for an existing attempt.
  def index
    viewed_user = current_user
    if params[:userId].present?
      viewed_user = User.find(params[:userId])
      authorize! :view_quiz_attempts, viewed_user
    end
    attempt = latest_attempt(params[:levelId], params[:unitId], viewed_user)
    if attempt && viewed_user.id != current_user.id
      # Any authorized viewer of someone else's attempt (e.g. a teacher of a student)
      # always sees correctness.
      render json: quiz_attempt_json(
        attempt,
        show_correctness: true,
        # Only a verified instructor also sees the correct answer and its explanation.
        reveal_answer_explanation: can?(:reveal_quiz_attempt_answers, :quiz_attempt)
      )
    elsif attempt&.level&.lesson_lock_readonly_for?(current_user, attempt.unit_id)
      # The teacher has released the lesson read-only ("Show answers").
      render json: quiz_attempt_json(attempt, show_correctness: true, reveal_answer_explanation: true)
    else
      render json: attempt && quiz_attempt_json(attempt)
    end
  rescue ActiveRecord::RecordNotFound
    render json: nil
  end

  # Starts, resumes, or retakes this user's attempt at a quiz level within a
  # unit, depending on the latest existing attempt (if any).
  def create
    # Uniqueness is (user, level, unit, attempt_number).
    level = Quiz.find(params[:levelId])
    unit = Unit.find(params[:unitId])
    raise ActiveRecord::RecordNotFound unless level.script_levels.exists?(script_id: unit.id)
    return render_locked if level.lesson_lock_closed_attempts_for?(current_user, unit.id)

    # Unique index is the integrity guarantee; retry so a concurrent create
    # resumes the "winner"'s row instead of 400ing.
    attempt = nil
    created = false
    Retryable.retryable on: [Mysql2::Error, ActiveRecord::RecordNotUnique], matching: /Duplicate entry/ do
      latest = latest_attempt(level.id, unit.id)
      if latest.nil? || latest.retakeable?
        attempt = QuizAttempt.create!(
          user: current_user,
          level: level,
          unit: unit,
          attempt_number: (latest&.attempt_number || 0) + 1,
          started_at: Time.now
        )
        created = true
      else
        attempt = latest
        created = false
      end
    end

    render status: created ? :created : :ok, json: quiz_attempt_json(attempt)
  rescue StandardError => exception
    render status: :bad_request, json: {error: exception.message}
  end

  # P0: finalizes the attempt - one submit for the whole quiz, not per
  # question. score/max_score only sum auto-graded responses.
  def update
    attempt = QuizAttempt.find(params[:id])
    raise ActiveRecord::RecordNotFound unless attempt.user_id == current_user.id
    return render_locked if attempt.level&.lesson_lock_closed_attempts_for?(current_user, attempt.unit_id)

    # The client's current answer for each question it's answered - this
    # wins over what was autosaved.
    submitted_responses = params[:responses].is_a?(ActionController::Parameters) ? params[:responses].permit!.to_h : {}

    # Locks the same quiz_attempts row QuizQuestionResponsesController#create locks.
    attempt.with_lock do
      if attempt.submitted_at.nil?
        # Only questions on this quiz count.
        in_quiz_question_ids = attempt.level&.question_ids || []
        stored_responses_by_question_id = attempt.quiz_question_responses.
          where(quiz_question_id: in_quiz_question_ids).
          index_by(&:quiz_question_id)

        # Re-save every response, not just missing ones - submit is the
        # authoritative grade regardless of any earlier per-question write.
        QuizQuestion.where(id: in_quiz_question_ids).find_each do |question|
          submitted = submitted_responses[question.id.to_s]
          # Non-Hash data is ignored, as in QuizQuestionResponsesController#create.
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

    render status: :ok, json: quiz_attempt_json(attempt)
  rescue StandardError => exception
    render status: :bad_request, json: {error: exception.message}
  end

  private def render_locked
    render status: :forbidden, json: {error: 'lesson is locked'}
  end

  private def latest_attempt(level_id, unit_id, user = current_user)
    QuizAttempt.where(user: user, level_id: level_id, unit_id: unit_id).
      order(attempt_number: :desc).first
  end

  # Defaults are the quiz's own settings (self-view). #index overrides both
  # when viewing someone else's attempt.
  private def quiz_attempt_json(
    attempt,
    show_correctness: attempt.level&.show_correctness?,
    reveal_answer_explanation: attempt.level&.reveal_answer_explanation?
  )
    {
      id: attempt.id,
      attemptNumber: attempt.attempt_number,
      submittedAt: attempt.submitted_at,
      # nil when hidden (or the quiz is deleted) - matches question_results.
      score: show_correctness ? attempt.score : nil,
      maxScore: show_correctness ? attempt.max_score : nil,
      # nil when the quiz has no time limit - see QuizAttempt#expires_at.
      expiresAt: attempt.expires_at,
      # Whether POSTing to #create again would start a new attempt rather
      # than just returning this one.
      canRetake: attempt.retakeable?,
      # nil unless this attempt is submitted.
      questionResults: attempt.question_results(
        show_correctness: show_correctness,
        reveal_answer_explanation: reveal_answer_explanation
      )&.map do |result|
        {
          quizQuestionId: result[:quiz_question_id],
          questionType: result[:quiz_question_type],
          # Its shape depends on questionType.
          responseData: result[:response_data],
          answered: result[:answered],
          correct: result[:correct],
          explanation: result[:explanation],
          # Its fields depend on questionType.
          **result[:answer_key]
        }
      end,
      # nil once submitted - use questionResults instead.
      questionResultsInProgress: attempt.question_results_in_progress&.map do |question_result|
        {
          quizQuestionId: question_result[:quiz_question_id],
          questionType: question_result[:quiz_question_type],
          responseData: question_result[:response_data]
        }
      end
    }
  end
end
