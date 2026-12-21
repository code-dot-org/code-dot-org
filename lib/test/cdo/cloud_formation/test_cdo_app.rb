require_relative '../../test_helper'
require 'cdo/aws/cloud_formation'
require 'cdo/cloud_formation/cdo_app'
require 'cdo/cloud_formation/tail_logs'
require 'open3'

module Cdo
  module CloudFormation
    class AdhocTemplateTest < Minitest::Test
      def setup
        CDO.stubs(:rack_env).returns('adhoc')
        CDO.stubs(:hostedzone_id).returns('ZEXAMPLE')
        CdoApp.any_instance.stubs(:read_existing_stack_op_tags).returns({})
        Aws::STS::Client.stubs(:new).returns(stub(get_caller_identity: stub(arn: 'test-owner')))
      end

      def render_adhoc(frontends: true, alarms: false)
        app = CdoApp.new(
          filename: aws_dir('cloudformation/cloud_formation_stack.yml.erb'),
          stack_name: 'adhoc-example', branch: 'example', commit: 'abcde12345',
          frontends: frontends, database: frontends, cdn_enabled: true, alarms: alarms
        )
        app.dry_run = true
        app.stubs(:certificate_arn).returns('certificate')
        app.stubs(:cloudfront_config).returns('{}')
        YAML.safe_load(app.render, permitted_classes: [Date])
      end

      def test_full_stack_initializes_database_before_building_image
        template = render_adhoc
        resources = template.fetch('Resources')
        assert_equal 't3.2xlarge', template.dig('Parameters', 'DaemonInstanceType', 'Default')
        assert_equal 'Daemon', resources.dig('WebServerAMI', 'DependsOn')
        assert_equal 'WebServerAMI', resources.dig('AMICreateabcde', 'DependsOn')
        assert resources.key?('RedisGroup')
        refute(resources.values.any? {|resource| resource['Type'] == 'AWS::CloudWatch::Alarm'})

        statements = resources.dig('DaemonRole', 'Properties', 'Policies', 0, 'PolicyDocument', 'Statement')
        refresh = statements.find {|s| Array(s['Action']).include?('autoscaling:StartInstanceRefresh')}
        assert_equal 'arn:aws:autoscaling:${AWS::Region}:${AWS::AccountId}:autoScalingGroup:*:autoScalingGroupName/Frontends-${AWS::StackName}', refresh.fetch('Resource')

        %w[Daemon WebServerAMI].each do |server|
          script = resources.dig(server, 'Properties', 'UserData', 'Fn::Base64')
          signal = script[/^STATUS=FAILURE\n.*?^fi$/m]
          refute_nil signal
          assert_equal 'FAILURE', chef_status(signal, 1)
          assert_equal 'SUCCESS', chef_status(signal, 0)
        end
      end

      def test_failed_builder_reports_the_stage_and_allows_log_delivery
        script = render_adhoc.dig('Resources', 'WebServerAMI', 'Properties', 'UserData', 'Fn::Base64')
        signal = script[/^STATUS=FAILURE\n.*?^fi$/m]
        flush = script[/^if \[ "\$STATUS" = FAILURE \]; then\n.*?^fi$/m]
        refute_nil signal
        refute_nil flush
        assert_operator script.index(flush), :<, script.index('shutdown -h now')

        [[0, 0, nil], [11, 0, 'chef-cdo-app (exit 11)'], [0, 3, 'dashboard.service (exit 3)']].each do |chef, enable, failure|
          command = <<~BASH
            sudo() { return #{chef}; }
            systemctl() { return #{enable}; }
            sleep() { echo "sleep $1"; }
            #{signal}
            echo "$STATUS"
            #{flush}
          BASH
          out, err, status = Open3.capture3('bash', '-c', command)
          assert status.success?
          if failure
            assert_includes err, failure
            assert_equal "FAILURE\nsleep 30\n", out
          else
            assert_empty err
            assert_equal "SUCCESS\n", out
          end
        end
      end

      def chef_status(signal, exit_code)
        script = <<~BASH
          sudo() { return #{exit_code}; }
          systemctl() { return 0; }
          #{signal}
          printf '%s' "$STATUS"
        BASH
        Open3.capture2('bash', '-c', script).first
      end

      def test_create_preserves_ad_hocs_for_recovery
        app = stub(stack_name: 'adhoc-example', filename: 'example.yml')
        manager = AWS::CloudFormation.new(stack: app, preserve_failed_stack: true, log: Logger.new(nil))
        manager.expects(:stack_action).with(:create, {disable_rollback: true})
        manager.send(:apply_changes, {change_set_type: 'CREATE'}, 'change-set', :create)

        standard = AWS::CloudFormation.new(stack: app, log: Logger.new(nil))
        standard.expects(:stack_action).with(:create, {on_failure: 'DO_NOTHING'})
        standard.send(:apply_changes, {change_set_type: 'CREATE'}, 'change-set', :create)
      end

      def test_only_failed_updates_disable_rollback
        %w[CREATE_FAILED UPDATE_FAILED UPDATE_COMPLETE].each do |status|
          app = stub(stack_name: 'adhoc-example', filename: 'example.yml')
          manager = AWS::CloudFormation.new(stack: app, preserve_failed_stack: true)
          client = Aws::CloudFormation::Client.new(stub_responses: true)
          client.stub_responses(:describe_stacks, stacks: [{stack_name: 'adhoc-example', stack_status: status, creation_time: Time.now}])
          manager.stubs(:cfn).returns(client)
          manager.stubs(:wait_for_stack)
          manager.send(:stack_exists?)
          manager.send(:apply_changes, {}, 'change-set', :update)
          expected = {change_set_name: 'change-set'}
          expected[:disable_rollback] = true unless status == 'UPDATE_COMPLETE'
          assert_equal expected, client.api_requests.last[:params]
        end
      end

      def test_enabled_alarms_have_notification_topics
        resources = render_adhoc(alarms: true).fetch('Resources')
        assert resources.key?('FrontendHighMemoryAlarm')
        assert resources.key?('RedisCPUUsageAlarm')
        resources.each do |name, resource|
          next unless resource['Type'] == 'AWS::CloudWatch::Alarm'
          resource.dig('Properties', 'AlarmActions').to_a.each do |topic|
            assert_equal 'AWS::SNS::Topic', resources.dig(topic, 'Type'), "#{name} references #{topic}"
          end
        end
      end

      def test_single_instance_has_no_daemon_dependency
        resources = render_adhoc(frontends: false).fetch('Resources')
        assert resources.key?('WebServer')
        refute resources.key?('Daemon')
        refute resources.key?('WebServerAMI')
      end
    end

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
    end
  end
end
