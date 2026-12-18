require 'json'

class AiPromptManagementController < ApplicationController
  include LangfuseHelper

  def get_prompt
    prompt_name = prompt_params[:name]
    response = LangfuseHelper.fetch_tutor_prompt(prompt_name)
    return render(status: response[:status], json: response[:json])
  end

  def get_phoenix_prompt
    prompt_name = prompt_params[:name]
    tag = prompt_params[:tag].presence || "production"
    response = PhoenixHelper.fetch_prompt(prompt_name, tag: tag)
    render(status: response[:status], json: response[:json])
  end

  private def prompt_params
    params.permit(:name, :tag)
  end
end
