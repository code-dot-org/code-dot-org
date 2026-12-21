require 'test_helper'

class ArizeHelperTest < ActiveSupport::TestCase
  setup do
    CDO.stubs(:arize_api_key).returns('ak-test')
    CDO.stubs(:arize_space_id).returns('space-1')
    Rails.cache.clear
  end

  def stub_list(prompts, code: 200)
    HTTParty.expects(:get).with(
      'https://api.arize.com/v2/prompts',
      headers: {'Authorization' => 'Bearer ak-test'},
      query: {space_id: 'space-1', name: 'ai-tutor-persona', limit: 100},
      timeout: 5,
    ).returns(stub(code: code, body: {prompts: prompts}.to_json))
  end

  def stub_get(body, code: 200, label: 'production')
    HTTParty.expects(:get).with(
      'https://api.arize.com/v2/prompts/prompt-1',
      headers: {'Authorization' => 'Bearer ak-test'},
      query: {label: label},
      timeout: 5,
    ).returns(stub(code: code, body: body.to_json))
  end

  test 'returns the first message of the labeled version' do
    stub_list([{id: 'other', name: 'ai-tutor-persona-old'}, {id: 'prompt-1', name: 'ai-tutor-persona'}])
    stub_get({id: 'prompt-1', version: {id: 'version-9', messages: [{role: 'SYSTEM', content: 'You are a tutor.'}]}})

    result = ArizeHelper.fetch_prompt('ai-tutor-persona')

    assert_equal :ok, result[:status]
    assert_equal({prompt: 'You are a tutor.', version: 'version-9'}, result[:json])
  end

  test 'serves a repeat request from the cache' do
    Rails.stubs(:cache).returns(ActiveSupport::Cache::MemoryStore.new)
    stub_list([{id: 'prompt-1', name: 'ai-tutor-persona'}])
    stub_get({version: {id: 'v', messages: [{content: 'x'}]}})

    first = ArizeHelper.fetch_prompt('ai-tutor-persona')
    second = ArizeHelper.fetch_prompt('ai-tutor-persona')

    assert_equal first, second
  end

  test 'passes the requested label through' do
    stub_list([{id: 'prompt-1', name: 'ai-tutor-persona'}])
    stub_get({version: {id: 'v', messages: [{content: 'x'}]}}, label: 'staging')

    assert_equal :ok, ArizeHelper.fetch_prompt('ai-tutor-persona', label: 'staging')[:status]
  end

  test 'returns 404 when no prompt has exactly that name' do
    stub_list([{id: 'other', name: 'ai-tutor-persona-old'}])

    assert_equal 404, ArizeHelper.fetch_prompt('ai-tutor-persona')[:status]
  end

  test 'passes an Arize error status through' do
    stub_list([{id: 'prompt-1', name: 'ai-tutor-persona'}])
    stub_get({error: 'no such label'}, code: 404)

    assert_equal 404, ArizeHelper.fetch_prompt('ai-tutor-persona')[:status]
  end

  test 'returns 503 without calling Arize when unconfigured' do
    CDO.stubs(:arize_space_id).returns(nil)
    HTTParty.expects(:get).never

    assert_equal 503, ArizeHelper.fetch_prompt('ai-tutor-persona')[:status]
  end
end
