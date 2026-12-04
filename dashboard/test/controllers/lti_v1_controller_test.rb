require 'test_helper'
require 'json'
require 'jwt'
require 'policies/lti'
require "services/lti"
require "clients/lti_advantage_client"
require 'clients/lti_dynamic_registration_client'

class LtiV1ControllerTest < ActionDispatch::IntegrationTest
  include Devise::Test::IntegrationHelpers

  setup_all do
    @integration = create(:lti_integration)
    @deployment_id = SecureRandom.uuid
    @key = SecureRandom.alphanumeric 10
    # create arbitary state and nonce values
    @state = 'state'
    @nonce = 'nonce'
    @subject = SecureRandom.uuid
    @parsed_nrps_sections = {
      "1" =>
      {
        name: "Section 1",
        short_name: "Section 1",
        members: [
          {
            status: "Active",
            user_id: "f2a16942-ed81-4c98-96dc-5cac16e354ec",
            roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor"],
            message: [
              {
                'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
                locale: "en",
                'https://purl.imsglobal.org/spec/lti/claim/custom': {
                  email: "teacher0@code.org",
                  course_id: "115",
                  full_name: "Teacher",
                  given_name: "Test",
                  family_name: "Zero",
                  section_ids: "1,2,3",
                  display_name: "Test Teacher Zero",
                  section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
                }
              }
            ]
          },
          {
            status: "Active",
            user_id: "0c00f8db-a039-45e1-8e2d-f1e17a047836",
            roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
            message: [
              {
                'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
                locale: "en",
                'https://purl.imsglobal.org/spec/lti/claim/custom': {
                  email: "student0@code.org",
                  course_id: "115",
                  full_name: "Test Zero",
                  given_name: "Test",
                  family_name: "Zero",
                  section_ids: "1,2,3",
                  display_name: "Test Zero",
                  section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
                }
              }
            ]
          },
          {
            status: "Active",
            user_id: "8741ee5e-7544-484d-a7a5-9fce2b29b960",
            roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
            message: [
              {
                'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
                locale: "en",
                'https://purl.imsglobal.org/spec/lti/claim/custom': {
                  email: "student1@code.org",
                  course_id: "115",
                  full_name: "Test One",
                  given_name: "Test",
                  family_name: "One",
                  section_ids: "1,2,3",
                  display_name: "Test One",
                  section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
                }
              }
            ]
          },
          {
            status: "Active",
            user_id: "cd50bfe6-cd55-4789-8d04-b4930fd8005d",
            roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
            message: [
              {
                'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
                locale: "en",
                'https://purl.imsglobal.org/spec/lti/claim/custom': {
                  email: "test2@code.org",
                  course_id: "115",
                  full_name: "Test Two",
                  given_name: "Test",
                  family_name: "Two",
                  section_ids: "1,2,3",
                  display_name: "Test Two",
                  section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
                }
              }
            ]
          }
        ]
      },
     "2" => {
       name: "Section 2",
       short_name: "Section 1",
       members: [
         {
           status: "Active",
           user_id: "0c00f8db-a039-45e1-8e2d-f1e17a047836",
           roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
           message: [
             {
               'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
               locale: "en",
               'https://purl.imsglobal.org/spec/lti/claim/custom': {
                 email: "student0@code.org",
                 course_id: "115",
                 full_name: "Test Zero",
                 given_name: "Test",
                 family_name: "Zero",
                 section_ids: "1,2,3",
                 display_name: "Test Zero",
                 section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
               }
             }
           ]
         },
         {
           status: "Active",
           user_id: "8741ee5e-7544-484d-a7a5-9fce2b29b960",
           roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
           message: [
             {
               'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
               locale: "en",
               'https://purl.imsglobal.org/spec/lti/claim/custom': {
                 email: "student1@code.org",
                 course_id: "115",
                 full_name: "Test One",
                 given_name: "Test",
                 family_name: "One",
                 section_ids: "1,2,3",
                 display_name: "Test One",
                 section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
               }
             }
           ]
         },
         {
           status: "Active",
           user_id: "cd50bfe6-cd55-4789-8d04-b4930fd8005d",
           roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
           message: [
             {
               'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
               locale: "en",
               'https://purl.imsglobal.org/spec/lti/claim/custom': {
                 email: "test2@code.org",
                 course_id: "115",
                 full_name: "Test Two",
                 given_name: "Test",
                 family_name: "Two",
                 section_ids: "1,2,3",
                 display_name: "Test Two",
                 section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
               }
             }
           ]
         }
       ]
     },
     "3" =>
     {
       name: "Section 3",
       short_name: "Section 1",
       members: [
         {
           status: "Active",
           user_id: "0c00f8db-a039-45e1-8e2d-f1e17a047836",
           roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
           message: [
             {
               'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
               locale: "en",
               'https://purl.imsglobal.org/spec/lti/claim/custom': {
                 email: "student0@code.org",
                 course_id: "115",
                 full_name: "Test Zero",
                 given_name: "Test",
                 family_name: "Zero",
                 section_ids: "1,2,3",
                 display_name: "Test Zero",
                 section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
               }
             }
           ]
         },
         {
           status: "Active",
           user_id: "8741ee5e-7544-484d-a7a5-9fce2b29b960",
           roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
           message: [
             {
               'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
               locale: "en",
               'https://purl.imsglobal.org/spec/lti/claim/custom': {
                 email: "student1@code.org",
                 course_id: "115",
                 full_name: "Test One",
                 given_name: "Test",
                 family_name: "One",
                 section_ids: "1,2,3",
                 display_name: "Test One",
                 section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
               }
             }
           ]
         },
         {
           status: "Active",
           user_id: "cd50bfe6-cd55-4789-8d04-b4930fd8005d",
           roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"],
           message: [
             {
               'https://purl.imsglobal.org/spec/lti/claim/message_type': "LtiResourceLinkRequest",
               locale: "en",
               'https://purl.imsglobal.org/spec/lti/claim/custom': {
                 email: "test2@code.org",
                 course_id: "115",
                 full_name: "Test Two",
                 given_name: "Test",
                 family_name: "Two",
                 section_ids: "1,2,3",
                 display_name: "Test Two",
                 section_names: "[\"Section 1\", \"Section 2\", \"Section 3\"]"
               }
             }
           ]
         }
       ]
     }
    }

    @sync_course_result_with_changes = {
      all: {
        '1' => {name: 'Section 1', short_name: 'Section 1', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
        '2' => {name: 'Section 2', short_name: 'Section 2', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
        '3' => {name: 'Section 3', short_name: 'Section 3', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
      },
      changed: {
        '1' => {name: 'Section 1', short_name: 'Section 1', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
        '2' => {name: 'Section 2', short_name: 'Section 2', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
        '3' => {name: 'Section 3', short_name: 'Section 3', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
      },
    }

    @sync_course_result_no_changes = {
      all: {
        '1' => {name: 'Section 1', short_name: 'Section 1', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
        '2' => {name: 'Section 2', short_name: 'Section 2', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
        '3' => {name: 'Section 3', short_name: 'Section 3', size: 3, instructors: [{name: 'Teacher', id: 0, isOwner: true}],},
      },
      changed: {},
    }
  end

  setup do
    # stub cache reads for each test
    LtiV1Controller.any_instance.stubs(:read_cache).with(@state).returns({state: @state, nonce: @nonce})
    LtiV1Controller.any_instance.stubs(:read_cache).with(LtiV1Controller.integration_cache_key(@integration.issuer, @integration.client_id)).returns(@integration)
    Honeybadger.stubs(:notify)
    Policies::Lti.stubs(:supported_message_type?).returns(true)
  end

  def create_jwt(payload)
    JWT.encode(payload, @key)
  end

  def create_jwt_and_stub(payload, raises_error: false)
    if raises_error
      LtiV1Controller.any_instance.stubs(:get_decoded_jwt).raises JWT::DecodeError
    else
      LtiV1Controller.any_instance.stubs(:get_decoded_jwt).returns payload
    end
    create_jwt(payload)
  end

  def get_valid_payload(aud_is_array = false)
    # an example redirect URI, any URI should work here.
    target_link_uri = CDO.studio_url('/')
    aud = if aud_is_array
            [@integration.client_id]
          else
            @integration.client_id
          end
    roles_key = Policies::Lti::LTI_ROLES_KEY
    custom_claims_key = Policies::Lti::LTI_CUSTOM_CLAIMS.to_sym
    teacher_roles = Policies::Lti::STAFF_ROLES
    nrps_url_key = Policies::Lti::LTI_NRPS_CLAIM
    resource_link_key = Policies::Lti::LTI_RESOURCE_LINK_CLAIM
    deployment_id_key = Policies::Lti::LTI_DEPLOYMENT_ID_CLAIM
    context_key = Policies::Lti::LTI_CONTEXT_CLAIM
    {
      aud: aud,
      azp: @integration.client_id,
      exp: 7.days.from_now.to_i,
      iat: 1.day.ago.to_i,
      iss: @integration.issuer,
      sub: @subject,
      nonce: @nonce,
      'https://purl.imsglobal.org/spec/lti/claim/target_link_uri': target_link_uri,
      'https://purl.imsglobal.org/spec/lti/claim/message_type': 'LtiResourceLinkRequest',
      'https://purl.imsglobal.org/spec/lti/claim/tool_platform' => {
        name: 'test_platform'
      },
      custom_claims_key => {
        display_name: 'hansolo',
        full_name: 'Han Solo',
        given_name: 'Han',
        family_name: 'Solo',
        email: 'test@code.org'
      },
      roles_key => teacher_roles,
      nrps_url_key => {
        context_memberships_url: 'https://example.com/nrps',
      },
      resource_link_key => {
        id: SecureRandom.uuid,
      },
      deployment_id_key => @deployment_id,
      context_key => {
        id: SecureRandom.uuid,
      },
    }
  end

  def create_valid_jwt(aud_is_array)
    payload = get_valid_payload(aud_is_array)
    create_jwt_and_stub(payload)
  end

  def create_valid_jwt_raise_error
    payload = get_valid_payload(false)
    create_jwt_and_stub(payload, raises_error: true)
  end

  test 'login - given no params, return unauthorized' do
    get '/lti/v1/login', params: {}
    assert_response :unauthorized
  end

  test 'login - given a client_id that doesn not exist, return unauthorized' do
    get '/lti/v1/login', params: {client_id: '', iss: @integration.issuer}
    assert_response :unauthorized
  end

  test 'login - given a platform_id that does not exist, return unauthorized' do
    get '/lti/v1/login/wrong-id', params: {}
    assert_response :unauthorized
  end

  test 'login - given a valid client_id via GET, return redirect' do
    get '/lti/v1/login', params: {client_id: @integration.client_id, iss: @integration.issuer}
    assert_response :redirect
  end

  test 'login - given a valid client_id via POST, return redirect' do
    post '/lti/v1/login', params: {client_id: @integration.client_id, iss: @integration.issuer}
    assert_response :redirect
  end

  test 'login - given a valid platform_id, return redirect' do
    get "/lti/v1/login/#{@integration.platform_id}", params: {}
    assert_response :redirect
  end

  test 'login - given a valid client_id, write_cache should be called' do
    LtiV1Controller.any_instance.expects(:write_cache)
    get '/lti/v1/login', params: {client_id: @integration.client_id, iss: @integration.issuer}
  end

  test 'login - given valid parameters, redirect URL should have valid auth request params' do
    login_hint = 'hint'
    get '/lti/v1/login', params: {client_id: @integration.client_id, iss: @integration.issuer, login_hint: login_hint}
    parsed_url = Rack::Utils.parse_query(URI(@response.redirect_url).query).symbolize_keys
    assert_equal parsed_url[:scope], 'openid'
    assert_equal parsed_url[:response_type], 'id_token'
    assert_equal parsed_url[:client_id], @integration.client_id
    assert_equal parsed_url[:response_mode], 'form_post'
    assert_equal parsed_url[:prompt], 'none'
    assert_equal parsed_url[:login_hint], login_hint
    refute_nil parsed_url[:state]
    refute_nil parsed_url[:nonce]
  end

  describe '#authenticate' do
    let(:payload) {get_valid_payload}
    let(:jwt) {create_jwt_and_stub(payload)}
    subject(:authenticate) {post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}}

    context 'when user not associated with deployment' do
      it 'associates LtiUserIdentity with LtiDeployment' do
        create_preexisting_user(payload)
        assert @integration.lti_deployments.empty?
        authenticate
        deployment = @integration.lti_deployments.find_by(deployment_id: @deployment_id)
        assert(deployment.lti_user_identities.any? {|identity| identity.subject == payload[:sub]})
      end
    end

    context 'when integration comes from cache as a hash' do
      let(:user) {create_preexisting_user(payload)}
      let(:deployment) {create(:lti_deployment, deployment_id: @deployment_id, lti_integration: @integration)}

      # Simulate read_cache, which returns JSON.parse(json_value).symbolize_keys
      let(:cached_integration) {@integration.attributes.symbolize_keys}

      it 'associates LtiUserIdentity with LtiDeployment' do
        user
        deployment
        LtiV1Controller.any_instance.stubs(:read_cache).with(@state).returns({state: @state, nonce: @nonce})
        LtiV1Controller.any_instance.stubs(:read_cache).with(LtiV1Controller.integration_cache_key(@integration.issuer, @integration.client_id)).returns(cached_integration)

        authenticate
        assert_includes deployment.reload.lti_user_identities, user.lti_user_identities.first
      end
    end
  end

  # These run against the real shared cache instead of a stubbed read_cache.
  describe 'integration cache' do
    let(:integration) {create(:lti_integration, issuer: "https://#{SecureRandom.alphanumeric.downcase}.invalid")}
    let(:integration_key) {LtiV1Controller.integration_cache_key(integration.issuer, integration.client_id)}
    let(:integration_entry) {"#{LtiV1Controller::NAMESPACE}/#{integration_key}"}
    let(:state_entry) {"#{LtiV1Controller::NAMESPACE}/#{@state}"}
    let(:payload) {{**get_valid_payload, iss: integration.issuer, aud: integration.client_id, azp: integration.client_id}}

    def unsigned_jwt(claims)
      JWT.encode(claims, nil, 'none')
    end

    def launch
      post '/lti/v1/authenticate', params: {id_token: create_jwt_and_stub(payload), state: @state}
    end

    before do
      LtiV1Controller.any_instance.unstub(:read_cache)
      CDO.shared_cache.write(state_entry, {state: @state, nonce: @nonce}.to_json)
    end

    after do
      CDO.shared_cache.delete(state_entry)
      CDO.shared_cache.delete(integration_entry)
    end

    it 'caches the integration on a successful lookup' do
      launch
      assert_response :ok
      assert_equal integration.id, JSON.parse(CDO.shared_cache.read(integration_entry))['id']
    end

    it 'returns unauthorized every time for an unknown issuer and client id' do
      issuer = "https://#{SecureRandom.alphanumeric.downcase}.invalid"
      client_id = SecureRandom.alphanumeric
      jwt = unsigned_jwt(iss: issuer, aud: client_id)

      2.times do
        post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
        assert_response :unauthorized
      end
      assert_nil CDO.shared_cache.read("#{LtiV1Controller::NAMESPACE}/#{LtiV1Controller.integration_cache_key(issuer, client_id)}")
    end

    it 'keeps pairs that concatenate to the same string apart' do
      host = URI(integration.issuer).host
      split_claims = {iss: 'https:', aud: "/#{host}/#{integration.client_id}"}
      refute_equal integration_key, LtiV1Controller.integration_cache_key(split_claims[:iss], split_claims[:aud])

      post '/lti/v1/authenticate', params: {id_token: unsigned_jwt(split_claims), state: @state}
      assert_response :unauthorized

      launch
      assert_response :ok
      assert_equal integration.id, JSON.parse(CDO.shared_cache.read(integration_entry))['id']
    end

    ['null', 'not json'].each do |bad_value|
      it "falls back to the database when the cached entry is #{bad_value.inspect}" do
        CDO.shared_cache.write(integration_entry, bad_value)
        launch
        assert_response :ok
      end
    end

    it 'does not replace an entry written after its own read missed' do
      seeded = integration.attributes.merge('platform_name' => 'seeded').to_json
      CDO.shared_cache.write(integration_entry, seeded)
      LtiV1Controller.any_instance.stubs(:read_cache).with(@state).returns({state: @state, nonce: @nonce})
      LtiV1Controller.any_instance.stubs(:read_cache).with(integration_key).returns(nil)

      launch
      assert_response :ok
      assert_equal seeded, CDO.shared_cache.read(integration_entry)
    end

    it 'returns unauthorized when aud is not a string' do
      jwt = unsigned_jwt(iss: integration.issuer, aud: {id: integration.client_id})
      post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
      assert_response :unauthorized
    end
  end

  test 'auth - given no params, return unauthorized' do
    post '/lti/v1/authenticate'
    assert_response :unauthorized
  end

  test 'auth - given no client_id (aud) in jwt return unauthorized' do
    payload = get_valid_payload
    payload[:aud] = nil
    jwt = create_jwt(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :unauthorized
  end

  test 'auth - given no issuer id in jwt return unauthorized' do
    payload = get_valid_payload
    payload[:iss] = nil
    jwt = create_jwt(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :unauthorized
  end

  test 'auth - given wrong client id in jwt return unauthorized' do
    payload = get_valid_payload
    payload[:aud] = ''
    jwt = create_jwt(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :unauthorized
  end

  test 'auth - audience does not match client_id with azp present - unauthorized' do
    payload = get_valid_payload
    payload[:azp] = ''
    jwt = create_jwt_and_stub(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :unauthorized
  end

  test 'auth - expiration time past return unauthorized' do
    payload = get_valid_payload
    payload[:exp] = 3.days.ago.to_i
    jwt = create_jwt_and_stub(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :unauthorized
  end

  test 'auth - off-site target_link_uri returns unauthorized' do
    payload = get_valid_payload
    payload[:'https://purl.imsglobal.org/spec/lti/claim/target_link_uri'] = 'https://example.com/launch'
    jwt = create_jwt_and_stub(payload)
    create_preexisting_user(payload)

    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}

    assert_response :unauthorized
    assert_nil session[:user_return_to]
  end

  test 'auth - hostless target_link_uri returns unauthorized' do
    payload = get_valid_payload
    payload[:'https://purl.imsglobal.org/spec/lti/claim/target_link_uri'] = 'https://'
    jwt = create_jwt_and_stub(payload)
    create_preexisting_user(payload)

    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}

    assert_response :unauthorized
    assert_nil session[:user_return_to]
  end

  test 'auth - non-http target_link_uri returns unauthorized' do
    payload = get_valid_payload
    payload[:'https://purl.imsglobal.org/spec/lti/claim/target_link_uri'] = 'javascript:alert(1)'
    jwt = create_jwt_and_stub(payload)
    create_preexisting_user(payload)

    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}

    assert_response :unauthorized
    assert_nil session[:user_return_to]
  end

  test 'auth - error raised for issued at time in future' do
    payload = get_valid_payload
    payload[:iat] = 3.days.from_now.to_i
    jwt = create_jwt(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :unauthorized
  end

  test 'auth - LTI Resource Type wrong' do
    Policies::Lti.unstub(:supported_message_type?)
    payload = get_valid_payload
    payload[:'https://purl.imsglobal.org/spec/lti/claim/message_type'] = 'file'
    LtiV1Controller.any_instance.stubs(:get_decoded_jwt).returns payload
    jwt = create_jwt(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :not_acceptable
    assert_match 'Unsupported LTI message type', @response.body
    assert_match 'Sorry! It looks like you are trying to launch the Code.org Integration via a file.', @response.body
    assert_match 'Please try launching Code.org again from a <a href="https://github.com/code-dot-org/code-dot-org/blob/staging/docs/lti-integration.md#option-2-manual-entry">supported method</a>.', @response.body
  end

  [nil, ''].each do |sub|
    test "auth - launch with #{sub.inspect} sub renders the missing user id page" do
      previous_user = create(:student)
      sign_in previous_user
      payload = get_valid_payload
      payload[:sub] = sub
      jwt = create_jwt_and_stub(payload.compact)

      assert_no_difference ['User.count', 'LtiDeployment.count'] do
        post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
      end

      assert_response :unauthorized
      assert_match "We couldn't tell who you are", @response.body
      assert_match 'Please sign in to your LMS, then launch CodeAI again.', @response.body
      assert_nil session[PartialRegistration::SESSION_KEY]
      assert_nil session[:lms_landing]
      assert_nil session[:user_return_to]
      assert_nil @controller.current_user
    end
  end

  test 'auth - error raised in decoding jwt' do
    jwt = create_valid_jwt_raise_error
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :unauthorized
  end

  test 'auth - if cached value is nil during the state/nonce check, return unauthorized' do
    aud_is_array = false
    jwt = create_valid_jwt(aud_is_array)
    LtiV1Controller.any_instance.stubs(:read_cache).with(@state)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :unauthorized
  end

  test 'auth - given a valid jwt with the audience as an array, redirect to target_link_url' do
    aud_is_array = true
    payload = get_valid_payload(aud_is_array)
    jwt = create_jwt_and_stub(payload)
    create_preexisting_user(payload)

    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :redirect
  end

  test 'auth - given a valid jwt, redirect to target_link_url' do
    payload = get_valid_payload
    jwt = create_jwt_and_stub(payload)
    create_preexisting_user(payload)

    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :redirect
    # could confirm more things here
  end

  test 'auth - given another signed-in user, sign out previous user' do
    payload = get_valid_payload
    jwt = create_jwt_and_stub(payload)
    user = create_preexisting_user(payload)
    previous_stable_id = SecureRandom.uuid
    previous_anon_user_id = Cdo::AnonUserId.generate

    sign_in create(:student)
    # As set by apps/src/metrics/statsigHelpers.js.
    cookies.merge("#{SharedConstants::STATSIG_STABLE_ID_KEY}=#{previous_stable_id}; domain=.code.org; path=/")
    # As set by Cdo::RequestExtension#anon_user_id.
    cookies.merge("#{Cdo::AnonUserId::KEY}=#{previous_anon_user_id}; domain=code.org; path=/")

    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_response :redirect

    assert_equal user.id, signed_in_user_id
    assert_equal response.location, session[:user_return_to]
    assert_empty cookies[SharedConstants::STATSIG_STABLE_ID_KEY]
    assert_match Cdo::AnonUserId::FORMAT, cookies[Cdo::AnonUserId::KEY]
    refute_equal previous_anon_user_id, cookies[Cdo::AnonUserId::KEY]
    assert_equal cookies[Cdo::AnonUserId::KEY], SignIn.where(user: user).last.anon_user_id
  end

  test 'auth - given target_link_uri with existing query params, redirect preserves and merges params' do
    payload = get_valid_payload
    payload[:'https://purl.imsglobal.org/spec/lti/claim/target_link_uri'] = "#{CDO.studio_url('/courses')}?foo=bar"
    jwt = create_jwt_and_stub(payload)
    create_preexisting_user(payload)

    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}

    assert_response :redirect
    redirected_uri = URI.parse(@response.redirect_url)
    query_params = Rack::Utils.parse_nested_query(redirected_uri.query)
    deployment = LtiDeployment.find_by(deployment_id: @deployment_id)

    assert_equal URI.parse(payload[:'https://purl.imsglobal.org/spec/lti/claim/target_link_uri']).path, redirected_uri.path
    assert_equal 'bar', query_params['foo']
    assert_equal @integration.id.to_s, query_params['lti_integration_id']
    assert_equal deployment.id.to_s, query_params['deployment_id']
    assert_equal payload[Policies::Lti::LTI_CONTEXT_CLAIM][:id], query_params['context_id']
    assert_equal payload[Policies::Lti::LTI_RESOURCE_LINK_CLAIM][:id], query_params['rlid']
    assert_equal payload[Policies::Lti::LTI_NRPS_CLAIM][:context_memberships_url], query_params['nrps_url']
  end

  test 'auth - given a deployment_id not in our system yet, create LtiDeployment' do
    payload = get_valid_payload
    jwt = create_jwt_and_stub(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    deployment = LtiDeployment.find_by(deployment_id: @deployment_id)
    assert deployment
    assert deployment.name
    assert_equal deployment, @integration.lti_deployments.first
  end

  test 'auth - given an existing deployment_id in our system, do not create a new LtiDeployment' do
    payload = get_valid_payload
    jwt = create_jwt_and_stub(payload)
    deployment = create(:lti_deployment, deployment_id: @deployment_id, lti_integration: @integration)
    assert deployment
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_equal deployment, @integration.lti_deployments.first
    assert_equal @integration.lti_deployments.count, 1
  end

  test 'auth - given an existing LTI deployment in our system, update deployment with name if empty' do
    payload = get_valid_payload
    jwt = create_jwt_and_stub(payload)
    deployment = create(:lti_deployment, deployment_id: @deployment_id, lti_integration: @integration)
    assert deployment
    assert_nil deployment.name
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_equal deployment, @integration.lti_deployments.first
    assert_equal @integration.lti_deployments.count, 1
    deployment.reload
    assert deployment.name
  end

  test 'auth - do not link lti_user_identity with lti_deployment if already linked' do
    payload = get_valid_payload
    jwt = create_jwt_and_stub(payload)
    user = create_preexisting_user(payload)
    deployment = create(:lti_deployment, deployment_id: @deployment_id, lti_integration: @integration)
    deployment.lti_user_identities << user.lti_user_identities.first
    assert_equal deployment.lti_user_identities.count, 1
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_equal deployment.lti_user_identities.count, 1
  end

  test 'auth - should render the upgrade account page if the LTI has the same user as an instructor' do
    payload = get_valid_payload
    jwt = create_jwt_and_stub(payload)
    create_preexisting_user(payload, User::TYPE_STUDENT)

    deployment = LtiDeployment.create(deployment_id: @deployment_id, lti_integration_id: @integration.id)
    assert deployment
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}

    assert_response :ok
    assert_template 'lti/v1/upgrade_account'
  end

  test 'auth - should NOT upgrade if student and LTI informs that this is a learner' do
    payload = {**get_valid_payload, Policies::Lti::LTI_ROLES_KEY => [Policies::Lti::CONTEXT_LEARNER_ROLE]}
    jwt = create_jwt_and_stub(payload)
    create_preexisting_user(payload, User::TYPE_STUDENT)

    deployment = LtiDeployment.create(deployment_id: @deployment_id, lti_integration_id: @integration.id)
    assert deployment
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}

    assert_response :redirect
  end

  test 'auth - should redirect to iframe route if LMS caller is Schoology AND new_tab=true param is missing' do
    issuer = Policies::Lti::LMS_PLATFORMS[:schoology][:issuer]
    integration = create(:lti_integration, issuer: issuer)
    # Override read_cache stub with this integration
    LtiV1Controller.any_instance.stubs(:read_cache).with(LtiV1Controller.integration_cache_key(integration.issuer, integration.client_id)).returns(integration)
    payload = {**get_valid_payload, iss: issuer, aud: integration.client_id}
    jwt = create_jwt_and_stub(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}
    assert_template 'lti/v1/iframe'
  end

  test 'auth - should NOT redirect to iframe route if LMS caller is Schoology AND new_tab=true param is present' do
    issuer = Policies::Lti::LMS_PLATFORMS[:schoology][:issuer]
    integration = create(:lti_integration, issuer: issuer)
    integration.update(platform_name: 'schoology')
    # Override read_cache stub with this integration
    LtiV1Controller.any_instance.stubs(:read_cache).with(LtiV1Controller.integration_cache_key(integration.issuer, integration.client_id)).returns(integration)
    payload = {**get_valid_payload, iss: issuer, aud: integration.client_id, azp: integration.client_id}
    jwt = create_jwt_and_stub(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state, new_tab: true}
    assert_response :ok
    assert_template 'lti/v1/account_linking/landing'
  end

  test 'auth - should render the landing page and store session state' do
    payload = {**get_valid_payload, Policies::Lti::LTI_ROLES_KEY => [Policies::Lti::CONTEXT_LEARNER_ROLE]}
    jwt = create_jwt_and_stub(payload)

    deployment = LtiDeployment.create(deployment_id: @deployment_id, lti_integration_id: @integration.id)
    assert deployment
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}

    expected = {
      lti_provider_name: "canvas_cloud",
      new_cta_type: "new",
      user_type: "student",
    }

    assert_equal expected, session[:lms_landing]
    assert_template 'lti/v1/account_linking/landing'
  end

  test 'auth - should create teacher account if user is both teacher and student' do
    payload = {**get_valid_payload, Policies::Lti::LTI_ROLES_KEY => [Policies::Lti::CONTEXT_LEARNER_ROLE, Policies::Lti::TEACHER_ROLES.first]}
    jwt = create_jwt_and_stub(payload)
    post '/lti/v1/authenticate', params: {id_token: jwt, state: @state}

    expected = {
      lti_provider_name: "canvas_cloud",
      new_cta_type: "new",
      user_type: "teacher",
    }

    assert_equal expected, session[:lms_landing]
    assert_template 'lti/v1/account_linking/landing'
  end

  describe '#sync_course' do
    subject(:sync_course) {get '/lti/v1/sync_course', params: params}
    let(:params) {{lti_integration_id: integration.id, deployment_id: lti_deployment.id, context_id: lti_course.context_id, rlid: lti_course.resource_link_id, nrps_url: lti_course.nrps_url}}
    let(:user) {create(:teacher, :with_lti_auth)}
    let(:integration) {user.lti_user_identities.first.lti_integration}
    let(:lti_deployment) do
      create(:lti_deployment, lti_integration: integration).tap do |deployment|
        user.lti_user_identities.first.lti_deployments << deployment
      end
    end
    let(:lti_course) {create(:lti_course, lti_integration: integration, context_id: SecureRandom.alphanumeric(10), resource_link_id: SecureRandom.alphanumeric(10), nrps_url: 'https://example.com/nrps')}
    let(:issuer_accepts_resource_link) {true}

    context 'when student' do
      let(:user) {create(:student, :with_lti_auth)}

      it 'redirects to homepage without syncing' do
        sign_in user
        sync_course
        assert_response :redirect
        assert_equal home_path, '/' + @response.redirect_url.split('/').last
      end
    end

    context 'when section code is blank and required param missing' do
      let(:params) {{lti_integration_id: nil, deployment_id: nil, context_id: nil, rlid: nil, nrps_url: nil}}

      it 'returns bad request' do
        sign_in user
        sync_course
        assert_response :bad_request
      end

      it 'should call render_sync_course_error with appropriate message' do
        sign_in user
        LtiV1Controller.any_instance.expects(:render_sync_course_error).with("Missing lti_integration_id.", :bad_request, 'missing_param')
        sync_course
      end
    end

    context 'when context or nrps_url is missing' do
      let(:params) {{lti_integration_id: integration.id, deployment_id: lti_deployment.id, context_id: nil, rlid: lti_course.resource_link_id, nrps_url: nil}}

      it 'redirects to homepage without syncing' do
        sign_in user
        sync_course
        assert_response :redirect
        assert_equal home_path, '/' + @response.redirect_url.split('/').last
      end
    end

    context 'when request reaches roster sync' do
      let(:membership_response) {{}}
      let(:sync_course_result) {@sync_course_result_with_changes}

      before do
        Clients::LtiAdvantageClient.any_instance.
          expects(:get_context_membership).
          with(params[:nrps_url], params[:rlid]).
          returns(membership_response)
        Services::Lti.expects(:parse_nrps_response).returns(@parsed_nrps_sections)
        Services::Lti.expects(:sync_course_roster).returns(sync_course_result)
      end

      it 'syncs course and shows confirmation page' do
        sign_in user
        sync_course
        assert_response :ok
      end

      context 'when resource link ID has changed' do
        let(:new_resource_id) {SecureRandom.alphanumeric(10)}
        let(:params) {{lti_integration_id: integration.id, deployment_id: lti_deployment.id, context_id: lti_course.context_id, rlid: new_resource_id, nrps_url: lti_course.nrps_url}}

        it 'updates the LtiCourse resource link ID' do
          sign_in user
          sync_course
          lti_course.reload
          assert_response :ok
          assert_equal new_resource_id, lti_course.resource_link_id
        end
      end

      context 'when no changes to sync' do
        let(:sync_course_result) {@sync_course_result_no_changes}

        it 'redirects to homepage' do
          sign_in user
          sync_course
          assert_response :redirect
          assert_equal home_path, '/' + @response.redirect_url.split('/').last
        end
      end

      context 'when called as json' do
        subject(:sync_course) {get '/lti/v1/sync_course', params: params, as: :json}
        let(:lti_course) {nil}
        let(:sync_course_result) {@sync_course_result_no_changes}
        let(:params) {{lti_integration_id: integration.id, deployment_id: lti_deployment.id, context_id: SecureRandom.alphanumeric(10), rlid: SecureRandom.alphanumeric(10), nrps_url: 'https://example.com/nrps'}}

        it 'returns synced course sections data' do
          sign_in user

          assert_difference 'LtiCourse.count' do
            sync_course
          end

          assert_response :ok
          assert_equal @sync_course_result_no_changes.to_json, @response.body
        end
      end

      context 'when non-rlid issuer' do
        subject(:sync_course) {get '/lti/v1/sync_course', params: params, as: :json}
        let(:issuer_accepts_resource_link) {false}

        it 'does not validate the NRPS response' do
          Policies::Lti.expects(:issuer_accepts_resource_link?).with(integration.issuer).returns(issuer_accepts_resource_link)
          Services::Lti::NRPSResponseValidator.expects(:call).never

          sign_in user

          assert_no_difference 'LtiCourse.count' do
            sync_course
          end
          assert_response :ok
        end
      end
    end

    context 'when Canvas NRPS response JSON is invalid' do
      subject(:sync_course) {get '/lti/v1/sync_course', params: params, as: :json}
      let(:expected_nrps_response_error_1) {'error1'}
      let(:expected_nrps_response_error_2) {'error2'}
      let(:membership_response) {@parsed_nrps_sections}

      before do
        Clients::LtiAdvantageClient.
          any_instance.
          expects(:get_context_membership).
          with(lti_course.nrps_url, lti_course.resource_link_id).
          returns(membership_response)
      end

      it 'renders error page' do
        Policies::Lti.expects(:issuer_accepts_resource_link?).
          with(integration.issuer).
          returns(true)
        Services::Lti::NRPSResponseValidator.
          expects(:call).
          with(@parsed_nrps_sections).
          returns([expected_nrps_response_error_1, expected_nrps_response_error_2])

        Services::Lti.expects(:parse_nrps_response).never
        Services::Lti.expects(:sync_course_roster).never

        sign_in user

        assert_no_difference 'LtiCourse.count' do
          sync_course
        end

        assert_response :unprocessable_entity
        assert_match expected_nrps_response_error_1, @response.body
        assert_match expected_nrps_response_error_2, @response.body
      end
    end

    context 'when caller is not associated with the integration' do
      let(:other_user) {create(:teacher, :with_lti_auth)}

      it 'returns unauthorized' do
        sign_in other_user
        sync_course
        assert_response :forbidden
      end

      it 'does not attempt to call NRPS or sync' do
        sign_in other_user
        Clients::LtiAdvantageClient.any_instance.expects(:get_context_membership).never
        Services::Lti.expects(:parse_nrps_response).never
        Services::Lti.expects(:sync_course_roster).never
        sync_course
      end
    end

    context 'when user is not associated with the deployment' do
      let(:unlinked_deployment) {create(:lti_deployment, lti_integration: integration)}
      let(:params) {{lti_integration_id: integration.id, deployment_id: unlinked_deployment.id, context_id: lti_course.context_id, rlid: lti_course.resource_link_id, nrps_url: lti_course.nrps_url}}

      it 'returns forbidden' do
        sign_in user
        sync_course
        assert_response :forbidden
      end

      it 'does not attempt to call NRPS or sync' do
        sign_in user
        Clients::LtiAdvantageClient.any_instance.expects(:get_context_membership).never
        Services::Lti.expects(:parse_nrps_response).never
        Services::Lti.expects(:sync_course_roster).never
        sync_course
      end
    end

    context 'when another sync of the course holds the lock' do
      before do
        Clients::LtiAdvantageClient.any_instance.
          expects(:get_context_membership).
          with(params[:nrps_url], params[:rlid]).
          returns({})
        Services::Lti.expects(:parse_nrps_response).returns(@parsed_nrps_sections)
        LtiCourse.any_instance.stubs(:lock!).with('FOR UPDATE NOWAIT').raises(lock_nowait_error)
      end

      it 'returns conflict without syncing or reporting an error' do
        Services::Lti.expects(:sync_course_roster).never
        Observability::Errors.expects(:report).never

        sign_in user
        sync_course

        assert_response :conflict
      end

      context 'when requesting JSON' do
        subject(:sync_course) {get '/lti/v1/sync_course', params: params, as: :json}

        it 'returns the sync_in_progress error' do
          sign_in user
          sync_course

          assert_response :conflict
          assert_equal 'sync_in_progress', response.parsed_body['error']
        end
      end
    end

    context 'when the course lock fails for another reason' do
      before do
        Clients::LtiAdvantageClient.any_instance.
          expects(:get_context_membership).
          with(params[:nrps_url], params[:rlid]).
          returns({})
        Services::Lti.expects(:parse_nrps_response).returns(@parsed_nrps_sections)
        LtiCourse.any_instance.stubs(:lock!).raises(ActiveRecord::StatementInvalid, 'other')
      end

      it 'does not treat it as a sync in progress' do
        sign_in user
        sync_course

        assert_response :internal_server_error
      end
    end

    context 'when sync raises during transaction' do
      let(:lti_course) do
        create(
          :lti_course,
          lti_integration: integration,
          lti_deployment: lti_deployment,
          context_id: SecureRandom.uuid,
          resource_link_id: SecureRandom.uuid,
          nrps_url: 'https://example.com/nrps'
        )
      end

      before do
        user.lti_user_identities.find_by(lti_integration: integration).update!(
          subject: 'f2a16942-ed81-4c98-96dc-5cac16e354ec'
        )
        Clients::LtiAdvantageClient.any_instance.
          expects(:get_context_membership).
          with(lti_course.nrps_url, lti_course.resource_link_id)
        Services::Lti.expects(:parse_nrps_response).returns(@parsed_nrps_sections)
        Services::Lti.expects(:sync_section_roster).raises(Exception, 'sync error')
      end

      it 'returns internal server error and rolls back section creation' do
        sign_in user
        sync_course
        assert_empty lti_course.reload.lti_sections
        assert_response :internal_server_error
      end
    end
  end

  test 'sync - should be able to sync from a section code' do
    user = create(:teacher, :with_lti_auth)
    sign_in user
    lti_integration = create(:lti_integration)
    lti_course = create(:lti_course, lti_integration: lti_integration, context_id: SecureRandom.uuid, resource_link_id: SecureRandom.uuid, nrps_url: 'https://example.com/nrps')
    lti_section = create(:lti_section, lti_course: lti_course)
    Clients::LtiAdvantageClient.any_instance.expects(:get_context_membership).with(lti_course.nrps_url, lti_course.resource_link_id).returns({})
    Services::Lti.expects(:parse_nrps_response).returns(@parsed_nrps_sections)
    Services::Lti.expects(:sync_course_roster).returns(@sync_course_result_with_changes)

    get '/lti/v1/sync_course', params: {section_code: lti_section.section.code}
    assert_response :ok
  end

  test 'attempting to sync a section with no LTI course should return a 400' do
    user = create(:teacher, :with_lti_auth)
    sign_in user

    get '/lti/v1/sync_course', params: {section_code: 'bad-section-code'}
    assert_response :bad_request
  end

  test 'attempting to sync a section with a missing LTI integration should return a 400' do
    user = create(:teacher, :with_lti_auth)
    sign_in user
    bad_params = {lti_integration_id: 'foo', deployment_id: 'bar', context_id: 'baz', rlid: 'qux', nrps_url: 'quux'}
    get '/lti/v1/sync_course', params: bad_params
    assert_response :bad_request
  end

  test 'upgrade_account - throws unauthorized if user is not logged in' do
    post '/lti/v1/upgrade_account'

    assert_response :unauthorized
  end

  test 'upgrade_account - throws bad request if missing email' do
    user = create(:student)
    sign_in user

    post '/lti/v1/upgrade_account'
    assert_response :bad_request
  end

  test 'upgrade_account - upgrades current user to teacher' do
    user = create(:student, :with_lti_auth)
    sign_in user
    post '/lti/v1/upgrade_account', params: {email: 'test-teacher@code.org'}

    assert_response :ok
    user = User.find(user.id)
    assert_equal User::TYPE_TEACHER, user.user_type
    assert_equal true, user.lti_roster_sync_enabled
  end

  test 'should not sync if the user has roster sync disabled' do
    user = create(:teacher, :with_lti_auth)
    user.lti_roster_sync_enabled = false
    user.save!
    sign_in user
    lti_integration = create(:lti_integration)
    lti_course = create(:lti_course, lti_integration: lti_integration, context_id: SecureRandom.uuid, resource_link_id: SecureRandom.uuid, nrps_url: 'https://example.com/nrps')
    Clients::LtiAdvantageClient.any_instance.expects(:get_context_membership).never
    Services::Lti.expects(:parse_nrps_response).never
    Services::Lti.expects(:sync_course_roster).never

    get '/lti/v1/sync_course', params: {
      lti_integration_id: lti_integration.id,
      deployment_id: lti_course.lti_deployment_id,
      context_id: lti_course.context_id,
      rlid: lti_course.resource_link_id,
      nrps_url: lti_course.nrps_url,
    }

    assert_response :redirect
  end

  # Ruby sets an exception's cause only when raising it.
  private def lock_nowait_error
    raise Mysql2::Error.new('lock held', nil, LtiV1Controller::ER_LOCK_NOWAIT)
  rescue Mysql2::Error
    begin
      raise ActiveRecord::StatementInvalid, 'NOWAIT'
    rescue ActiveRecord::StatementInvalid => exception
      exception
    end
  end

  # Create a user with an auth option matching the given JWT.
  # Useful for bypassing the landing/linking flow.
  private def create_preexisting_user(jwt_payload, user_type = User::TYPE_TEACHER)
    user = user_type == User::TYPE_TEACHER ? create(:teacher) : create(:student)
    user.update(lms_landing_opted_out: true)
    ao = AuthenticationOption.new(
      user: user,
      email: Services::Lti.get_claim(jwt_payload, :email),
      credential_type: AuthenticationOption::LTI_V1,
      authentication_id: Services::Lti::AuthIdGenerator.new(jwt_payload).call
    )
    ao.save!
    user_identity = LtiUserIdentity.new(
      user_id: user.id,
      lti_integration_id: @integration.id,
      subject: @subject,
    )
    user_identity.save!

    user
  end
end
