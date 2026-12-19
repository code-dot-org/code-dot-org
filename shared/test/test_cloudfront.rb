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

  def test_vpc_origin_changes_only_application_transport
    args = [:dashboard, 'original.example.org', ['studio.example.org']]
    original = JSON.parse(AWS::CloudFront.distribution_config(*args))
    migrated = JSON.parse(AWS::CloudFront.distribution_config(*args, private_origin_domain: 'private.example.org'))
    assert_equal original.except('Origins'), migrated.except('Origins')
    assert_equal original['Origins'].size, migrated['Origins'].size
    original['Origins'].zip(migrated['Origins']).each do |before, after|
      if before.key?('S3OriginConfig')
        assert_equal before, after
        next
      end
      condition, private_route, public_route = after.fetch('Fn::If')
      assert_equal 'UsePrivateOrigin', condition
      assert_equal before, public_route
      assert_equal before.except('DomainName', 'CustomOriginConfig', 'OriginShield'), private_route.except('DomainName', 'VpcOriginConfig')
      assert_equal 'private.example.org', private_route.fetch('DomainName')
      assert_equal before.dig('CustomOriginConfig', 'OriginReadTimeout'), private_route.dig('VpcOriginConfig', 'OriginReadTimeout')
      assert_equal ['PrivateVpcOrigin', 'Id'], private_route.dig('VpcOriginConfig', 'VpcOriginId', 'Fn::GetAtt')
    end
  end
end
