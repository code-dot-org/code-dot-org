require 'test_helper'

class AdaptiveTracesControllerTest < ActionController::TestCase
  setup do
    @student = create(:student)
    @params = {
      traceId: 'ab' * 16,
      traceName: 'adaptive-instructions',
      levelId: 7,
      model: 'gemini-2.5-flash',
      prompt: 'Write instructions.',
      output: {instructions: 'Do this.'},
      outcome: 'success',
      usage: {input: 10, output: 2, total: 12},
      startedAt: 1_767_225_600_000,
      endedAt: 1_767_225_602_000,
      metadata: {pathwayId: 'p', stepId: 's', inputsHash: 'h', promptVersion: 'v1', workAt: 't', instructionsTraceId: 'i', replies: 5, nested: {no: 1}, secret: 'nope'},
    }
  end

  def allow_adaptive_ai(allowed)
    User.any_instance.stubs(:can_access_aichat_chat_completion?).
      with(SharedConstants::AI_CHAT_CLIENT_TYPES[:ADAPTIVE], 7).
      returns(allowed)
  end

  def capture_trace(**overrides)
    captured = nil
    LangfuseHelper.expects(:trace_adaptive_generation).with do |opts|
      captured = opts
      true
    end
    post :create, params: @params.merge(overrides), as: :json
    captured
  end

  test 'rejects a signed-out request' do
    LangfuseHelper.expects(:trace_adaptive_generation).never

    post :create, params: @params, as: :json

    assert_response :unauthorized
  end

  test 'refuses a user who cannot use adaptive AI' do
    sign_in(@student)
    allow_adaptive_ai(false)
    LangfuseHelper.expects(:trace_adaptive_generation).never
    Cdo::Metrics.expects(:push).with do |namespace, metrics|
      namespace == SharedConstants::AICHAT_METRICS_NAMESPACE &&
        metrics.length == 1 &&
        metrics.first[:metric_name] == 'AdaptiveTraces.Forbidden' &&
        metrics.first[:dimensions].include?({name: 'UserType', value: 'student'})
    end

    post :create, params: @params, as: :json

    assert_response :forbidden
  end

  test 'relays a successful generation under the signed-in user' do
    sign_in(@student)
    allow_adaptive_ai(true)

    opts = capture_trace

    assert_response :success
    assert_equal 'ab' * 16, JSON.parse(response.body)['traceId']
    assert_equal 'ab' * 16, opts[:trace_id]
    assert_equal 'adaptive-instructions', opts[:trace_name]
    assert_equal @student.id, opts[:user_id]
    assert_equal 'gemini-2.5-flash', opts[:model]
    assert_equal 'Write instructions.', opts[:input]
    assert_equal({'instructions' => 'Do this.'}, opts[:output])
    assert_equal 'success', opts[:outcome]
    assert_nil opts[:error_message]
    assert_equal({input: 10, output: 2, total: 12}, opts[:usage])
    assert_equal Time.utc(2026, 1, 1, 0, 0, 0), opts[:start_time]
    assert_equal Time.utc(2026, 1, 1, 0, 0, 2), opts[:end_time]
  end

  test 'relays every kind of shell generation' do
    sign_in(@student)
    allow_adaptive_ai(true)

    AdaptiveTracesController::TRACE_NAMES.each do |trace_name|
      opts = capture_trace(traceName: trace_name)
      assert_response :success
      assert_equal trace_name, opts[:trace_name]
    end
  end

  test 'keeps only allowlisted scalar metadata, snake cased, plus the level' do
    sign_in(@student)
    allow_adaptive_ai(true)

    opts = capture_trace

    assert_equal({pathway_id: 'p', step_id: 's', inputs_hash: 'h', prompt_version: 'v1', work_at: 't', instructions_trace_id: 'i', replies: 5, level_id: 7}, opts[:metadata])
  end

  test 'links the generation to the Langfuse prompt version it compiled' do
    sign_in(@student)
    allow_adaptive_ai(true)

    opts = capture_trace(langfusePrompt: {name: 'adaptive/step-instructions', version: 4})

    assert_equal 'adaptive/step-instructions', opts[:prompt_name]
    assert_equal 4, opts[:prompt_version]
  end

  test 'links a project build to the project-generation prompt' do
    sign_in(@student)
    allow_adaptive_ai(true)

    opts = capture_trace(traceName: 'adaptive-project', langfusePrompt: {name: 'adaptive/project-generation', version: 1})

    assert_equal 'adaptive/project-generation', opts[:prompt_name]
    assert_equal 1, opts[:prompt_version]
  end

  test 'drops a Langfuse prompt it does not serve or a malformed version' do
    sign_in(@student)
    allow_adaptive_ai(true)

    [
      {name: 'other/prompt', version: 4},
      {name: 'adaptive/step-instructions', version: 0},
      {name: 'adaptive/step-instructions', version: '4'},
      'adaptive/step-instructions',
    ].each do |langfuse_prompt|
      opts = capture_trace(langfusePrompt: langfuse_prompt)
      assert_response :success
      assert_nil opts[:prompt_name], "expected #{langfuse_prompt.inspect} to be dropped"
      assert_nil opts[:prompt_version]
    end
    assert_nil capture_trace[:prompt_name]
  end

  test 'groups traces into a session per student, unit and level' do
    sign_in(@student)
    allow_adaptive_ai(true)

    opts = capture_trace(metadata: @params[:metadata].merge(scriptId: 3))

    assert_equal "adaptive-3-7-#{@student.id}", opts[:session_id]
  end

  test 'leaves the session unset without a script id' do
    sign_in(@student)
    allow_adaptive_ai(true)

    opts = capture_trace

    assert_nil opts[:session_id]
  end

  test 'relays a failed generation with its message and no output' do
    sign_in(@student)
    allow_adaptive_ai(true)

    opts = capture_trace(outcome: 'error', output: nil, usage: nil, errorMessage: 'timed out after 30000ms')

    assert_equal 'error', opts[:outcome]
    assert_nil opts[:output]
    assert_nil opts[:usage]
    assert_equal 'timed out after 30000ms', opts[:error_message]
  end

  test 'cuts an oversized prompt rather than refusing it' do
    sign_in(@student)
    allow_adaptive_ai(true)

    opts = capture_trace(prompt: 'x' * (AdaptiveTracesController::MAX_TEXT_LENGTH + 10))

    assert_response :success
    assert opts[:input].end_with?('[truncated]')
    assert opts[:input].length < AdaptiveTracesController::MAX_TEXT_LENGTH + 20
  end

  test 'rejects a malformed trace id, name, outcome or timestamp' do
    sign_in(@student)
    allow_adaptive_ai(true)
    LangfuseHelper.expects(:trace_adaptive_generation).never

    {traceId: 'nope', traceName: 'other', outcome: 'maybe', startedAt: 'yesterday'}.each do |key, value|
      post :create, params: @params.merge(key => value), as: :json
      assert_response :bad_request, "expected #{key}=#{value} to be rejected"
    end
  end
end
