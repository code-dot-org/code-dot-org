require_relative '../../test_helper'
require 'cdo/cloud_formation/stack_template'
require 'base64'
require 'json'
require 'open3'
require 'yaml'

# Exercises aws/cloudformation/edge-auth.js.erb under Node with a stand-in KeyValueStore.
class TestEdgeAuthFunction < Minitest::Test
  HARNESS = aws_dir('cloudformation/test/cloudfront_function_harness.js')
  CURRENT = "Basic #{Base64.strict_encode64('engineer:current-pass')}".freeze
  PREVIOUS = "Basic #{Base64.strict_encode64('engineer:previous-pass')}".freeze
  WRONG = "Basic #{Base64.strict_encode64('engineer:wrong')}".freeze
  BOTH = {'currentAuthB64' => CURRENT, 'previousAuthB64' => PREVIOUS}.freeze

  def self.template
    @template ||= Cdo::CloudFormation::StackTemplate.new(filename: 'edge-auth.yml.erb', stack_name: 'edge-auth')
  end

  def self.source(normalize_accept_language)
    @source ||= {}
    @source[normalize_accept_language] ||= Dir.chdir(aws_dir('cloudformation')) do
      template.send(:erb_file, 'edge-auth.js.erb', normalize_accept_language: normalize_accept_language)
    end
  end

  # The AcceptLanguage function as deployed (hardcoded in lambda.yml.erb pending INF-1734).
  def self.live_accept_language_source
    line = File.read(aws_dir('cloudformation/lambda.yml.erb'))[/^\s*FunctionCode: ".*"$/]
    YAML.safe_load(line.strip)['FunctionCode']
  end

  def run_function(requests, store: {data: BOTH}, normalize: false, source: nil)
    input = {source: source || self.class.source(normalize), store: store, requests: requests}.to_json
    output, error, status = Open3.capture3('node', HARNESS, stdin_data: input)
    assert status.success?, error
    JSON.parse(output)
  end

  def run_one(request, **options)
    run_function([request], **options).first
  end

  def auth(value)
    {'authorization' => {'value' => value}}
  end

  def assert_forwarded(result)
    refute result.key?('statusCode'), "expected the request to be forwarded, got #{result['statusCode']}"
  end

  def assert_status(status, result)
    assert_equal status, result['statusCode']
    assert_equal 'no-store', result.dig('headers', 'cache-control', 'value')
  end

  def test_missing_credential_is_challenged
    result = run_one({})
    assert_status 401, result
    assert_match(/\ABasic realm=/, result.dig('headers', 'www-authenticate', 'value'))
  end

  def test_trusted_source_requires_an_exact_distribution_host_and_peer_address
    host = 'adhoc-example-studio.cdn-code.org'
    key = "trusted-source/PILOT/#{host}/192.0.2.1"
    request = {headers: {'host' => {value: host}}}
    data = BOTH.merge(key => 'enabled')
    [false, true].each do |normalize|
      results = run_function([request, request.merge(viewerIp: '192.0.2.2'), request.merge(distributionId: 'OTHER')], store: {data: data}, normalize: normalize)
      assert_forwarded results.first
      results.drop(1).each {|result| assert_status 401, result}
    end
    assert_status 503, run_one(request, store: {data: {key => 'enabled'}})
    assert_status 401, run_one(request, store: {data: data, failing: [key]})
    assert_forwarded run_one(request.merge(headers: request[:headers].merge(auth(CURRENT))), store: {data: data, failing: [key]})
  end

  def test_shared_studio_hosts_require_a_matching_source_entry
    %w[test-studio.code.org staging-studio.code.org levelbuilder-studio.code.org studio.code.org adhoc-bugcrowd-studio.cdn-code.org].each do |host|
      request = {headers: {'host' => {value: host}}}
      key = "trusted-source/PILOT/#{host}/192.0.2.1"
      result = run_one(request, store: {data: BOTH.merge(key => 'enabled')})
      if %w[test-studio.code.org staging-studio.code.org levelbuilder-studio.code.org].include?(host)
        assert_forwarded result
      else
        assert_status 401, result
      end
      assert_status 401, run_one(request)
    end
  end

  def test_incorrect_credential_is_rejected
    assert_status 401, run_one({headers: auth(WRONG)})
  end

  def test_current_credential_is_accepted_and_stripped
    result = run_one({headers: auth(CURRENT).merge('x-other' => {'value' => 'kept'})})
    assert_forwarded result
    refute result['headers'].key?('authorization')
    assert_equal 'kept', result.dig('headers', 'x-other', 'value')
  end

  def test_scheme_is_case_insensitive
    token = CURRENT.delete_prefix('Basic ')
    assert_forwarded run_one({headers: auth("basic #{token}")})
  end

  def test_previous_credential_is_accepted
    result = run_one({headers: auth(PREVIOUS)})
    assert_forwarded result
    refute result['headers'].key?('authorization')
  end

  def test_initial_setup_without_previous_credential
    store = {data: {'currentAuthB64' => CURRENT}}
    results = run_function([{headers: auth(CURRENT)}, {headers: auth(WRONG)}, {}], store: store)
    assert_forwarded results[0]
    assert_status 401, results[1]
    assert_status 401, results[2]
  end

  def test_empty_stored_values_never_authorize
    store = {data: {'currentAuthB64' => '', 'previousAuthB64' => ''}}
    results = run_function(
      [{}, {headers: auth('')}, {headers: auth('Basic ')}, {headers: auth(CURRENT)}, {cookies: {'cdo_edge_auth' => {'value' => ''}}}],
      store: store
    )
    assert_status 401, results[0]
    assert_status 401, results[1]
    assert_status 401, results[2]
    assert_status 503, results[3]
    assert_status 401, results[4]
  end

  def test_empty_previous_value_is_ignored
    store = {data: {'currentAuthB64' => CURRENT, 'previousAuthB64' => ''}}
    results = run_function([{headers: auth(CURRENT)}, {headers: auth('Basic ')}, {}], store: store)
    assert_forwarded results[0]
    assert_status 401, results[1]
    assert_status 401, results[2]
  end

  def test_malformed_current_value_fails_closed
    store = {data: {'currentAuthB64' => 'engineer:current-pass'}}
    assert_status 503, run_one({headers: auth('Basic engineer:current-pass')}, store: store)
  end

  def test_missing_current_key_fails_closed
    store = {data: {'previousAuthB64' => PREVIOUS}}
    assert_status 503, run_one({headers: auth(PREVIOUS)}, store: store)
  end

  def test_store_failure_fails_closed
    store = {data: BOTH, failing: ['*']}
    result = run_one({headers: auth(CURRENT)}, store: store)
    assert_status 503, result
    refute result['headers'].key?('www-authenticate')
  end

  def test_previous_key_failure_does_not_block_current_credential
    store = {data: BOTH, failing: ['previousAuthB64']}
    results = run_function([{headers: auth(CURRENT)}, {headers: auth(PREVIOUS)}], store: store)
    assert_forwarded results[0]
    assert_status 503, results[1]
  end

  def test_cookie_credential_is_accepted_and_removed
    token = CURRENT.delete_prefix('Basic ')
    result = run_one(
      {
        headers: auth('Bearer caller-token'),
        cookies: {'cdo_edge_auth' => {'value' => token}, 'other' => {'value' => 'kept'}},
      }
    )
    assert_forwarded result
    assert_equal 'Bearer caller-token', result.dig('headers', 'authorization', 'value')
    refute result['cookies'].key?('cdo_edge_auth')
    assert_equal 'kept', result.dig('cookies', 'other', 'value')
  end

  def test_incorrect_cookie_is_rejected
    assert_status 401, run_one({cookies: {'cdo_edge_auth' => {'value' => WRONG.delete_prefix('Basic ')}}})
  end

  def test_health_check_is_the_only_exempt_path
    results = run_function(
      [
        {uri: '/health_check'},
        {method: 'HEAD', uri: '/health_check'},
        {method: 'POST', uri: '/health_check'},
        {uri: '/health_check/extra'},
        {uri: '/healthcheck'},
        {uri: '/api/health_check'},
      ],
      store: {data: {}, failing: ['*']}
    )
    assert_forwarded results[0]
    assert_forwarded results[1]
    results[2..].each {|result| assert_status 401, result}
  end

  def test_only_cors_preflight_is_exempt
    preflight = {
      'origin' => {'value' => 'https://staging.code.org'},
      'access-control-request-method' => {'value' => 'POST'},
    }
    results = run_function(
      [
        {method: 'OPTIONS', uri: '/api/v1/users/current', headers: preflight},
        {method: 'OPTIONS', uri: '/api/v1/users/current', headers: preflight.slice('origin')},
        {method: 'GET', uri: '/api/v1/users/current', headers: preflight},
      ]
    )
    assert_forwarded results[0]
    assert_status 401, results[1]
    assert_status 401, results[2]
  end

  def test_gate_without_language_variant_leaves_accept_language_alone
    result = run_one({headers: auth(CURRENT).merge('accept-language' => {'value' => 'fr-CA,fr;q=0.9'})})
    assert_equal 'fr-CA,fr;q=0.9', result.dig('headers', 'accept-language', 'value')
  end

  def test_language_variant_matches_deployed_accept_language_function
    cases = [
      {}, {'accept-language' => 'en-US,en;q=0.9'}, {'accept-language' => 'fr-CA,fr;q=0.9,en;q=0.8'},
      {'accept-language' => 'es-MX'}, {'accept-language' => 'zh-TW,zh;q=0.9'}, {'accept-language' => 'pt-BR'},
      {'accept-language' => 'nl-BE,nl;q=0.8'}, {'accept-language' => 'xx-YY,de;q=0.1'}, {'accept-language' => '*'},
      {'accept-language' => 'en;q=0,fr;q=0.5'}, {'accept-language' => 'EN-gb'}, {'accept-language' => 'garbage;;,'},
      {'accept-language' => 'ko-KR;q=0.2, ja-JP;q=0.3'}, {'accept-language' => 'de-DE', 'language_' => 'es-MX'},
      {'language_' => 'ar-SA'}, {'language_' => ''},
    ]
    requests = cases.map do |c|
      headers = c.key?('accept-language') ? {'accept-language' => {'value' => c['accept-language']}} : {}
      cookies = c.key?('language_') ? {'language_' => {'value' => c['language_']}} : {}
      {headers: headers, cookies: cookies}
    end
    gated = run_function(requests.map {|r| r.merge(headers: r[:headers].merge(auth(CURRENT)))}, normalize: true)
    live = run_function(requests, source: self.class.live_accept_language_source)
    cases.each_with_index do |c, i|
      assert_forwarded gated[i]
      assert_equal live[i].dig('headers', 'accept-language'), gated[i].dig('headers', 'accept-language'), c.inspect
    end
  end

  def test_language_variant_normalizes_exempt_requests_too
    result = run_one({uri: '/health_check', headers: {'accept-language' => {'value' => 'fr-FR'}}}, normalize: true)
    assert_equal 'fr-fr', result.dig('headers', 'accept-language', 'value')
  end

  def test_gate_tags_match_deployed_function
    live = JSON.parse(self.class.live_accept_language_source[/var tags=(\[[^\]]*\])/, 1])
    assert_equal live, JSON.parse(File.read(aws_dir('cloudformation/partials/accept_language_tags.json')))
  end

  def test_stack_template
    template = Dir.chdir(aws_dir('cloudformation')) {self.class.template.render}
    resources = YAML.safe_load(template.gsub(/!ImportValue (\S+)/, '{"Fn::ImportValue": "\1"}'), permitted_classes: [Date])['Resources']
    assert_equal %w(EdgeAuthAcceptLanguageFunction EdgeAuthFunction), resources.keys.sort
    resources.each_value do |resource|
      config = resource.dig('Properties', 'FunctionConfig')
      assert_equal 'cloudfront-js-2.0', config['Runtime']
      assert_equal [{'KeyValueStoreARN' => {'Fn::ImportValue' => 'EdgeAuth-KVSArn'}}], config['KeyValueStoreAssociations']
      assert_operator resource.dig('Properties', 'FunctionCode').bytesize, :<=, Cdo::CloudFormation::Lambda::FUNCTION_MAX
    end
  end
end
