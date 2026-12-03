module ArizeHelper
  API_BASE_URL = "https://api.arize.com".freeze

  # Prompt names are immutable in Arize AX, so a name never maps to a new ID.
  PROMPT_ID_CACHE_TTL = 1.day

  # Arize allows 100 requests per minute per endpoint, so templates cannot be fetched per page load.
  # A moved label takes up to this long to reach students.
  PROMPT_CACHE_TTL = 5.minutes

  # A student's page load waits on this request when the cache is cold.
  REQUEST_TIMEOUT_SECONDS = 5

  # Fetches the text of the prompt version a label points to.
  # Returns {status:, json: {prompt:, version:}} or {status:, json: {error:}}.
  def self.fetch_prompt(prompt_name, label: "production")
    unless CDO.arize_api_key.present? && CDO.arize_space_id.present?
      return {status: 503, json: {error: "Arize API key or space ID not configured"}}
    end

    cache_key = "arize_prompt/#{CDO.arize_space_id}/#{prompt_name}/#{label}"
    cached = Rails.cache.read(cache_key)
    return {status: :ok, json: cached} if cached

    prompt_id = find_prompt_id(prompt_name)
    return {status: 404, json: {error: "Arize prompt not found: #{prompt_name}"}} unless prompt_id

    response = get("/v2/prompts/#{ERB::Util.url_encode(prompt_id)}", label: label)
    unless response.code == 200
      Rails.logger.warn("ArizeHelper.fetch_prompt failed for #{prompt_name}: #{response.code} #{response.body}")
      return {status: response.code, json: {error: response.body}}
    end

    version = JSON.parse(response.body)["version"]
    # A prompt version is a list of chat messages; each template is stored as one message.
    json = {prompt: version["messages"].first["content"], version: version["id"]}
    Rails.cache.write(cache_key, json, expires_in: PROMPT_CACHE_TTL)
    {status: :ok, json: json}
  rescue => exception
    Rails.logger.error("ArizeHelper.fetch_prompt error: #{exception.message}")
    {status: 500, json: {error: exception.message}}
  end

  # The API addresses prompts by ID only; the list endpoint's name filter is a substring match.
  def self.find_prompt_id(prompt_name)
    Rails.cache.fetch("arize_prompt_id/#{CDO.arize_space_id}/#{prompt_name}", expires_in: PROMPT_ID_CACHE_TTL, skip_nil: true) do
      response = get("/v2/prompts", space_id: CDO.arize_space_id, name: prompt_name, limit: 100)
      raise "Arize list prompts failed: #{response.code} #{response.body}" unless response.code == 200
      JSON.parse(response.body)["prompts"].find {|prompt| prompt["name"] == prompt_name}&.fetch("id")
    end
  end

  def self.get(path, query)
    HTTParty.get(
      "#{API_BASE_URL}#{path}",
      headers: {"Authorization" => "Bearer #{CDO.arize_api_key}"},
      query: query,
      timeout: REQUEST_TIMEOUT_SECONDS,
    )
  end
end
