class Widget2Controller < ApplicationController
  include Widget2Helper

  before_action :authenticate_user!
  before_action :require_levelbuilder_mode
  authorize_resource class: false

  def index
    @widget2s = get_widget2_ids.map do |widget2_id|
      {
        id: widget2_id,
        url: get_widget2_edit_url(widget2_id)
      }
    end

    view_options(full_width: true, responsive_content: true)
  end

  # GET /widget2/:widget2_id/edit
  # Web Lab 2's levelbuilder editor, opened on the widget2's files. The host
  # level only supplies the page: Save writes to the widget2, and an id with
  # no files yet opens on the level's own start sources.
  def edit
    widget2_id = params[:widget2_id]
    check_widget2_id!(widget2_id)
    @level = Level.find_by_name!(WIDGET2_HOST_LEVEL_NAME)
    @game = @level.game
    level_view_options(
      @level.id,
      edit_blocks: WIDGET2_SOURCES_TYPE,
      widget2_id: widget2_id,
      skip_instructions_popup: true
    )
    # The same page chrome LevelsController#show gives the level.
    view_options(
      full_width: true,
      no_footer: @game.no_footer?,
      small_footer: @game.uses_small_footer? || @level.enable_scrolling?,
      has_i18n: @game.has_i18n?
    )
    render 'levels/show'
  rescue ArgumentError => exception
    redirect_to '/widget2', flash: {alert: exception.message}
  end

  def update_code
    set_widget2_sources(params[:widget2_id], params[:start_sources])
    render json: {}
  rescue ArgumentError => exception
    render json: {error: exception.message}, status: :bad_request
  end

  def new
    redirect_to get_widget2_edit_url(params[:id])
  rescue ArgumentError => exception
    redirect_to '/widget2', flash: {alert: exception.message}
  end
end
