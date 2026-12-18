module PhoenixHelper
  REQUEST_TIMEOUT_SECONDS = 5

  # Fetches the prompt version a tag points to from the Phoenix at CDO.phoenix_url.
  # Returns {status:, json: {messages:, version:}} or {status:, json: {error:}}.
  def self.fetch_prompt(prompt_name, tag: "production")
    return {status: 503, json: {error: "Phoenix is not configured"}} if CDO.phoenix_url.blank?

    response = HTTParty.get(
      "#{CDO.phoenix_url}/v1/prompts/#{ERB::Util.url_encode(prompt_name)}/tags/#{ERB::Util.url_encode(tag)}",
      timeout: REQUEST_TIMEOUT_SECONDS,
    )
    unless response.code == 200
      Rails.logger.warn("PhoenixHelper.fetch_prompt failed for #{prompt_name}: #{response.code} #{response.body}")
      return {status: response.code, json: {error: response.body}}
    end

    version = JSON.parse(response.body)["data"]
    messages = version.dig("template", "messages").map do |message|
      {role: message["role"], content: text_of(message["content"])}
    end
    {status: :ok, json: {messages: messages, version: version["id"]}}
  rescue => exception
    Rails.logger.error("PhoenixHelper.fetch_prompt error: #{exception.message}")
    {status: 500, json: {error: exception.message}}
  end

  # Phoenix returns a message's content as a string or as a list of typed parts.
  def self.text_of(content)
    return content if content.is_a?(String)
    content.filter_map {|part| part["text"]}.join
  end
end
