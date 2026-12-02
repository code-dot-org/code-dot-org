require 'cgi'

module ArizeHelper
  PHOENIX_BASE_URL = "https://app.phoenix.arize.com".freeze

  # Fetches a prompt template by name from Arize Phoenix.
  # Returns {status:, json: {prompt:, version:}} or {status:, json: {error:}}.
  def self.fetch_prompt(prompt_name, tag: "production")
    return {status: 503, json: {error: "Arize Phoenix API key not configured"}} unless CDO.arize_phoenix_api_key.present?

    response = HTTParty.get(
      "#{PHOENIX_BASE_URL}/v1/prompts/#{CGI.escape(prompt_name)}/latest",
      headers: {
        "Content-Type" => "application/json",
        "Authorization" => "Bearer #{CDO.arize_phoenix_api_key}",
      },
      query: tag.present? ? {tag: tag} : {},
    )

    if response.code == 200
      body = JSON.parse(response.body)
      # Phoenix returns the template under data.template_text (Mustache string)
      # and the version identifier under data.id
      template_text = body.dig("data", "template_text")
      version = body.dig("data", "id")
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
