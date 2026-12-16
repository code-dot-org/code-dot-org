require_relative '../../test_helper'
require 'cdo/cloud_formation/cdo_app'

module Cdo
  module CloudFormation
    class CdoAppTest < Minitest::Test
      def setup
        # Create a mock object that acts like CdoApp
        @app = Minitest::Mock.new
      end

      def test_s3_bucket_namespace_production
        # Create an instance with dummy options
        # We need to stub logic that CdoApp uses, or subclass it for testing.
        # Since CdoApp inherits from StackTemplate and does a lot of initialization,
        # it might be easier to just include the module if it was a module, but it's a class.

        # Testing strategy: Subclass CdoApp or just test the method logic by mocking.
        # Let's instantiate CdoApp with minimal options and stub studio_subdomain.

        # We'll use a test subclass to avoid side effects of initialize
        test_class = Class.new(CdoApp) do
          # rubocop:disable Style/RedundantInitialize
          def initialize
            # Skip initialization side effects
          end
          # rubocop:enable Style/RedundantInitialize
          attr_accessor :studio_subdomain
        end

        app = test_class.new

        app.studio_subdomain = 'studio.code.org'
        assert_equal 'org.code.studio', app.s3_bucket_namespace

        app.studio_subdomain = 'test-studio.code.org'
        assert_equal 'org.code.test-studio', app.s3_bucket_namespace

        app.studio_subdomain = 'adhoc.test.code.org'
        assert_equal 'org.code.test.adhoc', app.s3_bucket_namespace
      end

      # CdoApp without the AWS and git side effects of #initialize.
      class EdgeAuthApp < CdoApp
        attr_reader :options, :stack_name

        # rubocop:disable Lint/MissingSuper
        def initialize(env, **options)
          @env = env
          @stack_name = 'adhoc-example'
          @options = OpenStruct.new(options)
        end
        # rubocop:enable Lint/MissingSuper

        def rack_env
          @env
        end

        def decide
          send(:apply_edge_auth_defaults!)
          edge_auth?
        end
      end

      def test_edge_auth_is_opt_in_for_supported_stacks_with_a_cdn
        %i[production levelbuilder staging test development adhoc].each do |env|
          refute EdgeAuthApp.new(env, cdn_enabled: true).decide
          enabled = EdgeAuthApp.new(env, cdn_enabled: true, edge_auth: true)
          if %i[levelbuilder staging test adhoc].include?(env)
            assert enabled.decide
          else
            assert_raises(RuntimeError) {enabled.decide}
          end
        end
        assert EdgeAuthApp.new(:adhoc, cdn_enabled: true, edge_auth: true).decide
        assert_raises(RuntimeError) {EdgeAuthApp.new(:adhoc, cdn_enabled: false, edge_auth: true).decide}
        research = EdgeAuthApp.new(:adhoc, cdn_enabled: true, edge_auth: true)
        research.instance_variable_set(:@stack_name, 'adhoc-bugcrowd')
        assert_raises(RuntimeError) {research.decide}
      end

      def test_parse_flag
        assert_nil CdoApp.parse_flag(nil)
        %w(1 true TRUE on yes).each {|value| assert_equal true, CdoApp.parse_flag(value), value}
        ['0', 'false', 'off', 'no', '', ' '].each {|value| assert_equal false, CdoApp.parse_flag(value), value}
        assert_equal false, CdoApp.parse_flag(false)
      end
    end
  end
end
