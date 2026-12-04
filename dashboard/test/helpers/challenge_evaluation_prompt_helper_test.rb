require 'test_helper'

class ChallengeEvaluationPromptHelperTest < ActiveSupport::TestCase
  let(:challenge) {create(:challenge)}
  let(:challenge_response) do
    create(:challenge_response, challenge:, student_text: 'It equals 4', transcript: 'I counted on my fingers')
  end

  # 1x1 transparent PNG.
  PNG_BYTES = Base64.decode64(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
  ).freeze

  describe '.system_prompt' do
    it 'includes the challenge question and every rubric level' do
      prompt = ChallengeEvaluationPromptHelper.system_prompt(challenge)

      _(prompt).must_include challenge.question
      _(prompt).must_include 'Level 0: No answer is present'
      _(prompt).must_include 'Level 2: Answer is correct'
      _(prompt).must_include 'Level 3: Answer is correct and the reasoning is clearly explained'
    end

    it 'instructs the model to write score-free feedback for the student' do
      prompt = ChallengeEvaluationPromptHelper.system_prompt(challenge)

      _(prompt).must_include 'addressed directly to the student'
      _(prompt).must_include 'never mention scores, levels, grades, or the rubric'
    end

    it 'instructs the model to grade every response modality equally, after the rubric' do
      prompt = ChallengeEvaluationPromptHelper.system_prompt(challenge)

      _(prompt).must_include 'Never choose a lower level because of how the student responded'
      _(prompt).must_include 'the voice recording is missing'
      # Placed after the rubric so it reads as an override of the rubric's own wording.
      _(prompt.index('Never choose a lower level')).must_be :>, prompt.index('Level 3:')
    end

    it 'asks for alt text only when describing an image' do
      _(ChallengeEvaluationPromptHelper.system_prompt(challenge)).wont_include 'alt text'

      prompt = ChallengeEvaluationPromptHelper.system_prompt(challenge, describe_image: true)
      _(prompt).must_include "write alt text for the student's whiteboard drawing"
      _(prompt).must_include 'do not judge its quality or correctness'
      _(prompt).wont_include 'starter image'
    end

    it "gives the model the starter image's alt text" do
      challenge.update_columns(
        whiteboard_starter_image_key: 'starter',
        whiteboard_starter_image_alt_text: 'A flowchart with three empty boxes'
      )

      prompt = ChallengeEvaluationPromptHelper.system_prompt(challenge, describe_image: true)

      _(prompt).must_include 'described as: A flowchart with three empty boxes'
    end
  end

  describe '.describe_image?' do
    it 'is true when the response has a whiteboard image' do
      create(:challenge_response_asset, challenge_response:)

      _(ChallengeEvaluationPromptHelper.describe_image?(challenge_response)).must_equal true
    end

    it 'is false for a response with no whiteboard image' do
      create(:challenge_response_asset, challenge_response:, asset_type: 'video')

      _(ChallengeEvaluationPromptHelper.describe_image?(challenge_response)).must_equal false
    end
  end

  describe '.user_content' do
    it 'includes labeled text parts for student_text and transcript' do
      content = ChallengeEvaluationPromptHelper.user_content(challenge_response)

      texts = content.select {|part| part[:type] == 'text'}.pluck(:text)
      _(texts.length).must_equal 2
      _(texts.first).must_include 'It equals 4'
      _(texts.last).must_include 'I counted on my fingers'
    end

    it 'omits blank text parts' do
      challenge_response.update!(student_text: nil, transcript: nil)

      _(ChallengeEvaluationPromptHelper.user_content(challenge_response)).must_be_empty
    end

    it 'embeds uploaded whiteboard images as base64 data URIs' do
      create(:challenge_response_asset, challenge_response:)
      ChallengeResponseAsset.any_instance.stubs(:uploaded?).returns(true)
      ChallengeResponseAsset.any_instance.stubs(:download_bytes).returns(PNG_BYTES)

      content = ChallengeEvaluationPromptHelper.user_content(challenge_response)

      images = content.select {|part| part[:type] == 'image_url'}
      _(images.length).must_equal 1
      _(images.first[:image_url][:url]).must_equal(
        "data:image/png;base64,#{Base64.strict_encode64(PNG_BYTES)}"
      )
    end

    it 'skips video assets and whiteboard assets with no uploaded bytes' do
      create(:challenge_response_asset, challenge_response:, asset_type: 'video')
      create(:challenge_response_asset, challenge_response:)
      ChallengeResponseAsset.any_instance.stubs(:uploaded?).returns(false)

      content = ChallengeEvaluationPromptHelper.user_content(challenge_response)

      _(content.select {|part| part[:type] == 'image_url'}).must_be_empty
    end
  end

  describe '.response_format' do
    it 'bakes the rubric levels into the schema as an integer enum' do
      format = ChallengeEvaluationPromptHelper.response_format(challenge)

      _(format[:type]).must_equal 'json_schema'
      level_schema = format.dig(:json_schema, :schema, :properties, :level)
      _(level_schema[:type]).must_equal 'integer'
      _(level_schema[:enum]).must_equal [0, 1, 2, 3]
    end

    it 'requires the evaluation and student_feedback fields' do
      schema = ChallengeEvaluationPromptHelper.response_format(challenge).dig(:json_schema, :schema)

      _(schema[:properties]).must_include :student_feedback
      _(schema[:required]).must_equal %w[level reasoning evidence student_feedback]
    end

    it 'requires image_alt_text when describing an image' do
      schema = ChallengeEvaluationPromptHelper.response_format(challenge, describe_image: true).dig(:json_schema, :schema)

      _(schema[:properties][:image_alt_text]).must_equal({type: 'string'})
      _(schema[:required]).must_equal %w[level reasoning evidence student_feedback image_alt_text]
    end

    it 'raises when the challenge has no rubric levels' do
      challenge.update_column(:rubric, nil)

      _ {ChallengeEvaluationPromptHelper.response_format(challenge)}.must_raise ArgumentError
    end
  end
end
