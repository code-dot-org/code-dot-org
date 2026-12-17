require_relative 'test_helper'
require 'cdo/aws/cloudfront'

class TestCloudFront < Minitest::Test
  # Ensures that the cache configuration does not exceed CloudFront distribution limits.
  # 60 Cache behaviors per distribution (Updated from 25 through special request).
  # Ref: http://docs.aws.amazon.com/general/latest/gr/aws_service_limits.html#limits_cloudfront
  def test_cloudfront_limits
    # +1 to include the default cache behavior in the count.
    distribution_config = AWS::CloudFront.distribution_config(
      :dashboard,
      AWS::CloudFront::CONFIG[:dashboard][:origin],
      AWS::CloudFront::CONFIG[:dashboard][:aliases]
    )
    behavior_count = JSON.parse(distribution_config)['CacheBehaviors'].length + 1
    assert behavior_count <= 60, "dashboard has #{behavior_count} cache behaviors (max is 60)"
  end

  def behaviors(edge_auth:)
    config = JSON.parse(
      AWS::CloudFront.distribution_config(
        :dashboard,
        AWS::CloudFront::CONFIG[:dashboard][:origin],
        AWS::CloudFront::CONFIG[:dashboard][:aliases],
        edge_auth: edge_auth
      )
    )
    [config['DefaultCacheBehavior'], *config['CacheBehaviors']]
  end

  def function_names(behavior)
    behavior['FunctionAssociations'].map {|association| association.dig('FunctionARN', 'Fn::Sub')[%r{function/(\w+)\z}, 1]}
  end

  def test_edge_auth_replaces_each_viewer_request_function
    ungated = behaviors(edge_auth: false)
    gated = behaviors(edge_auth: true)
    assert_equal ungated.length, gated.length
    ungated.zip(gated).each do |before, after|
      name = function_names(before) == ['AcceptLanguage'] ? 'language' : 'default'
      assert_empty function_names(after)
      viewer, *other = after.fetch('LambdaFunctionAssociations')
      assert_equal({'EventType' => 'viewer-request', 'LambdaFunctionARN' => "{{resolve:ssm:/studio/edge-auth/#{name}-version}}"}, viewer)
      assert_equal before.fetch('LambdaFunctionAssociations'), other
      assert_equal before.except('FunctionAssociations', 'LambdaFunctionAssociations'), after.except('FunctionAssociations', 'LambdaFunctionAssociations')
    end
  end

  def test_ungated_distribution_has_no_edge_auth
    names = behaviors(edge_auth: false).flat_map {|behavior| function_names(behavior)}
    assert_includes names, 'AcceptLanguage'
    refute(names.any? {|name| name.start_with?('EdgeAuth')})
  end

  def test_edge_auth_is_refused_on_production
    CDO.stubs(:rack_env).returns(:production)
    assert_raises(RuntimeError) {behaviors(edge_auth: true)}
  end
end
