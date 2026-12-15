require 'cdo/aws/rds'
require 'cdo/chat_client'

module Cdo
  class RDS
    # Apply a change that restarts an instance to every instance in an Aurora cluster, one at a time, without losing
    # the reader. A temporary reader serves reads while each original reader restarts; then the cluster fails over to
    # a changed reader, the former writer restarts as a reader, and the temporary reader is deleted. Every run plans
    # from the cluster's state in AWS, so rerunning after an interruption resumes where it stopped.
    class RollingMaintenance
      class Aborted < StandardError; end

      # Lowest priority: an unplanned failover promotes any other available reader first.
      TEMPORARY_READER_PROMOTION_TIER = 15

      Step = Data.define(:action, :instance)

      # Change each instance's class. Another per-instance change, such as an OS update, would implement the same
      # four methods.
      class InstanceClassChange
        attr_reader :instance_class

        def initialize(instance_class)
          @instance_class = instance_class
        end

        def pending?(instance)
          instance.db_instance_class != instance_class
        end

        def apply!(rds_client, instance)
          rds_client.modify_db_instance(
            db_instance_identifier: instance.db_instance_identifier,
            db_instance_class: instance_class,
            apply_immediately: true
          )
        end

        # Even when scaling down: afterwards one reader of this class serves every read anyway.
        def temporary_instance_class
          instance_class
        end

        def describe(instance)
          "Change #{instance.db_instance_identifier} from #{instance.db_instance_class} to #{instance_class}"
        end
      end

      attr_reader :cluster_id, :change

      def initialize(cluster_id:, change:, rds_client: nil, input: $stdin, output: $stdout, delay: 30, timeout: 3600)
        @cluster_id = cluster_id
        @change = change
        @rds = rds_client || ::Aws::RDS::Client.new
        @input = input
        @output = output
        @delay = delay
        @timeout = timeout
      end

      # Named like the cluster's other instances, e.g. autoscale-prod-maintenance, so dashboards that match instance
      # ids by prefix include it.
      def temporary_instance_id
        "#{cluster_id.delete_suffix('-cluster')}-maintenance"
      end

      # Print the remaining steps and, unless dry_run, carry them out. Returns the steps.
      def run(dry_run: false)
        cluster = describe_cluster
        steps = plan(cluster, describe_instances)
        say "#{cluster_id}: writer #{writer_id(cluster)}; RDS Proxies #{proxy_names.join(', ').presence || 'none'}."
        outstanding = unsettled
        say "Each step waits until these clear: #{outstanding.join('; ')}." if outstanding.any?
        if steps.empty?
          say 'Nothing to do.'
          return steps
        end
        steps.each.with_index(1) {|step, i| say "  #{i}. #{describe(step)}"}
        return steps if dry_run

        confirm! cluster_id, 'start'
        begin
          steps.each {|step| execute(step)}
        rescue StandardError => exception
          announce "#{cluster_id} maintenance stopped: #{exception.message} Rerun the task to resume."
          raise
        end
        announce "#{cluster_id} maintenance finished."
        steps
      end

      private attr_reader :rds, :input, :output, :delay, :timeout

      private def plan(cluster, instances)
        writer = instances.find {|instance| instance.db_instance_identifier == writer_id(cluster)}
        raise Aborted, "#{cluster_id} has no writer. Rerun once it is available." unless writer
        temporary = instances.find {|instance| instance.db_instance_identifier == temporary_instance_id}
        if temporary && temporary == writer
          raise Aborted, "#{temporary_instance_id} is the writer. Fail over to another instance, then rerun."
        end
        originals = instances - [temporary]
        refuse_other_pending_modifications!(originals)
        readers = originals - [writer]

        steps = readers.select {|reader| change.pending?(reader)}.map {|reader| Step.new(:apply, reader)}
        if change.pending?(writer)
          target = readers.min_by {|reader| [reader.promotion_tier, reader.db_instance_identifier]}
          raise Aborted, "#{cluster_id} has no reader to fail over to." unless target
          steps += [Step.new(:failover, target), Step.new(:apply, writer)]
        end
        steps.unshift(Step.new(:create_temporary_reader, writer)) if steps.any? && !temporary
        steps.push(Step.new(:delete_temporary_reader, temporary)) if steps.any? || temporary
        steps
      end

      private def execute(step)
        wait_until_settled(ignoring: step.action == :delete_temporary_reader ? temporary_instance_id : nil)
        confirm! step.instance.db_instance_identifier, 'fail over to it' if step.action == :failover
        confirm! temporary_instance_id, 'delete it' if step.action == :delete_temporary_reader
        announce "#{cluster_id}: #{describe(step)}"
        case step.action
        when :create_temporary_reader then create_temporary_reader(step.instance)
        when :apply then apply(step.instance.db_instance_identifier)
        when :failover then failover(step.instance.db_instance_identifier)
        when :delete_temporary_reader then delete_temporary_reader
        end
      end

      private def describe(step)
        case step.action
        when :create_temporary_reader
          "Create reader #{temporary_instance_id} at #{change.temporary_instance_class} to serve reads meanwhile."
        when :apply
          "#{change.describe(step.instance)}. Queries running on it fail as it restarts."
        when :failover
          "Fail over to #{step.instance.db_instance_identifier}. " \
            'Writes pause for seconds; connections that bypass RDS Proxy drop.'
        when :delete_temporary_reader
          "Delete #{temporary_instance_id}. Queries running on it fail."
        end
      end

      private def create_temporary_reader(writer)
        rds.create_db_instance(
          {
            db_instance_identifier: temporary_instance_id,
            db_cluster_identifier: cluster_id,
            db_instance_class: change.temporary_instance_class,
            engine: writer.engine,
            promotion_tier: TEMPORARY_READER_PROMOTION_TIER,
            db_parameter_group_name: writer.db_parameter_groups&.first&.db_parameter_group_name,
            ca_certificate_identifier: writer.ca_certificate_identifier,
            auto_minor_version_upgrade: writer.auto_minor_version_upgrade,
            publicly_accessible: writer.publicly_accessible,
            monitoring_interval: writer.monitoring_interval,
            monitoring_role_arn: writer.monitoring_role_arn,
            enable_performance_insights: writer.performance_insights_enabled,
            performance_insights_kms_key_id: writer.performance_insights_kms_key_id,
            performance_insights_retention_period: writer.performance_insights_retention_period,
            # AWS reserves tag keys beginning with `aws:`.
            tags: Array(writer.tag_list).reject {|tag| tag.key.start_with?('aws:')}.map(&:to_h),
          }.compact
        )
        # The member list may omit a new instance at first, and the next step would then disrupt the only reader.
        wait_until_settled(including: temporary_instance_id)
      end

      private def apply(instance_id)
        if writer_id(describe_cluster) == instance_id
          raise Aborted, "#{instance_id} is the writer. Rerun the task to plan from the cluster's current state."
        end
        instance = find_instance(instance_id)
        change.apply!(rds, instance) if change.pending?(instance)
        wait_until("#{instance_id} has restarted") do
          instance = find_instance(instance_id)
          done = !change.pending?(instance) && instance.db_instance_status == 'available'
          done ? [] : ["#{instance_id} is #{instance.db_instance_status} at #{instance.db_instance_class}"]
        end
      end

      private def failover(target_id)
        target = find_instance(target_id)
        raise Aborted, "#{target_id} still needs the change. Rerun the task." if change.pending?(target)
        unless writer_id(describe_cluster) == target_id
          rds.failover_db_cluster(db_cluster_identifier: cluster_id, target_db_instance_identifier: target_id)
        end
        wait_until("#{target_id} is the writer") do
          cluster = describe_cluster
          done = cluster.status == 'available' && writer_id(cluster) == target_id
          done ? [] : ["#{cluster_id} is #{cluster.status} with writer #{writer_id(cluster)}"]
        end
      end

      private def delete_temporary_reader
        temporary = find_instance(temporary_instance_id)
        if temporary && temporary.db_instance_status != 'deleting'
          rds.delete_db_instance(db_instance_identifier: temporary_instance_id)
        end
        wait_until("#{temporary_instance_id} is deleted") do
          temporary = find_instance(temporary_instance_id)
          temporary ? ["#{temporary_instance_id} is #{temporary.db_instance_status}"] : []
        end
      end

      # The next step disrupts one instance, so every other one must be serving through every RDS Proxy first.
      private def wait_until_settled(ignoring: nil, including: nil)
        wait_until('every instance is available through every RDS Proxy') {unsettled(ignoring:, including:)}
      end

      private def unsettled(ignoring: nil, including: nil)
        cluster = describe_cluster
        return ["#{cluster_id} is #{cluster.status}"] unless cluster.status == 'available'
        instances = describe_instances
        instance_ids = cluster.db_cluster_members.map(&:db_instance_identifier) |
          instances.map(&:db_instance_identifier) | [including].compact
        instance_ids -= [ignoring]
        unavailable = instance_ids.filter_map do |instance_id|
          status = instances.find {|instance| instance.db_instance_identifier == instance_id}&.db_instance_status
          "#{instance_id} is #{status || 'not found'}" unless status == 'available'
        end
        unrouted = proxy_names.flat_map do |proxy_name|
          targets = rds.describe_db_proxy_targets(db_proxy_name: proxy_name).targets
          instance_ids.filter_map do |instance_id|
            target = targets.find {|t| t.type == 'RDS_INSTANCE' && t.rds_resource_id == instance_id}
            state = target&.target_health&.state || 'not registered'
            "#{proxy_name} sees #{instance_id} as #{state}" unless state == 'AVAILABLE'
          end
        end
        unavailable + unrouted
      end

      # The block returns what is still outstanding; an empty list ends the wait.
      private def wait_until(description)
        deadline = Time.now + timeout
        previous = nil
        loop do
          outstanding = yield
          return if outstanding.empty?
          if Time.now > deadline
            raise Aborted, "Gave up after #{timeout} seconds waiting until #{description}: #{outstanding.join('; ')}."
          end
          say "Waiting until #{description}: #{outstanding.join('; ')}." unless outstanding == previous
          previous = outstanding
          sleep delay
        end
      end

      # Applying the change immediately would apply these too.
      private def refuse_other_pending_modifications!(instances)
        instances.each do |instance|
          pending = instance.pending_modified_values.to_h.except(:db_instance_class).
            reject {|_, value| value.respond_to?(:empty?) && value.empty?}
          next if pending.empty?
          raise Aborted, "#{instance.db_instance_identifier} has pending modifications to #{pending.keys.join(', ')}. " \
            'Apply or revert them first.'
        end
      end

      private def confirm!(expected, action)
        output.print "Type #{expected} to #{action}: "
        answer = input.gets&.strip
        raise Aborted, "Stopped: expected #{expected}, got #{answer.inspect}." unless answer == expected
      end

      private def proxy_names
        @proxy_names ||= rds.describe_db_proxies.each_page.flat_map(&:db_proxies).map(&:db_proxy_name).select do |name|
          rds.describe_db_proxy_targets(db_proxy_name: name).targets.any? do |target|
            target.type == 'TRACKED_CLUSTER' && target.rds_resource_id == cluster_id
          end
        end
      end

      private def describe_cluster
        rds.describe_db_clusters(db_cluster_identifier: cluster_id).db_clusters.first
      end

      private def describe_instances
        rds.describe_db_instances(filters: [{name: 'db-cluster-id', values: [cluster_id]}]).db_instances
      end

      private def find_instance(instance_id)
        describe_instances.find {|instance| instance.db_instance_identifier == instance_id}
      end

      private def writer_id(cluster)
        cluster.db_cluster_members.find(&:is_cluster_writer)&.db_instance_identifier
      end

      private def say(message)
        output.puts "#{Time.now.strftime('%H:%M:%S')} #{message}"
      end

      private def announce(message)
        ChatClient.log message
      end
    end
  end
end
