# Stand-in for AiEvalProxyController, for running the demo without Rails.
# It serves the same path and calls the same AiGatewayEvalHelper.
require 'json'
require 'net/http'
require 'rack'
require_relative '../dashboard/app/helpers/ai_gateway_eval_helper'

CLIENT_PUBLIC_KEY = File.read(ENV.fetch('EVAL_CLIENT_PUBLIC_KEY'))
SIGNING_KEY = OpenSSL::PKey::RSA.new(File.read(ENV.fetch('EVAL_SIGNING_KEY')))
KID = ENV.fetch('EVAL_KID')
GATEWAY = URI(ENV.fetch('GATEWAY_URL'))
ROUTE = %r{\A/ai_eval_proxy/v1beta/models/([^/]+)\z}

def error(status, message)
  [status, {'content-type' => 'application/json'}, [AiGatewayEvalHelper.gemini_error(status, message).to_json]]
end

run lambda {|env|
  request = Rack::Request.new(env)
  match = ROUTE.match(request.path)
  next error(404, 'not found') unless request.post? && match

  begin
    AiGatewayEvalHelper.verify_proof!(env['HTTP_X_GOOG_API_KEY'], CLIENT_PUBLIC_KEY)
    model_action = AiGatewayEvalHelper.parse_model_action(match[1])
    token = AiGatewayEvalHelper.mint_gateway_token(private_key: SIGNING_KEY, kid: KID, hostname: 'localhost-studio.code.org', lifetime_seconds: 60)
    payload = AiGatewayEvalHelper.gateway_payload(JSON.parse(request.body.read), model: model_action[:model], token: token)
  rescue JWT::DecodeError
    next error(401, 'proof rejected')
  rescue AiGatewayEvalHelper::UnsupportedRequest, JSON::ParserError => exception
    next error(400, exception.message)
  end

  gateway_response = Net::HTTP.post(
    GATEWAY, payload.to_json,
    'Content-Type' => 'application/json', 'X-AI-Gateway-Schema-Version' => AiGatewayEvalHelper::GATEWAY_SCHEMA_VERSION
  )
  next error(gateway_response.code.to_i, "gateway: #{gateway_response.body}") unless gateway_response.code == '200'

  body = AiGatewayEvalHelper.gemini_response(JSON.parse(gateway_response.body), model: model_action[:model])
  if model_action[:stream]
    [200, {'content-type' => 'text/event-stream'}, [AiGatewayEvalHelper.server_sent_event(body)]]
  else
    [200, {'content-type' => 'application/json'}, [body.to_json]]
  end
}
