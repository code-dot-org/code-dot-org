require_relative '../test_helper'
require 'cdo/pinned_sql_connections'

class PinnedSqlConnectionsTest < Minitest::Test
  REASON = :oversized_statement
  ROLES = [:writing, :reading, :reporting].freeze

  FakePool = Struct.new(:role, :db_config)
  # ActiveRecord's `NullPool`, which holds a connection made outside any pool, has no role.
  RolelessPool = Struct.new(:db_config)
  FakeDbConfig = Struct.new(:name)

  # Stands in for a checked-in connection. The real pool holds the connection's lock and its own across checkin, so a
  # test driving a live connection would be exercising those locks rather than the decision made inside them.
  class FakeConnection
    include Cdo::PinnedSqlConnections::Pinnable

    attr_reader :disconnect_count, :pool

    def initialize(role: :writing, pool: nil, transaction_open: false, disconnect_raises: false)
      @pool = pool || FakePool.new(role, FakeDbConfig.new('primary'))
      @transaction_open = transaction_open
      @disconnect_raises = disconnect_raises
      @disconnect_count = 0
    end

    def transaction_open?
      @transaction_open
    end

    def disconnect!
      raise IOError, 'socket already closed' if @disconnect_raises
      @disconnect_count += 1
    end
  end

  def setup
    stub_process(db_proxy: Cdo::DatabaseProxy::RDSPROXY, execution_context: :web_application)
  end

  # `db_proxy_admin` is nil because ProxySQL is not installed.
  def stub_process(db_proxy:, execution_context:)
    CDO.stubs(:db_proxy).returns(db_proxy)
    CDO.stubs(:db_proxy_admin).returns(nil)
    CDO.stubs(:execution_context).returns(execution_context)
  end

  def allow_closing(throttled: false)
    DCDO.stubs(:get).with(Cdo::PinnedSqlConnections::ENABLED_KEY, false).returns(true)
    Cdo::Throttle.stubs(:throttle).returns(throttled)
  end

  def pinned_connection(**options)
    FakeConnection.new(**options).tap {|connection| Cdo::PinnedSqlConnections.pin(connection, REASON)}
  end

  def test_pin_records_the_reason
    connection = FakeConnection.new

    assert Cdo::PinnedSqlConnections.pin(connection, REASON)

    assert_equal REASON, connection.rds_proxy_pin_reason
  end

  def test_pin_keeps_the_first_reason
    connection = pinned_connection

    assert Cdo::PinnedSqlConnections.pin(connection, :named_lock)

    assert_equal REASON, connection.rds_proxy_pin_reason
  end

  def test_pin_ignores_a_missing_connection
    refute Cdo::PinnedSqlConnections.pin(nil, REASON)
  end

  def test_pin_reports_a_connection_made_directly_to_the_database
    stub_process(db_proxy: Cdo::DatabaseProxy::NONE, execution_context: :web_application)

    refute Cdo::PinnedSqlConnections.pin(FakeConnection.new, REASON)
  end

  def test_pin_marks_a_connection_in_each_role_routed_through_rds_proxy
    ROLES.each do |role|
      assert_equal REASON, pinned_connection(role: role).rds_proxy_pin_reason, role
    end
  end

  def test_pin_skips_a_connection_in_each_role_where_no_rds_proxy_is_selected
    stub_process(db_proxy: Cdo::DatabaseProxy::NONE, execution_context: :web_application)

    ROLES.each do |role|
      assert_nil pinned_connection(role: role).rds_proxy_pin_reason, role
    end
  end

  def test_pin_skips_a_write_connection_outside_the_web_application
    [nil, :active_job_worker].each do |context|
      stub_process(db_proxy: Cdo::DatabaseProxy::RDSPROXY, execution_context: context)

      assert_nil pinned_connection(role: :writing).rds_proxy_pin_reason, context.inspect
      assert_equal REASON, pinned_connection(role: :reading).rds_proxy_pin_reason, context.inspect
      assert_equal REASON, pinned_connection(role: :reporting).rds_proxy_pin_reason, context.inspect
    end
  end

  def test_pin_skips_a_connection_in_a_role_it_does_not_know
    assert_nil pinned_connection(role: :admin).rds_proxy_pin_reason
  end

  def test_pin_skips_a_connection_whose_pool_has_no_role
    connection = pinned_connection(pool: RolelessPool.new(nil))

    assert_nil connection.rds_proxy_pin_reason
  end

  def test_a_direct_connection_is_never_closed
    allow_closing
    stub_process(db_proxy: Cdo::DatabaseProxy::NONE, execution_context: :web_application)
    connection = pinned_connection

    Cdo::PinnedSqlConnections.close_if_pinned(connection)

    assert_equal 0, connection.disconnect_count
  end

  def test_closes_a_pinned_connection_and_clears_the_reason
    allow_closing
    connection = pinned_connection

    Cdo::PinnedSqlConnections.close_if_pinned(connection)

    assert_equal 1, connection.disconnect_count
    assert_nil connection.rds_proxy_pin_reason
  end

  def test_leaves_an_unpinned_connection_alone
    allow_closing
    connection = FakeConnection.new

    Cdo::PinnedSqlConnections.close_if_pinned(connection)

    assert_equal 0, connection.disconnect_count
  end

  def test_does_not_close_a_connection_with_an_open_transaction
    allow_closing
    connection = pinned_connection(transaction_open: true)

    Cdo::PinnedSqlConnections.close_if_pinned(connection)

    assert_equal 0, connection.disconnect_count
    assert_equal REASON, connection.rds_proxy_pin_reason
  end

  def test_does_not_close_anything_while_disabled
    DCDO.stubs(:get).with(Cdo::PinnedSqlConnections::ENABLED_KEY, false).returns(false)
    connection = pinned_connection

    Cdo::PinnedSqlConnections.close_if_pinned(connection)

    assert_equal 0, connection.disconnect_count
    assert_equal REASON, connection.rds_proxy_pin_reason
  end

  def test_does_not_close_when_throttled_and_does_not_reconsult_the_throttle
    allow_closing(throttled: true)
    connection = pinned_connection

    Cdo::PinnedSqlConnections.close_if_pinned(connection)

    assert_equal 0, connection.disconnect_count
    assert_nil connection.rds_proxy_pin_reason
  end

  def test_does_not_raise_when_closing_the_connection_fails
    allow_closing
    connection = pinned_connection(disconnect_raises: true)

    Cdo::PinnedSqlConnections.close_if_pinned(connection)

    assert_equal 0, connection.disconnect_count
  end

  def test_throttle_budget_is_scoped_to_the_host
    assert_includes Cdo::PinnedSqlConnections.throttle_id, Socket.gethostname
  end
end
