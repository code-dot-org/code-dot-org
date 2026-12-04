require 'test_helper'

class MatchTest < ActiveSupport::TestCase
  setup do
    @level = create(:multi)
  end

  test "summarize_for_lab2_properties hides the correct flag when answers are not visible" do
    Policies::InlineAnswer.stubs(:visible_for_script_level?).returns(false)

    answers = @level.summarize_for_lab2_properties(nil, nil, nil)['answers']
    assert_equal([false, false, false, false], answers.map {|a| a['correct']})
    # The option text is untouched; only the correct flag is withheld.
    assert_equal(%w(answer1 answer2 answer3 answer4), answers.map {|a| a['text']})
  end

  test "summarize_for_lab2_properties keeps the correct flag when answers are visible" do
    Policies::InlineAnswer.stubs(:visible_for_script_level?).returns(true)

    answers = @level.summarize_for_lab2_properties(nil, nil, nil)['answers']
    assert_equal([true, false, false, false], answers.map {|a| a['correct']})
  end

  test "summarize_for_lab2_properties does not mutate the level's stored properties" do
    Policies::InlineAnswer.stubs(:visible_for_script_level?).returns(false)

    @level.summarize_for_lab2_properties(nil, nil, nil)
    assert_equal(true, @level.properties['answers'].first['correct'])
  end
end
