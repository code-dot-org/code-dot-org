require_relative '../test_helper'
require 'cdo/edge_auth'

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
end
