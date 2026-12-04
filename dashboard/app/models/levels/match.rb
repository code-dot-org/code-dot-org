# == Schema Information
#
# Table name: levels
#
#  id                    :integer          not null, primary key
#  game_id               :integer
#  name                  :string(255)      not null
#  created_at            :datetime
#  updated_at            :datetime
#  level_num             :string(255)
#  ideal_level_source_id :bigint           unsigned
#  user_id               :integer
#  properties            :text(4294967295)
#  type                  :string(255)
#  md5                   :string(255)
#  published             :boolean          default(FALSE), not null
#  notes                 :text(65535)
#  audit_log             :text(65535)
#
# Indexes
#
#  index_levels_on_game_id    (game_id)
#  index_levels_on_level_num  (level_num)
#  index_levels_on_name       (name)
#  index_levels_on_type       (type)
#

class Match < DSLDefined
  serialized_attrs %w(
    allow_multiple_attempts
  )

  def dsl_default
    <<~RUBY
      name '#{DEFAULT_LEVEL_NAME}'
      title 'title'
      description 'description here'
      question 'Question'
      answer 'Answer 1'
      allow_multiple_attempts false
    RUBY
  end

  def questions
    properties['questions'] || []
  end

  def answers
    properties['answers'] || []
  end

  # Match is not a lab2 level, but it overrides this to keep the endpoint from
  # sharing properties that are not meant to be shared.
  def summarize_for_lab2_properties(script, script_level = nil, current_user = nil, unit_group_unit: nil)
    properties_camelized = super
    return properties_camelized if Policies::InlineAnswer.visible_for_script_level?(current_user, script_level)

    answers = properties_camelized['answers']
    if answers.is_a?(Array)
      properties_camelized['answers'] = answers.map do |answer|
        answer.is_a?(Hash) ? answer.merge('correct' => false) : answer
      end
    end
    properties_camelized
  end

  def height
    properties['height'] || '40'
  end

  def question
    properties['content1'] || properties['content2'] || properties['content3'] || properties['markdown'] || ''
  end

  def get_question_text
    question
  end

  def question_content_class
    question_content_blank = properties['content1'].blank? &&
      properties['content2'].blank? &&
      properties['content3'].blank? &&
      properties['markdown'].blank?

    return question_content_blank ? nil : "question"
  end

  # Shuffle the answers until they are different from the original answers (if
  # possible), but retain the original indexes for validation.
  def shuffled_answer_indexes
    answer_indexes = (0...answers.size).to_a
    return answer_indexes if answer_indexes.length <= 1 # avoid infinite loop

    shuffled_indexes = answer_indexes.shuffle until shuffled_indexes && shuffled_indexes != answer_indexes
    shuffled_indexes
  end

  def supports_markdown?
    true
  end

  def icon
    'fa-solid fa-list-ul'
  end

  def summarize_for_lesson_show(can_view_teacher_markdown)
    content = [
      localized_property('content1'),
      localized_property('content2'),
      localized_property('content3'),
      localized_property('content4'),
      localized_property('markdown')
    ].compact
    super.merge(
      {
        content: content
      }
    )
  end
end
