# Gemini-compatible endpoint for a prompt-evaluation tool. The caller is a
# server, not a signed-in user; it authenticates with a signed proof instead of
# a session. Responds 404 unless the eval keys are configured.
class AiEvalProxyController < ApplicationController
  skip_before_action :verify_authenticity_token

  GATEWAY_TIMEOUT_SECONDS = 120

  # POST /ai_eval_proxy/v1beta/models/:model_action
  def generate
    return head :not_found unless configured?

    AiGatewayEvalHelper.verify_proof!(request.headers['x-goog-api-key'], CDO.ai_eval_proxy_client_public_key)
    model_action = AiGatewayEvalHelper.parse_model_action(params[:model_action])
    token = AiGatewayEvalHelper.mint_gateway_token(
      private_key: OpenSSL::PKey::RSA.new(CDO.ai_gateway_eval_jwt_auth_key, CDO.ai_gateway_eval_jwt_auth_key_passphrase),
      kid: "eval-#{CDO.rack_env}",
      hostname: CDO.dashboard_hostname,
      lifetime_seconds: SharedConstants::AI_GATEWAY_ACCESS_TOKEN_LIFETIME_SECONDS,
    )
    payload = AiGatewayEvalHelper.gateway_payload(JSON.parse(request.raw_post), model: model_action[:model], token: token)

    gateway_response = HTTParty.post(
      CDO.ai_gateway_url,
      body: payload.to_json,
      headers: {
        'Content-Type' => 'application/json',
        'X-AI-Gateway-Schema-Version' => AiGatewayEvalHelper::GATEWAY_SCHEMA_VERSION,
      },
      timeout: GATEWAY_TIMEOUT_SECONDS,
    )
    return render_error(gateway_response.code, "gateway: #{gateway_response.body.to_s.truncate(500)}") unless gateway_response.code == 200

    body = AiGatewayEvalHelper.gemini_response(JSON.parse(gateway_response.body), model: model_action[:model])
    if model_action[:stream]
      render plain: AiGatewayEvalHelper.server_sent_event(body), content_type: 'text/event-stream'
    else
      render json: body
    end
  rescue JWT::DecodeError
    render_error(401, 'proof rejected')
  rescue AiGatewayEvalHelper::UnsupportedRequest, JSON::ParserError => exception
    render_error(400, exception.message)
  end

  private def configured?
    CDO.ai_eval_proxy_client_public_key.present? && CDO.ai_gateway_eval_jwt_auth_key.present?
  end

  private def render_error(status, message)
    render status: status, json: AiGatewayEvalHelper.gemini_error(status, message)
  end
end
