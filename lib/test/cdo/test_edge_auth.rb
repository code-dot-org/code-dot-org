require_relative '../test_helper'
require 'cdo/edge_auth'
require 'webmock/minitest'

class TestEdgeAuth < Minitest::Test
  def test_parse
    credential = Cdo::EdgeAuth.parse('engineer:pass:with:colons')
    assert_equal 'engineer', credential.username
    assert_equal 'pass:with:colons', credential.password
    assert_equal "Basic #{Base64.strict_encode64('engineer:pass:with:colons')}", credential.authorization_header
    assert_equal({'EDGE_AUTH_USERNAME' => 'engineer', 'EDGE_AUTH_PASSWORD' => 'pass:with:colons'}, credential.env)
  end

  def test_parse_rejects_incomplete_values
    [nil, '', 'engineer', 'engineer:', ':pass'].each do |value|
      assert_nil Cdo::EdgeAuth.parse(value), value.inspect
    end
  end

  def test_inspect_hides_password
    credential = Cdo::EdgeAuth.parse('engineer:hunter2')
    refute_includes credential.inspect, 'hunter2'
    refute_includes credential.to_s, 'hunter2'
  end

  def test_unconfigured_environment_has_no_credential
    CDO.stubs(:edge_auth_credential).returns(nil)
    assert_nil Cdo::EdgeAuth.credential
    assert_equal({}, Cdo::EdgeAuth.env)
  end

  def test_missing_secret_means_no_credential
    require 'aws-sdk-secretsmanager'
    not_found = Aws::SecretsManager::Errors::ResourceNotFoundException.new(nil, 'not found')
    CDO.stubs(:edge_auth_credential).raises(not_found)
    assert_nil Cdo::EdgeAuth.credential
  end

  def test_other_secret_failures_propagate
    CDO.stubs(:edge_auth_credential).raises(RuntimeError, 'AccessDenied')
    assert_raises(RuntimeError) {Cdo::EdgeAuth.credential}
  end

  def test_gated_hosts
    %w[
      test-studio.code.org
      staging-studio.code.org
      levelbuilder-studio.code.org
      LEVELBUILDER-STUDIO.code.org
      adhoc-my-branch-studio.cdn-code.org
    ].each {|host| assert Cdo::EdgeAuth.gated_host?(host), host}
    [
      nil,
      'studio.code.org',
      'code.org',
      'test.code.org',
      'staging.code.org',
      'localhost-studio.code.org',
      'test-studio.code.org.attacker.example',
      'eviltest-studio.code.org',
      'adhoc-x-studio.cdn-code.org.attacker.example',
      'adhoc-x.cdn-code.org',
    ].each {|host| refute Cdo::EdgeAuth.gated_host?(host), host.inspect}
  end

  def test_headers_for_gated_https_urls_only
    CDO.stubs(:edge_auth_credential).returns('engineer:hunter2')
    expected = {'Authorization' => "Basic #{Base64.strict_encode64('engineer:hunter2')}"}
    assert_equal expected, Cdo::EdgeAuth.headers_for('https://test-studio.code.org/v3/assets/x/y.png')
    assert_equal expected, Cdo::EdgeAuth.headers_for(URI('https://adhoc-a-studio.cdn-code.org/'))
    [
      'http://test-studio.code.org/',
      'https://studio.code.org/',
      'https://example.com/',
      'https://user@test-studio.code.org.attacker.example/',
      'not a url',
      nil,
    ].each {|url| assert_equal({}, Cdo::EdgeAuth.headers_for(url), url.inspect)}
  end

  def test_cookie_for
    CDO.stubs(:edge_auth_credential).returns('engineer:hunter2')
    assert_equal "cdo_edge_auth=#{Base64.strict_encode64('engineer:hunter2')}",
      Cdo::EdgeAuth.cookie_for('https://test-studio.code.org/api/test/ai_proxy')
    assert_nil Cdo::EdgeAuth.cookie_for('https://api.openai.com/v1/chat/completions')
  end

  def test_nothing_without_a_credential
    CDO.stubs(:edge_auth_credential).returns(nil)
    assert_equal({}, Cdo::EdgeAuth.headers_for('https://test-studio.code.org/'))
    assert_nil Cdo::EdgeAuth.cookie_for('https://test-studio.code.org/')
  end

  def test_production_never_sends_the_credential
    CDO.stubs(:edge_auth_credential).returns('engineer:hunter2')
    CDO.stubs(:rack_env?).with(:production).returns(true)
    assert_equal({}, Cdo::EdgeAuth.headers_for('https://levelbuilder-studio.code.org/'))
  end

  def test_open_uri_sends_the_credential_per_hop
    CDO.stubs(:edge_auth_credential).returns('engineer:hunter2')
    gated = 'https://staging-studio.code.org/curriculum/a.pdf'
    other = 'https://cdo-curriculum.s3.amazonaws.com/a.pdf'
    stub_request(:get, gated).
      with(headers: {'Authorization' => "Basic #{Base64.strict_encode64('engineer:hunter2')}"}).
      to_return(status: 302, headers: {'Location' => other})
    stub_request(:get, other).to_return(body: 'pdf bytes')
    assert_equal 'pdf bytes', Cdo::EdgeAuth.open_uri(gated).read
    assert_requested(:get, other) {|request| !request.headers.key?('Authorization')}
  end

  def test_open_uri_redirect_limit
    stub_request(:get, 'https://example.com/loop').to_return(status: 302, headers: {'Location' => 'https://example.com/loop'})
    assert_raises(OpenURI::HTTPRedirect) {Cdo::EdgeAuth.open_uri('https://example.com/loop')}
  end
end
