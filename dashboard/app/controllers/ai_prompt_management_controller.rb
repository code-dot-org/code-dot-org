require 'json'

class AiPromptManagementController < ApplicationController
  include LangfuseHelper

  def get_prompt
    prompt_name = prompt_params[:name]
    response = LangfuseHelper.fetch_tutor_prompt(prompt_name)
    return render(status: response[:status], json: response[:json])
  end

  def get_arize_prompt
    prompt_name = prompt_params[:name]
    label = prompt_params[:label].presence || "production"
    response = ArizeHelper.fetch_prompt(prompt_name, label: label)
    render(status: response[:status], json: response[:json])
  end

  private def prompt_params
    params.permit(:name, :label)
  end
end
