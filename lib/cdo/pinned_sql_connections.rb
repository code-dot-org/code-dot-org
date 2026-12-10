require 'socket'
require 'cdo/database_proxy'
require 'cdo/throttle'
require 'dynamic_config/dcdo'

module Cdo
  # Replaces a database connection whose session RDS Proxy has pinned. Detecting a pinned connection is delegated to
  # callers such as `Cdo::OversizedSqlStatements`.
  module PinnedSqlConnections
    ENABLED_KEY = 'close_sql_connections_pinned_by_rds_proxy'.freeze

    # Reconnects allowed per host per period, so that a storm on one host cannot spend the budget the rest of the
    # fleet needs to close its own pinned connections.
    CLOSE_LIMIT = 60
    CLOSE_PERIOD = 60

    # Carried on the connection itself, so `checkin` finds the mark whatever pool, role or thread ran the statement.
    module Pinnable
      attr_accessor :rds_proxy_pin_reason, :rds_proxy_pin_detail
    end

    # Teaches every connection to carry a pin reason, and closes the marked ones as the pool takes them back.
    # Idempotent, so each caller that marks connections can install the mechanism it depends on without ordering
    # itself against the others.
    def self.install!
      return if @installed
      @installed = true

      ActiveRecord::ConnectionAdapters::AbstractAdapter.include(Pinnable)
      ActiveRecord::ConnectionAdapters::AbstractAdapter.set_callback(:checkin, :after) do
        Cdo::PinnedSqlConnections.close_if_pinned(self)
      end
    end

    # Records that `reason` pinned this connection's session, and takes `detail`, the caller's log fields, to report
    # when the connection is checked in. Returns whether it took them; when it returns false, the caller logs them.
    def self.pin(connection, reason, detail)
      return false unless connection
      pool = connection.pool
      # Only RDS Proxy pins a session, so a connection made directly to a database instance is never marked. The
      # `NullPool` of a connection made outside any pool has no role.
      return false unless pool.respond_to?(:role) && Cdo::DatabaseProxy.use_rds_proxy?(pool.role)
      # A session already pinned stays pinned, so a second reason changes nothing.
      return false if connection.rds_proxy_pin_reason
      connection.rds_proxy_pin_reason = reason
      connection.rds_proxy_pin_detail = detail
      true
    end

    # Closes a pinned connection, logging the statement that pinned it. Invoked by the pool's `checkin` callback, which
    # holds both the connection's lock and the pool's, so no other thread can be using the connection and none can take
    # it until this returns.
    def self.close_if_pinned(connection)
      reason = connection.rds_proxy_pin_reason
      return unless reason
      # `checkin` runs after the transaction has ended, so this guards a connection checked in by hand, not a path that
      # an ActiveRecord pool itself takes.
      return if connection.transaction_open?

      # A connection left open stays pinned, which is where it would have been without this module, and is marked again
      # by the next statement that pins it. Clearing the mark either way keeps a throttled process from reading the
      # shared cache on every checkin, which is once per request.
      detail = connection.rds_proxy_pin_detail
      connection.rds_proxy_pin_reason = nil
      connection.rds_proxy_pin_detail = nil
      fields = "reason=#{reason} pool=#{connection.pool&.db_config&.name.inspect} #{detail}"
      if !DCDO.get(ENABLED_KEY, false) || Cdo::Throttle.throttle(throttle_id, CLOSE_LIMIT, CLOSE_PERIOD)
        CDO.log.info("event=kept_pinned_sql_connection #{fields}")
        return
      end

      # Disconnect this database connection's socket to RDS Proxy. The next SQL statement that checks out this
      # connection from the pool will verify and reconnect it to RDS Proxy.
      connection.disconnect!
      CDO.log.warn("event=closed_pinned_sql_connection #{fields}")
    rescue StandardError => exception
      # Raising here would break `checkin` and with it the pool. The connection stays pinned if any error is raised while
      # trying to close it.
      CDO.log.error("event=close_pinned_sql_connection_failed error=#{exception.message.inspect} #{fields}")
    end

    # One budget per host, shared by every reason a connection on it gets closed. `gethostname` names the unit that
    # owns the connection pool in every environment we deploy to: the EC2 instance, the Kubernetes pod, the container
    # under Docker and continuous integration, the workstation in development.
    def self.throttle_id
      @throttle_id ||= "close_pinned_sql_connections/#{Socket.gethostname}"
    end
  end
end
