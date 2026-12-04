# Builds the OpenAI request pieces for evaluating a student's challenge
# response against its challenge's rubric: the chat messages (system prompt
# from the challenge question and rubric, user message from the student's
# text, transcript, and whiteboard images) and the structured-output schema
# the model must answer in. When the response has a whiteboard image, the
# same call also asks for alt text describing it.
#
# A rubric is a single criterion, stored on Challenge#rubric as a list of
# integer levels:
#   [{"level" => 0, "description" => ...}, ...]
module ChallengeEvaluationPromptHelper
  # The full messages array for the chat completions API: a system message
  # describing the evaluator role, challenge, and rubric, then a user message
  # carrying the student's work.
  def self.messages(challenge_response)
    [
      {role: 'system', content: system_prompt(challenge_response.challenge, describe_image: describe_image?(challenge_response))},
      {role: 'user', content: user_content(challenge_response)},
    ]
  end

  # Whether to ask for alt text: evaluation runs only once every asset is
  # uploaded, so a whiteboard image asset means the model will see the image.
  def self.describe_image?(challenge_response)
    challenge_response.challenge_response_assets.any?(&:asset_whiteboard_image?)
  end

  def self.system_prompt(challenge, describe_image: false)
    prompt = <<~PROMPT
      You are an experienced K-12 computer science teacher evaluating a student's response to a challenge question. The student may have answered in writing, by speaking (you will receive a transcript), by drawing on a whiteboard (you will receive images), or a combination of these.

      Evaluate the response against the rubric below. Choose the level that best matches the student's work, and explain your reasoning with specific evidence from the response. Judge only what the student actually communicated; do not give credit for ideas that are not present. Use language appropriate for a teacher reviewing the evaluation.

      Separately, write feedback addressed directly to the student: first describe what they did well, then what they could do to improve, grounded in the rubric. This feedback goes to the student, so never mention scores, levels, grades, or the rubric itself in it, and use encouraging language a K-12 student can understand.

      Challenge question:
      #{challenge.question}

      Rubric:
      #{rubric_text(challenge.rubric)}

      The challenge question and rubric may name a way to respond, such as a voice recording or typed text. Treat that as describing what the student must communicate, not how. A student may answer in writing, by speaking, or on the whiteboard, whichever is more accessible to them. If the rubric asks for a voice recording and the student wrote the same content instead, or the other way around, grade it exactly as if they had used the named way. Never choose a lower level because of how the student responded, including under a rubric clause such as "the voice recording is missing."
    PROMPT
    return prompt unless describe_image
    prompt + image_alt_text_prompt(challenge)
  end

  # Alt text is shown to classmates browsing the gallery with a screen
  # reader, so it describes the drawing and never judges it.
  def self.image_alt_text_prompt(challenge)
    prompt = <<~PROMPT

      Finally, write alt text for the student's whiteboard drawing, for a classmate who uses a screen reader and is browsing a gallery of student work. In one to three plain sentences, describe what the drawing shows: its shapes, arrows, and how the parts connect, and quote any words or numbers written in it. Describe only what is visible; do not judge its quality or correctness, do not mention scores, levels, or the rubric, and do not begin with "Image of" or "Drawing of." Never include names or other personal information, even if they appear in the drawing.
    PROMPT
    if challenge.whiteboard_starter_image_alt_text.present?
      prompt += <<~PROMPT

        The student drew over a starter image provided with the challenge, described as: #{challenge.whiteboard_starter_image_alt_text}
        Mention the starter image briefly and focus the alt text on what the student added.
      PROMPT
    end
    prompt
  end

  # The user-turn content array: labeled text parts for the student's written
  # response and transcript, plus one image part per uploaded whiteboard
  # image. Video and audio assets are omitted; the transcript stands in for
  # them.
  def self.user_content(challenge_response)
    content = []
    if challenge_response.student_text.present?
      content << {type: 'text', text: "Student's written response:\n#{challenge_response.student_text}"}
    end
    if challenge_response.transcript.present?
      content << {type: 'text', text: "Transcript of the student's spoken response:\n#{challenge_response.transcript}"}
    end
    challenge_response.challenge_response_assets.select(&:asset_whiteboard_image?).each do |asset|
      next unless asset.uploaded?
      bytes = asset.download_bytes
      # Whiteboard images are always PNG (enforced at upload time).
      data_uri = "data:image/png;base64,#{Base64.strict_encode64(bytes)}"
      content << {type: 'image_url', image_url: {url: data_uri}}
    end
    content
  end

  # The response_format param forcing the model to return one evaluation
  # against the rubric. The rubric's integer levels are baked into the
  # schema as an enum so the model cannot invent a level.
  def self.response_format(challenge, describe_image: false)
    levels = (challenge.rubric || []).map {|entry| entry['level']}
    raise ArgumentError, "challenge #{challenge.id} has no rubric levels" if levels.empty?
    properties = {
      level: {type: 'integer', enum: levels},
      reasoning: {type: 'string'},
      evidence: {type: 'string'},
      student_feedback: {type: 'string'},
    }
    properties[:image_alt_text] = {type: 'string'} if describe_image
    {
      type: 'json_schema',
      json_schema: {
        name: 'challenge_evaluation',
        strict: true,
        schema: {
          type: 'object',
          properties: properties,
          required: properties.keys.map(&:to_s),
          additionalProperties: false,
        },
      },
    }
  end

  # Renders the rubric's levels as a list.
  def self.rubric_text(rubric)
    (rubric || []).map do |entry|
      "- Level #{entry['level']}: #{entry['description']}"
    end.join("\n")
  end
end
