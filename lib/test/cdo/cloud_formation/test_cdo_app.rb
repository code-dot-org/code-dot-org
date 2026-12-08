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

        def decide(existing_stack: false)
          send(:apply_edge_auth_defaults!, existing_stack: existing_stack)
          edge_auth?
        end
      end

      def edge_auth_for(env, existing_stack: false, **options)
        EdgeAuthApp.new(env, cdn_enabled: true, **options).decide(existing_stack: existing_stack)
      end

      def test_edge_auth_covers_internal_environments_by_default
        %i[levelbuilder test staging adhoc].each do |env|
          assert edge_auth_for(env), env
        end
      end

      def test_edge_auth_never_covers_production
        refute edge_auth_for(:production)
        refute edge_auth_for(:development)
        assert_raises(RuntimeError) {edge_auth_for(:production, edge_auth: true)}
      end

      def test_adhoc_may_opt_out_explicitly
        app = EdgeAuthApp.new(:adhoc, cdn_enabled: true, edge_auth: false)
        refute app.decide
        assert_equal false, app.options.edge_auth
      end

      def test_opt_out_is_refused_outside_adhoc
        %i[levelbuilder test staging].each do |env|
          assert_raises(RuntimeError) {edge_auth_for(env, edge_auth: false)}
        end
      end

      def test_new_adhoc_without_cdn_is_refused_unless_opted_out
        assert_raises(RuntimeError) {EdgeAuthApp.new(:adhoc, cdn_enabled: false).decide}
        refute EdgeAuthApp.new(:adhoc, cdn_enabled: false, edge_auth: false).decide
      end

      def test_existing_adhoc_without_cdn_stays_ungated_with_warning
        app = EdgeAuthApp.new(:adhoc, cdn_enabled: false)
        refute app.decide(existing_stack: true)
        assert_equal true, app.options.edge_auth
        app.options.cdn_enabled = true
        assert app.edge_auth?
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
