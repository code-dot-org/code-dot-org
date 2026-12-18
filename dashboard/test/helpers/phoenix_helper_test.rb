require 'test_helper'

class PhoenixHelperTest < ActiveSupport::TestCase
  setup do
    CDO.stubs(:phoenix_url).returns('http://phoenix.test')
  end

  def stub_phoenix(body, code: 200, name: 'pythonlab-ai-tutor', tag: 'production')
    HTTParty.expects(:get).with("http://phoenix.test/v1/prompts/#{name}/tags/#{tag}", timeout: 5).
      returns(stub(code: code, body: body.to_json))
  end

  test 'returns the messages of the tagged version' do
    stub_phoenix(
      {
        data: {
          id: 'version-2',
          template: {
            messages: [
              {role: 'system', content: 'You are a tutor.'},
              {role: 'system', content: [{type: 'text', text: 'Here is the code: '}, {type: 'text', text: '{{sourceCode}}'}]},
            ]
          }
        }
      }
    )

    result = PhoenixHelper.fetch_prompt('pythonlab-ai-tutor')

    assert_equal :ok, result[:status]
    assert_equal 'version-2', result[:json][:version]
    assert_equal(
      [{role: 'system', content: 'You are a tutor.'}, {role: 'system', content: 'Here is the code: {{sourceCode}}'}],
      result[:json][:messages]
    )
  end

  test 'asks for the requested tag' do
    stub_phoenix({data: {id: 'v', template: {messages: []}}}, tag: 'staging')

    assert_equal :ok, PhoenixHelper.fetch_prompt('pythonlab-ai-tutor', tag: 'staging')[:status]
  end

  test 'passes a Phoenix error status through' do
    stub_phoenix({detail: 'not found'}, code: 404)

    assert_equal 404, PhoenixHelper.fetch_prompt('pythonlab-ai-tutor')[:status]
  end

  test 'returns 500 when Phoenix cannot be reached' do
    HTTParty.expects(:get).raises(Errno::ECONNREFUSED)

    assert_equal 500, PhoenixHelper.fetch_prompt('pythonlab-ai-tutor')[:status]
  end

  test 'returns 503 without calling Phoenix when no URL is configured' do
    CDO.stubs(:phoenix_url).returns(nil)
    HTTParty.expects(:get).never

    assert_equal 503, PhoenixHelper.fetch_prompt('pythonlab-ai-tutor')[:status]
  end
end
