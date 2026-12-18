require 'test_helper'

class AdaptivePromptsControllerTest < ActionController::TestCase
  setup do
    @student = create(:student)
    @params = {key: 'step-instructions', levelId: '7'}
    Rails.stubs(:cache).returns(ActiveSupport::Cache::MemoryStore.new)
  end

  def allow_adaptive_ai(allowed)
    User.any_instance.stubs(:can_access_aichat_chat_completion?).
      with(SharedConstants::AI_CHAT_CLIENT_TYPES[:ADAPTIVE], 7).
      returns(allowed)
  end

  def langfuse_returns(prompt: 'Write for {{step_title}}.', version: 3)
    {status: :ok, json: {'prompt' => prompt, 'version' => version}}
  end

  test 'rejects a signed-out request' do
    LangfuseHelper.expects(:fetch_adaptive_prompt).never

    get :show, params: @params, format: :json

    assert_response :unauthorized
  end

  test 'refuses a user who cannot use adaptive AI' do
    sign_in(@student)
    allow_adaptive_ai(false)
    LangfuseHelper.expects(:fetch_adaptive_prompt).never

    get :show, params: @params

    assert_response :forbidden
  end

  test 'serves only allowlisted prompts' do
    sign_in(@student)
    LangfuseHelper.expects(:fetch_adaptive_prompt).never

    get :show, params: @params.merge(key: 'other')

    assert_response :not_found
  end

  test 'serves the Langfuse template with its name and version' do
    sign_in(@student)
    allow_adaptive_ai(true)
    LangfuseHelper.expects(:fetch_adaptive_prompt).
      with('adaptive/step-instructions', label: 'staging', timeout: 3).
      returns(langfuse_returns)

    get :show, params: @params

    assert_response :success
    assert_equal(
      {'prompt' => 'Write for {{step_title}}.', 'name' => 'adaptive/step-instructions', 'version' => 3},
      JSON.parse(response.body)
    )
  end

  test 'serves the project-generation template' do
    sign_in(@student)
    allow_adaptive_ai(true)
    LangfuseHelper.expects(:fetch_adaptive_prompt).
      with('adaptive/project-generation', label: 'staging', timeout: 3).
      returns(langfuse_returns(prompt: 'Build {{step_prompt}}.', version: 1))

    get :show, params: @params.merge(key: 'project-generation')

    assert_response :success
    assert_equal 'adaptive/project-generation', JSON.parse(response.body)['name']
  end

  test 'reads the production label in production, development in development, and staging elsewhere' do
    {production: 'production', development: 'development', test: 'staging', levelbuilder: 'staging', staging: 'staging'}.each do |env, label|
      CDO.stubs(:rack_env?).with {|asked| asked != env}.returns(false)
      CDO.stubs(:rack_env?).with(env).returns(true)

      assert_equal label, @controller.send(:langfuse_label), "expected #{env} to read #{label}"
    end
  end

  test 'answers no content when Langfuse fails, is down, or has a chat prompt' do
    sign_in(@student)
    allow_adaptive_ai(true)

    [
      {status: 404, json: {error: 'not found'}},
      langfuse_returns(prompt: [{'role' => 'user', 'content' => 'x'}]),
    ].each do |result|
      Rails.cache.clear
      LangfuseHelper.stubs(:fetch_adaptive_prompt).returns(result)
      get :show, params: @params
      assert_response :no_content
    end

    Rails.cache.clear
    LangfuseHelper.stubs(:fetch_adaptive_prompt).raises(Net::ReadTimeout)
    get :show, params: @params
    assert_response :no_content
  end

  test 'holds a template for an hour' do
    sign_in(@student)
    allow_adaptive_ai(true)
    LangfuseHelper.expects(:fetch_adaptive_prompt).twice.returns(langfuse_returns)

    get :show, params: @params
    travel 59.minutes do
      get :show, params: @params
      assert_response :success
    end
    travel 61.minutes do
      get :show, params: @params
      assert_response :success
    end
  end

  test 'holds a miss for a minute' do
    sign_in(@student)
    allow_adaptive_ai(true)
    LangfuseHelper.expects(:fetch_adaptive_prompt).twice.returns({status: 500, json: {error: 'down'}})

    get :show, params: @params
    travel 30.seconds do
      get :show, params: @params
      assert_response :no_content
    end
    travel 2.minutes do
      get :show, params: @params
      assert_response :no_content
    end
  end
end
