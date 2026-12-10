require 'json'
require 'jwt'
require 'openssl'
require 'securerandom'

# Lets a prompt-evaluation tool that speaks the Gemini REST API reach models
# through the AI gateway. The tool can only send a fixed credential, so it
# presents a long-lived signed proof; this module checks the proof, mints the
# short-lived token the gateway requires, and translates between the Gemini
# wire format and the gateway's.
module AiGatewayEvalHelper
  PROOF_ISSUER = 'phoenix'.freeze
  PROOF_AUDIENCE = 'dashboard-ai-eval-proxy'.freeze
  CLIENT_TYPE = 'eval'.freeze
  GATEWAY_SCHEMA_VERSION = '2'.freeze

  # Maps the gateway's finish reasons onto Gemini's. Anything else becomes OTHER.
  FINISH_REASONS = {
    'stop' => 'STOP',
    'length' => 'MAX_TOKENS',
    'content-filter' => 'SAFETY',
  }.freeze

  class UnsupportedRequest < StandardError; end

  # Raises JWT::DecodeError unless the proof was signed by the eval tool's key,
  # is unexpired, and was issued for this endpoint.
  def self.verify_proof!(proof, public_key_pem)
    JWT.decode(
      proof.to_s,
      OpenSSL::PKey::RSA.new(public_key_pem),
      true,
      algorithm: 'RS256',
      iss: PROOF_ISSUER,
      verify_iss: true,
      aud: PROOF_AUDIENCE,
      verify_aud: true,
    )
  end

  # The claim names match AiGatewayAuthController, which the gateway already reads.
  def self.mint_gateway_token(private_key:, kid:, hostname:, lifetime_seconds:, now: Time.now)
    claims = {
      issued_at_time: now.to_i - 5,
      expiration_time: now.to_i + lifetime_seconds,
      token_id: SecureRandom.uuid,
      hostname: hostname,
      aichat_client_type: CLIENT_TYPE,
      turnstile_enforcement_mode: 'disabled',
    }
    JWT.encode(claims, private_key, 'RS256', {kid: kid})
  end

  # Splits the last path segment of a Gemini call, e.g.
  # "gemini-2.5-flash:streamGenerateContent", into model and method.
  def self.parse_model_action(model_action)
    model, method = model_action.to_s.split(':', 2)
    unless %w[generateContent streamGenerateContent].include?(method)
      raise UnsupportedRequest, "unsupported method: #{method.inspect}"
    end
    {model: model, stream: method == 'streamGenerateContent'}
  end

  def self.gateway_payload(gemini_request, model:, token:)
    config = gemini_request['generationConfig'] || {}
    unsupported = config.keys - %w[temperature maxOutputTokens]
    raise UnsupportedRequest, "unsupported generationConfig: #{unsupported.join(', ')}" if unsupported.any?
    raise UnsupportedRequest, 'tools are not supported' if gemini_request['tools']

    system = text_of(gemini_request['systemInstruction'] || gemini_request['system_instruction'])
    messages = (gemini_request['contents'] || []).map do |content|
      {role: content['role'] == 'model' ? 'assistant' : 'user', content: text_of(content)}
    end

    payload = {model: model, token: token, messages: messages}
    payload[:system] = system unless system.empty?
    payload[:temperature] = config['temperature'] if config.key?('temperature')
    payload[:maxTokens] = config['maxOutputTokens'] if config.key?('maxOutputTokens')
    payload
  end

  def self.gemini_response(gateway_response, model:)
    usage = gateway_response['usage'] || {}
    input_tokens = usage['inputTokens'] || usage['promptTokens']
    output_tokens = usage['outputTokens'] || usage['completionTokens']
    {
      candidates: [
        {
          content: {role: 'model', parts: [{text: gateway_response['text'].to_s}]},
          finishReason: FINISH_REASONS.fetch(gateway_response['finishReason'], 'OTHER'),
          index: 0,
        }
      ],
      usageMetadata: {
        promptTokenCount: input_tokens,
        candidatesTokenCount: output_tokens,
        totalTokenCount: usage['totalTokens'],
      }.compact,
      modelVersion: model,
    }
  end

  # The gateway replies in one piece, so a streamed reply is a single event.
  def self.server_sent_event(gemini_response)
    "data: #{gemini_response.to_json}\r\n\r\n"
  end

  def self.gemini_error(status, message)
    {error: {code: status, message: message, status: Rack::Utils::HTTP_STATUS_CODES[status].to_s.upcase.tr(' ', '_')}}
  end

  def self.text_of(content)
    parts = (content || {})['parts'] || []
    raise UnsupportedRequest, 'only text parts are supported' unless parts.all? {|part| part.keys == ['text']}
    parts.map {|part| part['text']}.join
  end
  private_class_method :text_of
end
