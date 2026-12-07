require 'test_helper'

class MatchTest < ActiveSupport::TestCase
  setup do
    @levels = [
      create(:match),
      create(:multi),
      create(
        :evaluation_multi,
        properties: {
          questions: [{text: 'question text'}],
          answers: [{text: 'answer1', weight: 2}, {text: 'answer2', weight: 0}],
        }
      ),
    ]
    @levels.each {|level| level.update!(properties: level.properties.merge('teacher_markdown' => 'The answer is answer1.'))}
  end

  test "summarize_for_lab2_properties withholds answers and teacher markdown when answers are not visible" do
    Policies::InlineAnswer.stubs(:visible_for_script_level?).returns(false)

    @levels.each do |level|
      properties = level.summarize_for_lab2_properties(nil, nil, nil)
      refute properties.key?('answers'), level.type
      refute properties.key?('teacherMarkdown'), level.type
      assert_equal level.questions.map {|q| q['text']}, properties['questions'].map {|q| q['text']}, level.type
    end
  end

  test "summarize_for_lab2_properties keeps answers and teacher markdown when answers are visible" do
    Policies::InlineAnswer.stubs(:visible_for_script_level?).returns(true)

    @levels.each do |level|
      properties = level.summarize_for_lab2_properties(nil, nil, nil)
      assert_equal level.answers, properties['answers'], level.type
      assert_equal 'The answer is answer1.', properties['teacherMarkdown'], level.type
    end
  end

  test "summarize_for_lab2_properties does not change the level's stored properties" do
    Policies::InlineAnswer.stubs(:visible_for_script_level?).returns(false)

    @levels.each do |level|
      level.summarize_for_lab2_properties(nil, nil, nil)
      assert level.properties.key?('answers'), level.type
      assert level.properties.key?('teacher_markdown'), level.type
    end
  end
end
