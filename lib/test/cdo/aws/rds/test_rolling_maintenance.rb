require_relative '../../../test_helper'
require 'cdo/aws/rds/rolling_maintenance'

class TestRollingMaintenance < Minitest::Test
  Aborted = Cdo::RDS::RollingMaintenance::Aborted

  CLUSTER_ID = 'autoscale-prod-cluster'.freeze
  TEMPORARY_ID = 'autoscale-prod-maintenance'.freeze
  OLD_CLASS = 'db.r7i.8xlarge'.freeze
  NEW_CLASS = 'db.r7i.12xlarge'.freeze
  MUTATIONS = %i[create_db_instance modify_db_instance failover_db_cluster delete_db_instance].freeze
  STUBBED = (%i[describe_db_clusters describe_db_instances describe_db_proxies describe_db_proxy_targets] + MUTATIONS).freeze

  def setup
    ChatClient.stubs(:log)
    @writer_id = 'autoscale-prod-0'
    @cluster_status = 'available'
    @instances = {
      'autoscale-prod-0' => {class: OLD_CLASS, status: 'available', tier: 1},
      'autoscale-prod-1' => {class: OLD_CLASS, status: 'available', tier: 1},
    }
    # Target states one RDS Proxy reports for an instance before the state derived from its status.
    @proxy_states = Hash.new {|hash, key| hash[key] = []}
    @rds = Aws::RDS::Client.new(stub_responses: true)
    STUBBED.each {|operation| @rds.stub_responses(operation, method("stub_#{operation}").to_proc)}
  end

  def test_dry_run_lists_the_steps_and_changes_nothing
    steps = maintenance.run(dry_run: true)

    assert_equal [
      [:create_temporary_reader, 'autoscale-prod-0'],
      [:apply, 'autoscale-prod-1'],
      [:failover, 'autoscale-prod-1'],
      [:apply, 'autoscale-prod-0'],
      [:delete_temporary_reader, nil],
    ], summarize(steps)
    assert_empty mutations
  end

  def test_changes_every_instance_behind_a_temporary_reader
    maintenance(input: answers(CLUSTER_ID, 'autoscale-prod-1', TEMPORARY_ID)).run
    requests = mutations.map do |operation, params|
      [operation, params[:db_instance_identifier] || params[:target_db_instance_identifier]]
    end

    assert_equal [
      [:create_db_instance, TEMPORARY_ID],
      [:modify_db_instance, 'autoscale-prod-1'],
      [:failover_db_cluster, 'autoscale-prod-1'],
      [:modify_db_instance, 'autoscale-prod-0'],
      [:delete_db_instance, TEMPORARY_ID],
    ], requests
    assert_equal 'autoscale-prod-1', @writer_id
    assert_equal({'autoscale-prod-0' => NEW_CLASS, 'autoscale-prod-1' => NEW_CLASS}, @instances.transform_values {|i| i[:class]})
  end

  def test_creates_the_temporary_reader_at_the_new_class_with_the_writer_settings
    maintenance(input: answers(CLUSTER_ID, 'autoscale-prod-1', TEMPORARY_ID)).run
    params = mutations.assoc(:create_db_instance).last

    assert_equal NEW_CLASS, params[:db_instance_class]
    assert_equal 15, params[:promotion_tier]
    assert_equal 60, params[:monitoring_interval]
    assert_equal [{key: 'environment', value: 'production'}], params[:tags]
  end

  def test_waits_until_every_rds_proxy_routes_to_the_temporary_reader
    @proxy_states[['autoscale-prod-reporting', TEMPORARY_ID]] = %w[REGISTERING REGISTERING UNAVAILABLE]

    maintenance(input: answers(CLUSTER_ID, 'autoscale-prod-1', TEMPORARY_ID)).run

    assert_equal 0, @proxy_states_left_at_first_modify
    assert_includes @output.string, "autoscale-prod-reporting sees #{TEMPORARY_ID} as REGISTERING"
  end

  def test_ignores_rds_proxies_of_other_clusters
    maintenance.run(dry_run: true)

    assert_includes @output.string, 'RDS Proxies autoscale-prod, autoscale-prod-reporting.'
  end

  def test_resumes_after_the_failover
    @writer_id = 'autoscale-prod-1'
    @instances['autoscale-prod-1'][:class] = NEW_CLASS
    @instances[TEMPORARY_ID] = {class: NEW_CLASS, status: 'available', tier: 15}

    steps = maintenance.run(dry_run: true)

    assert_equal [[:apply, 'autoscale-prod-0'], [:delete_temporary_reader, TEMPORARY_ID]], summarize(steps)
  end

  def test_stops_unless_the_operator_types_the_failover_target
    ChatClient.expects(:log).with {|message| message.include?('stopped')}

    assert_raises(Aborted) {maintenance(input: answers(CLUSTER_ID, 'yes')).run}

    assert_equal 'autoscale-prod-0', @writer_id
    assert_equal [:create_db_instance, :modify_db_instance], mutations.map(&:first)
  end

  def test_does_not_start_unless_the_operator_types_the_cluster_id
    assert_raises(Aborted) {maintenance(input: answers('autoscale-prod')).run}

    assert_empty mutations
  end

  def test_refuses_an_instance_with_other_pending_modifications
    @instances['autoscale-prod-1'][:pending] = {engine_version: '8.0.mysql_aurora.3.13.0'}

    error = assert_raises(Aborted) {maintenance.run(dry_run: true)}

    assert_includes error.message, 'engine_version'
  end

  def test_refuses_a_cluster_without_a_reader_to_fail_over_to
    @instances.delete('autoscale-prod-1')

    error = assert_raises(Aborted) {maintenance.run(dry_run: true)}

    assert_includes error.message, 'no reader'
  end

  def test_refuses_while_the_temporary_reader_is_the_writer
    @instances[TEMPORARY_ID] = {class: NEW_CLASS, status: 'available', tier: 15}
    @writer_id = TEMPORARY_ID

    assert_raises(Aborted) {maintenance.run(dry_run: true)}
  end

  def test_does_nothing_once_every_instance_has_the_new_class
    @instances.each_value {|instance| instance[:class] = NEW_CLASS}

    assert_empty maintenance.run
    assert_empty mutations
  end

  def test_names_the_temporary_reader_after_the_cluster
    assert_equal TEMPORARY_ID, maintenance.temporary_instance_id
    assert_equal 'source-clone-maintenance', maintenance(cluster_id: 'source-clone').temporary_instance_id
  end

  private def maintenance(input: StringIO.new, cluster_id: CLUSTER_ID)
    @output = StringIO.new
    Cdo::RDS::RollingMaintenance.new(
      cluster_id: cluster_id,
      change: Cdo::RDS::RollingMaintenance::InstanceClassChange.new(NEW_CLASS),
      rds_client: @rds,
      input: input,
      output: @output,
      delay: 0,
      timeout: 60
    )
  end

  private def answers(*lines)
    StringIO.new(lines.map {|line| "#{line}\n"}.join)
  end

  private def summarize(steps)
    steps.map {|step| [step.action, step.instance&.db_instance_identifier]}
  end

  private def mutations
    @rds.api_requests.
      select {|request| MUTATIONS.include?(request[:operation_name])}.
      map {|request| [request[:operation_name], request[:params]]}
  end

  # The stubs below simulate the cluster. Work a request starts stays in progress for one describe.

  private def stub_describe_db_clusters(_context)
    members = @instances.map do |id, instance|
      {db_instance_identifier: id, is_cluster_writer: id == @writer_id, promotion_tier: instance[:tier]}
    end
    response = {db_clusters: [{db_cluster_identifier: CLUSTER_ID, status: @cluster_status, db_cluster_members: members}]}
    @cluster_status = 'available'
    response
  end

  private def stub_describe_db_instances(_context)
    instances = @instances.map do |id, instance|
      pending = instance[:pending] || {}
      pending = pending.merge(db_instance_class: instance[:pending_class]) if instance[:pending_class]
      {
        db_instance_identifier: id,
        db_instance_class: instance[:class],
        db_instance_status: instance[:status],
        promotion_tier: instance[:tier],
        engine: 'aurora-mysql',
        monitoring_interval: 60,
        pending_modified_values: pending,
        tag_list: [{key: 'aws:cloudformation:stack-name', value: 'autoscale-prod'}, {key: 'environment', value: 'production'}],
      }
    end
    @instances.each do |id, instance|
      case instance[:status]
      when 'creating' then instance[:status] = 'available'
      when 'modifying' then instance.merge!(status: 'available', class: instance.delete(:pending_class))
      when 'deleting' then @instances.delete(id)
      end
    end
    {db_instances: instances}
  end

  private def stub_describe_db_proxies(_context)
    {db_proxies: %w[autoscale-prod autoscale-prod-reporting autoscale-test].map {|name| {db_proxy_name: name}}}
  end

  private def stub_describe_db_proxy_targets(context)
    proxy_name = context.params[:db_proxy_name]
    return {targets: [{type: 'TRACKED_CLUSTER', rds_resource_id: 'autoscale-test-cluster'}]} if proxy_name == 'autoscale-test'
    instance_targets = @instances.map do |id, instance|
      state = @proxy_states[[proxy_name, id]].shift || (instance[:status] == 'available' ? 'AVAILABLE' : 'UNAVAILABLE')
      {type: 'RDS_INSTANCE', rds_resource_id: id, tracked_cluster_id: CLUSTER_ID, target_health: {state: state}}
    end
    {targets: [{type: 'TRACKED_CLUSTER', rds_resource_id: CLUSTER_ID}] + instance_targets}
  end

  private def stub_create_db_instance(context)
    id = context.params[:db_instance_identifier]
    @instances[id] = {class: context.params[:db_instance_class], status: 'creating', tier: context.params[:promotion_tier]}
    {db_instance: {db_instance_identifier: id}}
  end

  private def stub_modify_db_instance(context)
    @proxy_states_left_at_first_modify ||= @proxy_states.values.sum(&:size)
    id = context.params[:db_instance_identifier]
    @instances[id].merge!(status: 'modifying', pending_class: context.params[:db_instance_class])
    {db_instance: {db_instance_identifier: id}}
  end

  private def stub_failover_db_cluster(context)
    @writer_id = context.params[:target_db_instance_identifier]
    @cluster_status = 'failing-over'
    {db_cluster: {db_cluster_identifier: CLUSTER_ID}}
  end

  private def stub_delete_db_instance(context)
    id = context.params[:db_instance_identifier]
    @instances[id][:status] = 'deleting'
    {db_instance: {db_instance_identifier: id}}
  end
end
