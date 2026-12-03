# Serves the adaptive shell's prompt templates from Langfuse. The browser
# compiles them and calls the model itself; on a 204 it uses its own copy.
class AdaptivePromptsController < ApplicationController
  before_action :authenticate_user!

  # The keys the browser may ask for, and the Langfuse prompts they name.
  PROMPTS = {
    'step-instructions' => 'adaptive/step-instructions',
  }.freeze
  HIT_TTL = 60.minutes
  # Spares Langfuse a request per page load while it is down or the prompt
  # does not exist yet.
  MISS_TTL = 1.minute
  LANGFUSE_TIMEOUT_SECONDS = 3
  MISS = {}.freeze

  # GET /adaptive/prompts/:key?levelId=
  def show
    name = PROMPTS[params[:key]]
    return head :not_found unless name

    level_id = Integer(params[:levelId], exception: false)
    client_type = SharedConstants::AI_CHAT_CLIENT_TYPES[:ADAPTIVE]
    return head :forbidden unless current_user.can_access_aichat_chat_completion?(client_type, level_id)

    template = cached_template(name)
    return head :no_content if template.empty?
    render json: template
  end

  private def cached_template(name)
    label = langfuse_label
    Rails.cache.fetch("adaptive_prompt/#{name}/#{label}", expires_in: HIT_TTL) do |_key, options|
      template = fetch_template(name, label)
      options.expires_in = MISS_TTL unless template
      template || MISS
    end
  end

  private def fetch_template(name, label)
    response = LangfuseHelper.fetch_adaptive_prompt(name, label: label, timeout: LANGFUSE_TIMEOUT_SECONDS)
    unless response[:status] == :ok
      Rails.logger.warn("AdaptivePromptsController: Langfuse returned #{response[:status]} for #{name}")
      return nil
    end
    prompt, version = response[:json].values_at('prompt', 'version')
    # A chat prompt's text is an array of messages; only text prompts compile.
    return nil unless prompt.is_a?(String) && version.is_a?(Integer)
    {prompt: prompt, name: name, version: version}
  rescue => exception
    Rails.logger.warn("AdaptivePromptsController: fetching #{name} failed: #{exception.message}")
    nil
  end

  private def langfuse_label
    return 'production' if CDO.rack_env?(:production)
    return 'development' if CDO.rack_env?(:development)
    'staging'
  end
end
