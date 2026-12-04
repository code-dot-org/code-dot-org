require "base64"
require "queries/lti"
require "services/lti"
require "policies/lti"
require "clients/lti_advantage_client"
require "clients/lti_logger"
require "cdo/honeybadger"
require 'metrics/events'

class LtiV1Controller < ApplicationController
  # Don't require an authenticity token because LTI Platforms POST to this
  # controller.
  skip_before_action :verify_authenticity_token

  NAMESPACE = 'lti_v1_controller'.freeze

  # MySQL error for a FOR UPDATE NOWAIT that finds the row already locked.
  ER_LOCK_NOWAIT = 3572

  # The digest input is a JSON array so that two different (issuer, client_id)
  # pairs never share a key.
  def self.integration_cache_key(issuer, client_id)
    "integration/#{Digest::SHA256.hexdigest([issuer, client_id].to_json)}"
  end

  # [GET/POST] /lti/v1/login(/:platform_id)
  #
  # Most LTI Platforms should send a client_id as part of the login request.
  # However, it is not required per the LTI 1.3 spec. In these cases, we can
  # supply clients with a unique login URL (with a platform_id), so we can
  # identify the caller's identity. The requst will always contain the iss param,
  # as required by the LTI 1.3 standard
  # https://www.imsglobal.org/spec/security/v1p0/#step-1-third-party-initiated-login
  def login
    if params[:client_id]
      query_params = {client_id: params[:client_id], issuer: params[:iss]}
    elsif params[:platform_id]
      query_params = {platform_id: params[:platform_id]}
    else
      return log_unauthorized(
        'Missing required parameters in LTI login request',
        {
          client_id: params[:client_id],
          issuer: params[:iss],
          platform_id: params[:platform_id],
        }
      )
    end

    lti_integration = LtiIntegration.find_by(query_params)
    return log_unauthorized('LTI integration not found', query_params) unless lti_integration

    state_and_nonce = create_state_and_nonce
    # set cache key as state value, since we get this back in the final response
    # from the LTI Platform, and can use it to query for these values in the
    # authenticate controller action.
    begin
      write_cache(state_and_nonce[:state], state_and_nonce, 15.minutes)
    rescue => exception
      Clients::LtiLogger.log_event('Error writing state and nonce to cache', {lti_integration_id: lti_integration[:id], exception: exception})
      return render status: :internal_server_error
    end

    auth_redirect_url = URI(lti_integration[:auth_redirect_url])
    auth_redirect_url.query = {
      scope: 'openid',
      response_type: 'id_token',
      client_id: lti_integration[:client_id],
      redirect_uri: CDO.studio_url('/lti/v1/authenticate'),
      login_hint:  params[:login_hint],
      lti_message_hint: params[:lti_message_hint].to_s, # Required by Canvas
      state: state_and_nonce[:state],
      response_mode: 'form_post',
      nonce: state_and_nonce[:nonce],
      prompt: 'none',
    }.to_query

    redirect_to(auth_redirect_url.to_s, allow_other_host: true)
  end

  def authenticate
    id_token = params[:id_token]
    return log_unauthorized('Missing LTI ID token in response') unless id_token
    begin
      decoded_jwt_no_auth = JSON::JWT.decode(id_token, :skip_verification)
    rescue => exception
      return log_unauthorized('Error decoding JWT', {exception: exception})
    end
    # client_id is the aud[ience] in the JWT, it can be a string or an array
    extracted_client_id = decoded_jwt_no_auth[:aud].is_a?(Array) ? decoded_jwt_no_auth[:aud].first : decoded_jwt_no_auth[:aud]
    extracted_issuer_id = decoded_jwt_no_auth[:iss]

    # The token is unverified at this point, so the claims can be any JSON type.
    unless [extracted_client_id, extracted_issuer_id].all? {|claim| claim.is_a?(String) && claim.present?}
      return log_unauthorized('Missing aud or iss from ID token')
    end
    integration_cache_key = self.class.integration_cache_key(extracted_issuer_id, extracted_client_id)
    # `read_cache` returns a symbolized hash, and a cache miss falls back to an
    # ActiveRecord object. Use bracket notation, not dot notation because it works for both.
    # Example: integration[:id] not integration.id
    integration = read_cache(integration_cache_key)
    unless integration
      integration = LtiIntegration.find_by({client_id: extracted_client_id, issuer: extracted_issuer_id})
      # Cache integration for fast retrieval on subsequent LTI launches. A
      # failed lookup is not cached: the claims are unverified.
      write_cache(integration_cache_key, integration, 1.week, unless_exist: true) if integration
    end
    return log_unauthorized('LTI integration not found', {client_id: extracted_client_id, issuer: extracted_issuer_id}) unless integration

    # check state and nonce in response and id_token against cached values
    begin
      cached_state_and_nonce = read_cache params[:state]
    rescue => exception
      Clients::LtiLogger.log_event('Error reading state and nonce from cache', {exception: exception})
      return render status: :internal_server_error
    end
    if cached_state_and_nonce.nil? || (params[:state] != cached_state_and_nonce[:state]) || (decoded_jwt_no_auth[:nonce] != cached_state_and_nonce[:nonce])
      return log_unauthorized(
        'State or nonce mismatch in LTI JWT auth',
        {
          state: params[:state],
          nonce: decoded_jwt_no_auth[:nonce],
          cached_state: cached_state_and_nonce&.[](:state),
          cached_nonce: cached_state_and_nonce&.[](:nonce),
        }
      )
    end

    begin
      # verify the jwt via the integration's public keyset
      decoded_jwt = get_decoded_jwt(integration, id_token)
    rescue => exception
      return log_unauthorized('Error decoding JWT', {exception: exception})
    end

    # Schoology has multiple contexts that will launch LTI tools in an iframe.
    # In this case, we will redirect to the iframe route, to prompt user to open
    # in a new tab. This flow appends a 'new_tab=true' query param, so it will
    # pass this block once the iframe "jail break" has happened.
    if Policies::Lti.force_iframe_launch?(decoded_jwt[:iss]) && !params[:new_tab]
      auth_url_base = CDO.studio_url('/lti/v1/authenticate')

      query_params = {
        id_token: params[:id_token],
        state: params[:state],
        new_tab: "true",
      }

      @auth_url = "#{auth_url_base}?#{query_params.to_query}"
      render 'lti/v1/iframe', layout: false and return
    end

    jwt_verifier = JwtVerifier.new(decoded_jwt, integration)

    if jwt_verifier.verify_jwt
      message_type = decoded_jwt[Policies::Lti::MessageType::CLAIM]
      unless Policies::Lti.supported_message_type?(issuer: extracted_issuer_id, message_type:)
        return render status: :not_acceptable, template: 'lti/v1/authenticate/unsupported_message_type', locals: {
          message_type: message_type,
        }
      end

      user = Queries::Lti.get_user(decoded_jwt)

      # sign_in would keep the previous student's session and cookies;
      # signing out clears the session, so it goes first.
      sign_out if current_user && current_user != user

      # A launch without sub is anonymous: the LMS did not identify a user.
      if decoded_jwt[:sub].blank?
        Clients::LtiLogger.log_event('Missing sub in LTI ID token', {client_id: extracted_client_id, issuer: extracted_issuer_id})
        return render status: :unauthorized, template: 'lti/v1/authenticate/missing_user_id'
      end

      target_link_uri = decoded_jwt[:'https://purl.imsglobal.org/spec/lti/claim/target_link_uri']
      launch_context = decoded_jwt[Policies::Lti::LTI_CONTEXT_CLAIM]
      nrps_url = decoded_jwt[Policies::Lti::LTI_NRPS_CLAIM]&.[](:context_memberships_url)
      resource_link_id = decoded_jwt[Policies::Lti::LTI_RESOURCE_LINK_CLAIM]&.[](:id)
      deployment_id = decoded_jwt[Policies::Lti::LTI_DEPLOYMENT_ID_CLAIM]
      deployment_name = decoded_jwt[Policies::Lti::LTI_DEPLOYMENT_PLATFORM_CLAIM]&.[](:name)
      deployment = Queries::Lti.get_deployment(integration[:id], deployment_id)
      lti_account_type = Policies::Lti.get_account_type(decoded_jwt[Policies::Lti::LTI_ROLES_KEY])

      # Store deployment ID and issuer in session for later use
      session[:external_lti_deployment_id] = deployment_id
      session[:lti_issuer] = extracted_issuer_id
      session[:lti_client_id] = extracted_client_id

      # If deployment name is nil, update it with the name from the JWT. This
      # could likely be removed after a period of time, as we also write the name
      # for all new deployments in the next block. This line is necessary to
      # backfill existing deployments that were created before we started
      # writing the name.
      deployment&.update(name: deployment_name) if deployment&.name.nil?

      if deployment.nil?
        deployment = Services::Lti.create_lti_deployment(integration[:id], deployment_id, deployment_name)
      end
      redirect_params = {
        lti_integration_id: integration[:id],
        deployment_id: deployment.id,
        context_id: launch_context&.[](:id),
        rlid: resource_link_id,
        nrps_url: nrps_url,
      }

      unless Policies::Lti.allowed_target_link_uri?(target_link_uri)
        return log_unauthorized('Invalid target_link_uri', {target_link_uri: target_link_uri})
      end

      destination_url = build_destination_url(target_link_uri, redirect_params)
      session[:user_return_to] = destination_url

      if user
        sign_in user

        metadata = {
          'user_type' => user.user_type,
          'lms_name' => integration[:platform_name],
        }
        Metrics::Events.log_event(
          user: user,
          event_name: 'lti_user_signin',
          metadata: metadata,
          request: request,
        )

        # Ensure the LTI user identity and deployment association exists
        lti_user_identity = user.lti_user_identities&.find_by(lti_integration_id: integration[:id], subject: decoded_jwt[:sub])
        deployment.lti_user_identities << lti_user_identity if lti_user_identity && deployment.lti_user_identities.exclude?(lti_user_identity)

        # If this is the user's first login, send them into the account linking flow
        unless user.lms_landing_opted_out
          Services::Lti.initialize_lms_landing_session(session, integration[:platform_name], 'continue', user.user_type)
          PartialRegistration.persist_attributes(session, user)
          publish_linking_page_visit(user, integration[:platform_name])
          render 'lti/v1/account_linking/landing', locals: {email: Services::Lti.get_claim(decoded_jwt, :email)} and return
        end

        # If on code.org, the user is a student and the LTI has the same user as a teacher, upgrade the student to a teacher.
        if lti_account_type == User::TYPE_TEACHER && user.user_type == User::TYPE_STUDENT
          @form_data = {
            email: Services::Lti.get_claim(decoded_jwt, :email),
            destination_url: destination_url
          }

          render 'lti/v1/upgrade_account' and return
        end

        if decoded_jwt[Policies::Lti::MessageType::CLAIM] == Policies::Lti::MessageType::DEEP_LINKING_REQUEST
          deep_linking_settings = decoded_jwt[Policies::Lti::DEEP_LINKING_SETTINGS_CLAIM]
          redirect_to lti_v1_deep_linking_path(deep_linking_settings:) and return
        end

        redirect_to destination_url, allow_other_host: true
      else
        user = Services::Lti.initialize_lti_user(decoded_jwt)
        # PartialRegistration removes the email address, so store it in a local variable first
        email_address = Services::Lti.get_claim(decoded_jwt, :email)
        Services::Lti.initialize_lms_landing_session(session, integration[:platform_name], 'new', user.user_type)
        PartialRegistration.persist_attributes(session, user)
        # Store the deployment ID in the session, so we can check if it's a restricted deployment later
        session[:lti_deployment_id] = deployment.id
        publish_linking_page_visit(user, integration[:platform_name])
        render 'lti/v1/account_linking/landing', locals: {email: email_address} and return
      end
    else
      jwt_error_message = jwt_verifier.errors.empty? ? 'Invalid JWT' : jwt_verifier.errors.join(', ')
      return log_unauthorized('Invalid JWT', {errors: jwt_error_message})
    end
  end

  def get_decoded_jwt(integration, id_token)
    public_jwk_url = integration[:jwks_url]
    response = JSON.parse(HTTParty.get(public_jwk_url).body)
    jwk_set = JSON::JWK::Set.new response
    JSON::JWT.decode(id_token, jwk_set)
  end

  def render_sync_course_error(reason, status, error = nil, message: nil, report: true)
    error_id = capture_sync_course_error_id(reason, message) if report
    Clients::LtiLogger.log_event(
      message,
      {
        reason:,
        status:,
        error:,
        error_id:,
      }
    )
    @lti_section_sync_result = {error: error, message: message}
    @lti_section_sync_result[:error_id] = error_id if error_id
    return respond_to do |format|
      format.html do
        render lti_v1_sync_course_path, status: status
      end
      format.json {render json: @lti_section_sync_result, status: status}
    end
  end

  def capture_sync_course_error_id(reason, message)
    event = Observability::Errors.report(
      'LTI roster sync error',
      context: {
        reason:,
        details: message,
      }
    )

    event&.event_id
  end

  # GET /lti/v1/sync_course
  # Syncs an LMS course from an LTI launch or from the teacher dashboard sync button.
  # It can respond to either HTML or JSON content requests.
  def sync_course
    return unauthorized_status unless current_user
    unless Policies::Lti.roster_sync_enabled?(current_user)
      return redirect_to home_path
    end

    if params[:section_code].blank?
      begin
        params.require([:lti_integration_id, :deployment_id, :context_id, :rlid, :nrps_url])
      rescue ActionController::ParameterMissing => exception
        case exception.param
        when :context_id, :nrps_url
          return redirect_to home_path
        when :lti_integration_id, :deployment_id, :rlid
          return render_sync_course_error("Missing #{exception.param}.", :bad_request, 'missing_param')
        end
      end
    end

    resource_link_id = params[:rlid]

    if params[:section_code].present?
      # Section code present, meaning this is a sync from the teacher dashboard.
      # Populate vars from the section associated with the input code.
      lti_course = Queries::Lti.get_lti_course_from_section_code(params[:section_code])
      unless lti_course
        return render_sync_course_error('We couldn\'t find the given section.', :bad_request, 'no_section')
      end
      lti_integration = lti_course.lti_integration
      nrps_url = lti_course.nrps_url
      # Requests from the sync button will not include a resource link ID, so it will generally
      # be nil at this point. Use the one from the lti_course record if present.
      resource_link_id ||= lti_course.resource_link_id
    else
      # Section code isn't present, meaning this is a sync from an LTI launch.
      # Populate vars from the request params.
      begin
        lti_integration = LtiIntegration.find(params[:lti_integration_id])
      rescue
        return render_sync_course_error('LTI Integration not found', :bad_request, 'no_integration')
      end
      nrps_url = params[:nrps_url]

      lti_deployment = lti_integration.lti_deployments.find_by(id: params[:deployment_id])
      return render_sync_course_error('LTI Deployment not found', :bad_request, 'no_deployment') unless lti_deployment
      return render_sync_course_error('User not associated with LTI Integration', :forbidden, 'nrps_error') unless validate_integration_membership(lti_integration, lti_deployment, current_user)

      Retryable.retryable(on: ActiveRecord::RecordNotUnique) do
        lti_course = lti_integration.lti_courses.find_or_create_by!(context_id: params[:context_id]) do |new_record|
          new_record.assign_attributes(lti_deployment:, nrps_url:, resource_link_id:)
        end
      end
    end

    # The LTI course `resource_link_id` update must happen before we call NRPS,
    # or we will get an error if the LMS platform requires an RLID (such as Canvas) and the one we have is stale.
    lti_course.update!(resource_link_id:) if resource_link_id && lti_course.resource_link_id != resource_link_id

    lti_advantage_client = Clients::LtiAdvantageClient.new(lti_integration.client_id, lti_integration.issuer)
    begin
      nrps_response = lti_advantage_client.get_context_membership(nrps_url, resource_link_id)
    rescue
      return render_sync_course_error('Error calling NRPS', :bad_request, 'nrps_error')
    end
    if Policies::Lti.issuer_accepts_resource_link?(lti_integration.issuer)
      nrps_response_errors = Services::Lti::NRPSResponseValidator.call(nrps_response)

      if nrps_response_errors.present?
        return render_sync_course_error(
          'Invalid LTI key configuration',
          :unprocessable_entity,
          'invalid_configs',
          message: nrps_response_errors.join("\n")
        )
      end
    end
    nrps_sections = Services::Lti.parse_nrps_response(nrps_response, lti_integration.issuer)

    result = nil
    had_changes = false
    total_sections = 0
    total_students = 0
    begin
      # One sync per course at a time: overlapping syncs of a course deadlock and create duplicate rows.
      lti_course.with_lock('FOR UPDATE NOWAIT') do
        result = Services::Lti.sync_course_roster(lti_integration: lti_integration, lti_course: lti_course, nrps_sections: nrps_sections, current_user: current_user)
        had_changes ||= !result[:changed].empty?

        result[:changed].each_value do |section|
          total_sections += 1
          total_students += section[:size]
        end
      end
    rescue ActiveRecord::StatementInvalid => exception
      raise unless exception.cause.is_a?(Mysql2::Error) && exception.cause.error_number == ER_LOCK_NOWAIT
      # Expected under load, so it is logged but not reported as an error.
      return render_sync_course_error('Roster sync already in progress', :conflict, 'sync_in_progress', report: false)
    end
    metadata = {
      'number_of_sections' => total_sections,
      'number_of_students' => total_students,
    }
    # If section code present, this is a sync from the teacher dashboard by button, otherwise it's a sync
    # by LTI launch
    event_name = params[:section_code] ? 'lti_section_update_by_button' : 'lti_section_update_by_launch'
    Metrics::Events.log_event(
      user: current_user,
      event_name: event_name,
      metadata: metadata,
    )

    result[:course_name] = nrps_response.dig(:context, :title)
    @lti_section_sync_result = result
    @lms_name = lti_integration.platform_name

    respond_to do |format|
      format.html do
        if had_changes || params[:force]
          session[:keep_flashes] = true
          flash.keep
          render lti_v1_sync_course_path
        else
          redirect_to home_path
        end
      end
      format.json {render json: result}
    end
  end

  # POST /lti/v1/upgrade_account
  def confirm_upgrade_account
    return unauthorized_status unless current_user

    begin
      params.require([:email])
    rescue
      render(status: :bad_request, json: {error: I18n.t('lti.upgrade_to_teacher_account.error.missing_email')}) and return
    end

    Services::User::UpgradeToTeacher.call(user: current_user, email: params[:email])
    render status: :ok, json: {}
  end

  private def unauthorized_status
    render(status: :unauthorized, json: {error: 'Unauthorized'})
  end

  private def create_state_and_nonce
    state = generate_random_string 10
    nonce = Digest::SHA2.hexdigest(generate_random_string(10))

    {state: state, nonce: nonce}
  end

  private def write_cache(key, value, expires_in = 1.minute, unless_exist: false)
    # TODO: Add error handling
    CDO.shared_cache.write("#{NAMESPACE}/#{key}", value.to_json, expires_in: expires_in, unless_exist: unless_exist)
  end

  # Returns nil for a missing entry and for one that is not a JSON object.
  private def read_cache(key)
    json_value = CDO.shared_cache.read("#{NAMESPACE}/#{key}")
    return nil unless json_value
    parsed = JSON.parse(json_value)
    parsed.is_a?(Hash) ? parsed.symbolize_keys : nil
  rescue JSON::ParserError, TypeError
    nil
  end

  private def generate_random_string(length)
    SecureRandom.alphanumeric length
  end

  private def build_destination_url(target_link_uri, redirect_params)
    uri = URI.parse(target_link_uri)
    existing_query_params = Rack::Utils.parse_nested_query(uri.query.to_s)
    uri.query = existing_query_params.merge(redirect_params.stringify_keys).to_query
    uri.to_s
  end

  private def log_unauthorized(event, attributes = {})
    Clients::LtiLogger.log_event(event, attributes)
    unauthorized_status
  end

  private def publish_linking_page_visit(user, platform_name)
    metadata = {
      'lms_name' => platform_name,
    }
    Metrics::Events.log_event(
      user: user,
      event_name: 'lti_account_linking_page_visit',
      metadata: metadata,
    )
  end

  private def validate_integration_membership(lti_integration, lti_deployment, user)
    lti_deployment.lti_user_identities.exists?(lti_integration:, user:)
  end
end
