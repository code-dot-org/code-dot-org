require 'cgi'

module ArizeHelper
  ARIZE_API_BASE_URL = "https://api.arize.com".freeze

  # Fetches a prompt template by name from Arize AX.
  # Returns {status:, json: {prompt:, version:}} or {status:, json: {error:}}.
  def self.fetch_prompt(prompt_name, tag: "production")
    return {status: 503, json: {error: "Arize API key not configured"}} unless CDO.arize_api_key.present?

    response = HTTParty.get(
      "#{ARIZE_API_BASE_URL}/v2/prompts/#{CGI.escape(prompt_name)}/tags/#{CGI.escape(tag)}",
      headers: {
        "Content-Type" => "application/json",
        "Authorization" => "Bearer #{CDO.arize_api_key}",
      },
    )

    if response.code == 200
      body = JSON.parse(response.body)
      # NOTE: verify exact response field paths against Arize AX API if this returns nil.
      # Candidates: data.version.template, data.template, data.content
      template_text = body.dig("data", "version", "template") ||
        body.dig("data", "template") ||
        body.dig("template")
      version = body.dig("data", "version", "id") || body.dig("data", "id")
      {status: :ok, json: {prompt: template_text, version: version}}
    else
      Rails.logger.warn("ArizeHelper.fetch_prompt failed for #{prompt_name}: #{response.code} #{response.body}")
      {status: response.code, json: {error: response.body}}
    end
  rescue => e
    Rails.logger.error("ArizeHelper.fetch_prompt error: #{e.message}")
    {status: 500, json: {error: e.message}}
  end
end
