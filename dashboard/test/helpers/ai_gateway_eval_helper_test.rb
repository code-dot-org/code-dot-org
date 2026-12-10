require 'test_helper'

class AiGatewayEvalHelperTest < ActiveSupport::TestCase
  CLIENT_KEY = OpenSSL::PKey::RSA.new(2048)
  OTHER_KEY = OpenSSL::PKey::RSA.new(2048)

  def proof(key: CLIENT_KEY, iss: 'phoenix', aud: 'dashboard-ai-eval-proxy', exp: Time.now.to_i + 60)
    JWT.encode({iss: iss, aud: aud, exp: exp}, key, 'RS256')
  end

  def public_pem
    CLIENT_KEY.public_key.to_pem
  end

  test 'accepts a proof signed by the client key' do
    payload, = AiGatewayEvalHelper.verify_proof!(proof, public_pem)
    assert_equal 'phoenix', payload['iss']
  end

  test 'rejects a proof signed by another key' do
    assert_raises(JWT::DecodeError) {AiGatewayEvalHelper.verify_proof!(proof(key: OTHER_KEY), public_pem)}
  end

  test 'rejects an expired proof' do
    assert_raises(JWT::DecodeError) {AiGatewayEvalHelper.verify_proof!(proof(exp: Time.now.to_i - 1), public_pem)}
  end

  test 'rejects a proof issued for another audience or by another issuer' do
    assert_raises(JWT::DecodeError) {AiGatewayEvalHelper.verify_proof!(proof(aud: 'elsewhere'), public_pem)}
    assert_raises(JWT::DecodeError) {AiGatewayEvalHelper.verify_proof!(proof(iss: 'someone'), public_pem)}
  end

  test 'rejects a missing proof' do
    assert_raises(JWT::DecodeError) {AiGatewayEvalHelper.verify_proof!(nil, public_pem)}
  end

  test 'mints a gateway token with the eval identity under the given kid' do
    now = Time.at(1_800_000_000)
    token = AiGatewayEvalHelper.mint_gateway_token(private_key: CLIENT_KEY, kid: 'eval-test', hostname: 'studio.code.org', lifetime_seconds: 60, now: now)
    claims, header = JWT.decode(token, CLIENT_KEY.public_key, true, algorithm: 'RS256')

    assert_equal 'eval-test', header['kid']
    assert_equal 'eval', claims['aichat_client_type']
    assert_equal 'disabled', claims['turnstile_enforcement_mode']
    assert_equal 'studio.code.org', claims['hostname']
    assert_equal now.to_i + 60, claims['expiration_time']
    assert_equal now.to_i - 5, claims['issued_at_time']
  end

  test 'mints a different token id each time' do
    ids = Array.new(2) do
      token = AiGatewayEvalHelper.mint_gateway_token(private_key: CLIENT_KEY, kid: 'k', hostname: 'h', lifetime_seconds: 60)
      JWT.decode(token, CLIENT_KEY.public_key, true, algorithm: 'RS256').first['token_id']
    end
    refute_equal ids[0], ids[1]
  end

  test 'parses the model and method from the path segment' do
    assert_equal({model: 'gemini-2.5-flash', stream: false}, AiGatewayEvalHelper.parse_model_action('gemini-2.5-flash:generateContent'))
    assert_equal({model: 'gemini-2.5-flash', stream: true}, AiGatewayEvalHelper.parse_model_action('gemini-2.5-flash:streamGenerateContent'))
    assert_raises(AiGatewayEvalHelper::UnsupportedRequest) {AiGatewayEvalHelper.parse_model_action('gemini-2.5-flash:countTokens')}
  end

  test 'translates a Gemini request into a gateway payload' do
    request = {
      'systemInstruction' => {'parts' => [{'text' => 'Be a tutor. '}, {'text' => 'Be brief.'}]},
      'contents' => [
        {'role' => 'user', 'parts' => [{'text' => 'hi'}]},
        {'role' => 'model', 'parts' => [{'text' => 'hello'}]},
        {'role' => 'user', 'parts' => [{'text' => 'help'}]},
      ],
      'generationConfig' => {'temperature' => 0.5, 'maxOutputTokens' => 200},
    }

    expected = {
      model: 'gemini-2.5-flash',
      token: 'tok',
      messages: [
        {role: 'user', content: 'hi'},
        {role: 'assistant', content: 'hello'},
        {role: 'user', content: 'help'},
      ],
      system: 'Be a tutor. Be brief.',
      temperature: 0.5,
      maxTokens: 200,
    }
    assert_equal expected, AiGatewayEvalHelper.gateway_payload(request, model: 'gemini-2.5-flash', token: 'tok')
  end

  test 'omits system, temperature and maxTokens when the request has none' do
    payload = AiGatewayEvalHelper.gateway_payload({'contents' => [{'role' => 'user', 'parts' => [{'text' => 'hi'}]}]}, model: 'm', token: 't')
    assert_equal [:model, :token, :messages], payload.keys
  end

  test 'refuses request features it cannot translate' do
    text = {'contents' => [{'role' => 'user', 'parts' => [{'text' => 'hi'}]}]}
    [
      text.merge('generationConfig' => {'responseMimeType' => 'application/json'}),
      text.merge('tools' => [{}]),
      {'contents' => [{'role' => 'user', 'parts' => [{'inlineData' => {}}]}]},
    ].each do |request|
      assert_raises(AiGatewayEvalHelper::UnsupportedRequest) {AiGatewayEvalHelper.gateway_payload(request, model: 'm', token: 't')}
    end
  end

  test 'translates a gateway response into a Gemini response' do
    response = {'text' => 'What have you tried?', 'finishReason' => 'stop', 'usage' => {'inputTokens' => 10, 'outputTokens' => 5, 'totalTokens' => 15}}

    expected = {
      candidates: [{content: {role: 'model', parts: [{text: 'What have you tried?'}]}, finishReason: 'STOP', index: 0}],
      usageMetadata: {promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15},
      modelVersion: 'gemini-2.5-flash',
    }
    assert_equal expected, AiGatewayEvalHelper.gemini_response(response, model: 'gemini-2.5-flash')
  end

  test 'maps finish reasons and tolerates missing usage' do
    assert_equal 'MAX_TOKENS', AiGatewayEvalHelper.gemini_response({'finishReason' => 'length'}, model: 'm')[:candidates][0][:finishReason]
    assert_equal 'OTHER', AiGatewayEvalHelper.gemini_response({'finishReason' => 'tool-calls'}, model: 'm')[:candidates][0][:finishReason]
    assert_equal({}, AiGatewayEvalHelper.gemini_response({'finishReason' => 'stop'}, model: 'm')[:usageMetadata])
  end

  test 'frames a streamed reply as one server-sent event' do
    event = AiGatewayEvalHelper.server_sent_event({candidates: []})
    assert_equal "data: {\"candidates\":[]}\r\n\r\n", event
  end
end
