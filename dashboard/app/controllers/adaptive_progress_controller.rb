# A student's progress through an adaptive pathway in one unit. A non-level
# step keeps its progress in user_adaptive_steps; a level step's progress is
# the UserLevel of its level, which milestones record.
class AdaptiveProgressController < ApplicationController
  before_action :authenticate_user!
  before_action :load_adaptive

  rescue_from ActiveRecord::RecordNotFound do
    head :not_found
  end

  # TestResults.LEVEL_STARTED in apps/src/constants.js.
  LEVEL_STARTED_RESULT = -150

  MAX_JSON_BYTES = 64.kilobytes
  MAX_TEXT_LENGTH = 10_000
  # OTHER_CHOICE_ID in apps/src/adaptive/schema/question.ts.
  OTHER_CHOICE_ID = 'other'
  # REVIEW_DECISIONS in apps/src/adaptive/schema/steps/review.ts.
  REVIEW_DECISIONS = %w[build skip].freeze
  # SkipReason in apps/src/adaptive/progress/model.ts; absent on a check of work.
  SKIP_REASONS = %w[effortDemonstrated limitReached].freeze

  # GET /adaptive_progress?scriptId=&levelId=[&user_id=]
  # With user_id, a teacher reads one of their students' progress; writes are
  # always the caller's own.
  def show
    user = viewed_user
    return head :forbidden unless user
    render json: @level.progress_json(user_id: user.id, script_id: @unit.id)
  end

  # Retrieve metrics about the current user's AI use on the adaptive tutorial.
  # This is used for the wrap up settings.
  # GET /adaptive_progress/ai_metrics?scriptId=&levelId=[&user_id=]
  def ai_metrics
    user = viewed_user
    return head :forbidden unless user
    render json: @level.ai_metrics(user_id: user.id, script_id: @unit.id)
  end

  # PUT /adaptive_progress/steps/:step_id/progress
  def update_progress
    body = request.request_parameters
    step = @level.find_step(params[:step_id])
    return reject_save('unknown_step') unless step

    # Progress on level-backed steps is in UserLevel.
    return reject_save('level_step') if step['kind'] == 'level'

    if body.key?('answers')
      answers = student_responses(step, body['answers'])
      return reject_save('invalid_answers') unless answers
    end

    if body.key?('timeSinceLastSave')
      seconds = time_spent_seconds(body['timeSinceLastSave'])
      return reject_save('invalid_time_spent') unless seconds
    end

    row = step_row(step)
    row.record_progress!(
      started: body['started'] == true,
      completed: body['completed'] == true,
      seconds: seconds,
      answers: answers
    )

    render json: row.progress_json
  end

  # PUT /adaptive_progress/steps/:step_id/generated_instructions
  def update_generated_instructions
    step = @level.find_step(params[:step_id])
    # Only a project step with a prompt generates instructions.
    return reject_save('not_instructions_step') unless step && step['kind'] == 'level' && step['project'] == true && step['instructionsPrompt'].present?

    instructions = request.request_parameters['generatedInstructions']
    return reject_save('invalid_generated_instructions') unless valid_json_value?(instructions)

    row = step_row(step)
    row.update!(generated_instructions: instructions)

    render json: row.step_json
  end

  # PUT /adaptive_progress/steps/:step_id/validation_history
  # Appends one check of a project step's work, or of its chat.
  def update_validation_history
    step = @level.find_step(params[:step_id])
    return reject_save('not_validation_step') unless step && step['kind'] == 'level' && step['project'] == true && step['validation'].is_a?(Hash)

    attempt = validation_attempt(step, request.request_parameters['attempt'])
    return reject_save('invalid_validation_attempt') unless attempt

    row = step_row(step)
    row.record_validation!(attempt)

    render json: row.step_json
  end

  # Grouped by reason: a spike means the client and the content have drifted apart.
  private def reject_save(reason)
    Observability::Errors.report(
      error_class: 'AdaptiveProgressRejected',
      error_message: "Adaptive progress save rejected: #{reason}",
      fingerprint: "AdaptiveProgressRejected:#{reason}",
      context: {reason: reason, step_id: params[:step_id], level_id: @level.id, script_id: @unit.id}
    )
    head :unprocessable_entity
  end

  # The caller, or with user_id, a student of theirs; nil if they teach no such student.
  private def viewed_user
    return current_user if params[:user_id].blank?
    user = User.find_by(id: params[:user_id])
    user if user&.student_of?(current_user)
  end

  private def load_adaptive
    @level = Adaptive.find(params[:levelId])
    @unit = Unit.find(params[:scriptId])
    raise ActiveRecord::RecordNotFound unless @level.script_levels.exists?(script_id: @unit.id)
  end

  private def adaptive_user_level
    UserLevel.find_by(user_id: current_user.id, level_id: @level.id, script_id: @unit.id)
  end

  private def step_row(step)
    user_level = adaptive_user_level || start_adaptive_user_level
    Retryable.retryable on: [Mysql2::Error, ActiveRecord::RecordNotUnique], matching: /Duplicate entry/ do
      UserAdaptiveStep.find_or_create_by!(user_level_id: user_level.id, step_id: step['id'])
    end
  end

  # Through the milestone path, so a racing Start milestone finds the same row.
  private def start_adaptive_user_level
    user_level, _ = User.track_level_progress(
      user_id: current_user.id,
      level_id: @level.id,
      script_id: @unit.id,
      new_result: LEVEL_STARTED_RESULT,
      submitted: false,
      level_source_id: nil,
      locale: I18n.locale
    )
    user_level
  end

  private def valid_json_value?(value)
    (value.is_a?(Hash) || value.is_a?(Array)) && value.to_json.bytesize <= MAX_JSON_BYTES
  end

  private def time_spent_seconds(time_ms)
    return nil unless time_ms.is_a?(Numeric) && time_ms >= 0
    [(time_ms / 1000.0).ceil, ActivitiesController::MAX_INT_TIME_SPENT].min
  end

  # The attempt as stored, dated now, or nil if it does not fit: pass is a
  # boolean, the evidence level is 0 or one the measured skill describes,
  # the reason fits, the trace id, if any, is a short string, and a chat
  # entry names a known skip reason, passes, carries no evidence, and counts
  # its replies.
  private def validation_attempt(step, attempt)
    return nil unless attempt.is_a?(Hash)
    pass = attempt['pass']
    level = attempt['evidenceLevel']
    reason = attempt['reason']
    trace_id = attempt['traceId']
    skip_reason = attempt['skipReason']
    replies = attempt['replies']
    return nil unless [true, false].include?(pass)
    return nil unless level.is_a?(Integer) && level >= 0
    skill_evidence_levels = @level.content&.dig('skills', step.dig('validation', 'measures', 'skillId'), 'evidenceLevels')
    return nil unless skill_evidence_levels.is_a?(Hash) && (level.zero? || skill_evidence_levels.key?(level.to_s))
    return nil unless reason.is_a?(String) && reason.length <= MAX_TEXT_LENGTH
    return nil unless trace_id.nil? || (trace_id.is_a?(String) && trace_id.length <= 255)
    return nil unless skip_reason.nil? || SKIP_REASONS.include?(skip_reason)
    return nil unless replies.nil? || (replies.is_a?(Integer) && replies >= 0)
    return nil if skip_reason && (!pass || !level.zero? || replies.nil?)
    {
      'at' => Time.zone.now.utc.iso8601,
      'pass' => pass,
      'evidenceLevel' => level,
      'reason' => reason,
      'traceId' => trace_id,
      'skipReason' => skip_reason,
      'replies' => replies,
    }.compact
  end

  # The step's question with `question_id`, or nil. A review step's decision
  # is a multiple choice question over its decisions.
  private def step_question(step, question_id)
    if step['kind'] == 'review'
      return nil unless step['questionId'].to_s == question_id
      return {'id' => step['questionId'], 'type' => 'MultipleChoiceQuestion', 'choices' => REVIEW_DECISIONS.map {|id| {'id' => id}}}
    end
    Array(step['questions']).find {|q| q.is_a?(Hash) && q['id'].to_s == question_id}
  end

  # {question id => student responses checked against the content}, or nil if they do not fit.
  private def student_responses(step, answers)
    return nil unless answers.is_a?(Hash) && answers['list'].is_a?(Array)
    question_id = answers['questionId'].to_s
    return nil if question_id.empty?
    question = step_question(step, question_id)
    return nil unless question

    entries = answers['list']
    return nil unless entries.all?(Hash)
    case question['type']
    when 'MultipleChoiceQuestion'
      choice_ids = Array(question['choices']).map {|choice| choice['id']}
      # A question that allows it takes a typed answer under the reserved id, with its text.
      typed = ->(entry) {question['allowOther'] && entry['answerId'] == OTHER_CHOICE_ID && entry['text'].is_a?(String) && entry['text'].length <= MAX_TEXT_LENGTH}
      return nil unless entries.all? {|entry| choice_ids.include?(entry['answerId']) || typed.call(entry)}
      correct_id = question['correctChoiceId']
      list = entries.map do |entry|
        {
          'answerId' => entry['answerId'],
          'text' => (entry['text'] if typed.call(entry)),
          'isCorrect' => correct_id && entry['answerId'] == correct_id,
        }.compact
      end
    when 'freeResponse'
      return nil unless entries.all? {|entry| entry['text'].is_a?(String) && entry['text'].length <= MAX_TEXT_LENGTH}
      list = entries.map {|entry| {'text' => entry['text']}}
    when 'scale'
      return nil unless entries.all? {|entry| scale_value?(question, entry['value'])}
      list = entries.map {|entry| {'value' => entry['value']}}
    else
      return nil
    end
    {question_id => list}
  end

  # Whether the scale offers value: within min..max, a whole number of steps from min.
  private def scale_value?(question, value)
    min = question['min']
    max = question['max']
    step = question['step'] || 1
    return false unless [value, min, max, step].all?(Integer) && step > 0
    value.between?(min, max) && ((value - min) % step).zero?
  end
end
