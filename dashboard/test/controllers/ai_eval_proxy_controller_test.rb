require 'test_helper'

class AiEvalProxyControllerTest < ActionController::TestCase
  CLIENT_KEY = OpenSSL::PKey::RSA.new(2048)
  SIGNING_KEY = OpenSSL::PKey::RSA.new(2048)
  GEMINI_REQUEST = {
    systemInstruction: {parts: [{text: 'Be a tutor.'}]},
    contents: [{role: 'user', parts: [{text: 'help'}]}],
    generationConfig: {temperature: 0.5},
  }.freeze

  setup do
    CDO.stubs(:ai_eval_proxy_client_public_key).returns(CLIENT_KEY.public_key.to_pem)
    CDO.stubs(:ai_gateway_eval_jwt_auth_key).returns(SIGNING_KEY.to_pem)
    CDO.stubs(:ai_gateway_eval_jwt_auth_key_passphrase).returns(nil)
    CDO.stubs(:ai_gateway_url).returns('https://gateway.test')
  end

  def proof(key: CLIENT_KEY)
    JWT.encode({iss: 'phoenix', aud: 'dashboard-ai-eval-proxy', exp: Time.now.to_i + 60}, key, 'RS256')
  end

  def call(model_action: 'gemini-2.5-flash:generateContent', key: proof)
    request.headers['x-goog-api-key'] = key if key
    post :generate, params: {model_action: model_action}, body: GEMINI_REQUEST.to_json, as: :json
  end

  def stub_gateway(code: 200, body: {text: 'What have you tried?', finishReason: 'stop', usage: {inputTokens: 10, outputTokens: 5, totalTokens: 15}})
    captured = {}
    HTTParty.expects(:post).with do |url, options|
      captured[:url] = url
      captured[:payload] = JSON.parse(options[:body])
      captured[:headers] = options[:headers]
      true
    end.returns(stub(code: code, body: body.to_json))
    captured
  end

  test 'forwards a translated request with a fresh eval token and returns a Gemini response' do
    captured = stub_gateway

    call

    assert_response :success
    assert_equal 'https://gateway.test', captured[:url]
    assert_equal '2', captured[:headers]['X-AI-Gateway-Schema-Version']
    assert_equal 'gemini-2.5-flash', captured[:payload]['model']
    assert_equal 'Be a tutor.', captured[:payload]['system']
    assert_equal [{'role' => 'user', 'content' => 'help'}], captured[:payload]['messages']
    assert_equal 0.5, captured[:payload]['temperature']

    claims, header = JWT.decode(captured[:payload]['token'], SIGNING_KEY.public_key, true, algorithm: 'RS256')
    assert_equal "eval-#{CDO.rack_env}", header['kid']
    assert_equal 'eval', claims['aichat_client_type']
    assert_operator claims['expiration_time'] - Time.now.to_i, :<=, SharedConstants::AI_GATEWAY_ACCESS_TOKEN_LIFETIME_SECONDS

    assert_equal 'What have you tried?', response.parsed_body.dig('candidates', 0, 'content', 'parts', 0, 'text')
    assert_equal 'STOP', response.parsed_body.dig('candidates', 0, 'finishReason')
  end

  test 'answers a streaming call with one server-sent event' do
    stub_gateway

    call(model_action: 'gemini-2.5-flash:streamGenerateContent')

    assert_response :success
    assert_equal 'text/event-stream', response.media_type
    assert response.body.start_with?('data: {')
    assert response.body.end_with?("\r\n\r\n")
  end

  test 'rejects a missing proof and a proof signed by another key without calling the gateway' do
    HTTParty.expects(:post).never

    call(key: nil)
    assert_response :unauthorized

    call(key: proof(key: OpenSSL::PKey::RSA.new(2048)))
    assert_response :unauthorized
  end

  test 'rejects an unsupported method' do
    HTTParty.expects(:post).never

    call(model_action: 'gemini-2.5-flash:countTokens')

    assert_response :bad_request
  end

  test 'passes a gateway failure status through' do
    stub_gateway(code: 429, body: {error: 'rate limited'})

    call

    assert_response :too_many_requests
    assert_includes response.parsed_body.dig('error', 'message'), 'rate limited'
  end

  test 'is not found when the eval keys are not configured' do
    CDO.stubs(:ai_gateway_eval_jwt_auth_key).returns(nil)
    HTTParty.expects(:post).never

    call

    assert_response :not_found
  end
end
