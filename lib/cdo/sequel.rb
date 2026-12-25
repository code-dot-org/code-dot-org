require 'sequel'
require 'sequel/connection_pool/threaded'
require 'uri'
require 'cdo/database_proxy'
require 'dynamic_config/gatekeeper'
require 'dynamic_config/dcdo'

module Cdo
  # Wrapper for Sequel database framework, which is primarily used by Sinatra.
  module Sequel
    # Matches every character that must be percent-encoded in a URI component,
    # i.e. everything outside the RFC 3986 "unreserved" set.
    URI_RESERVED = /[^A-Za-z0-9\-._~]/

    # Build a mysql2:// connection URI from its parts.
    #
    # @param host [String] Database hostname.
    # @param username [String] Database username.
    # @param password [String] Database password.
    # @param port [Integer, String, nil] Database port. Omitted from the URI when nil.
    # @param database [String, nil] Default database to connect to. Omitted when nil.
    # @return [String] e.g. "mysql2://user:p%40ssword@localhost:3306/dashboard"
    def self.mysql2_uri(host:, username:, password:, port: nil, database: nil)
      userinfo = [username, password].
        map {|component| URI::DEFAULT_PARSER.escape(component.to_s, URI_RESERVED)}.
        join(':')

      URI::Generic.build(
        scheme: 'mysql2',
        userinfo: userinfo,
        host: host,
        port: port,
        path: database && "/#{database}"
      ).to_s
    end

    # The dashboard writer connection URI for this process.
    #
    # @return [String] e.g. "mysql2://writer:p%40ssword@proxy.example.com:3306/dashboard_production"
    def self.dashboard_writer_uri
      writer_uri(CDO.dashboard_db_name)
    end

    # The pegasus writer connection URI for this process.
    #
    # @return [String] e.g. "mysql2://writer:p%40ssword@proxy.example.com:3306/pegasus"
    def self.pegasus_writer_uri
      writer_uri(CDO.pegasus_db_name)
    end

    # The read-only connection URI for long-running queries against `database`.
    #
    # @param database [String] Database name.
    # @return [String] e.g. "mysql2://reader:p%40ssword@reporting.example.com:3306/dashboard_production"
    def self.reporting_uri(database)
      mysql2_uri(
        host: CDO.db_endpoint_proxy_reporting,
        port: CDO.db_endpoint_proxy_reporting_port,
        username: CDO.db_credential_reader['username'],
        password: CDO.db_credential_reader['password'],
        database: database
      )
    end

    # Create and return a Sequel::Database object, which represents a connection pool to a database and can be
    # used to query a database and/or issue other types of SQL statements.
    # https://sequel.jeremyevans.net/rdoc/classes/Sequel/Database.html
    # @param writer [String] Write connection
    # @param reader [String] Read connection
    # @param validation_frequency [number] How often to validate the connection. If set to -1,
    #   validate each time a request is made.
    # @param query_timeout [number] The execution timeout for SELECT statements, in seconds.
    def self.database_connection_pool(writer, validation_frequency: nil, query_timeout: nil, multi_statements: false)
      # Enable symbol splitting of qualified identifiers for backwards compatibility.
      ::Sequel.split_symbols = true
      # Enable deprecated Dataset#and method for backwards compatibility.
      ::Sequel::Database.extension :sequel_4_dataset_methods
      # Enable string literals in dataset filtering methods for backwards compatibility.
      ::Sequel::Database.extension :auto_literal_strings

      # Sequel names its MySQL adapter `mysql2`.
      uri = URI.parse(writer)
      uri.scheme = 'mysql2' if uri.scheme == 'mysql'
      writer = uri.to_s

      db_options = {
        encoding: 'utf8mb4',
        default_group: 'cdo',

        # Sequel connection-test setting.
        # If set to true, it automatically calls test_connection to make sure a connection can be made before returning a Database instance.
        # Defaults to true since v4.49.0, set to false for backwards compatibility.
        # See:
        # https://github.com/jeremyevans/sequel/blob/master/doc/release_notes/3.11.0.txt#L102-L107
        # https://github.com/jeremyevans/sequel/blob/master/doc/release_notes/4.49.0.txt#L23-L27
        test: false,

        # Sequel connection-pool settings:
        # See: https://github.com/jeremyevans/sequel/blob/5.9.0/lib/sequel/connection_pool/threaded.rb#L20-L24
        #
        # The maximum number of connections the connection pool will open (default 4).
        max_connections: 4,
        # The amount of seconds to wait to acquire a connection before raising a PoolTimeoutError (default 5).
        pool_timeout: 3,

        # `mysql_options` client options forwarded through the mysql2 adapter:
        # See: https://dev.mysql.com/doc/refman/5.7/en/mysql-options.html

        # `MYSQL_OPT_CONNECT_TIMEOUT`: The connect timeout in seconds.
        connect_timeout: 2,

        # `MYSQL_OPT_READ_TIMEOUT`: The timeout in seconds for each attempt to read from the server.
        # There are retries if necessary, so the total effective timeout value is three times the option value.
        # You can set the value so that a lost connection can be detected earlier than the TCP/IP Close_Wait_Timeout value of 10 minutes.
        #
        # NOTE: mysql2 reuses this variable as a query timeout without retry, so set it to the maximum query execution time.
        read_timeout: 30,

        # `MYSQL_OPT_WRITE_TIMEOUT`: The timeout in seconds for each attempt to write to the server.
        # There is a retry if necessary, so the total effective timeout value is two times the option value.
        write_timeout: 5
      }

      # `MYSQL_OPT_RECONNECT` is deprecated in 8.0, although it still remains
      # valid in 8.4. We do unfortunately still rely on it.
      # See: https://dev.mysql.com/doc/c-api/8.0/en/c-api-auto-reconnect.html
      db_options[:reconnect] = true

      # Suppress Sequel's `SET SQL_AUTO_IS_NULL=0` (which it issues on every new connection) to prevent RDS Proxy from
      # pinning the connection.
      db_options[:auto_is_null] = true

      # Suppress Sequel's `SET @@wait_timeout = 2147483` so that the session uses the database server's setting. This
      # ensures our Sequel connection to RDS Proxy has the same configuration (and thus can borrow) as the connections
      # RDS Proxy opens to a database instance.
      db_options[:timeout] = nil

      if query_timeout
        db_options[:read_timeout] = query_timeout
        db_options[:init_command] = "SET SESSION MAX_EXECUTION_TIME = #{query_timeout * 1000}"
      end

      if multi_statements
        # Configure connection with the MULTI_STATEMENTS flag set that allows multiple statements in one database call.
        db_options[:flags] = Mysql2::Client::MULTI_STATEMENTS
      end

      db = ::Sequel.connect writer, db_options

      # Enable read splitting with the `with_server` method.
      # https://sequel.jeremyevans.net/rdoc-plugins/files/lib/sequel/extensions/server_block_rb.html
      db.extension :server_block

      # AWS EC2 Instances that use Nitro v6 (e.g. `m8i`) timeout TCP idle TCP connections after 350s.
      # https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-connection-tracking.html#connection-tracking-timeouts
      db.extension :connection_expiration
      db.pool.connection_expiration_timeout = 300

      # Check if validation frequency is valid and then use it to specify how often to
      # verify the db connection
      if validation_frequency && (validation_frequency == -1 || validation_frequency > 0)
        # Handle terminated database connections.
        # http://sequel.jeremyevans.net/rdoc-plugins/files/lib/sequel/extensions/connection_validator_rb.html
        db.extension(:connection_validator)
        db.pool.connection_validation_timeout = validation_frequency
      end

      db
    end

    # @param database [String] Database name.
    # @return [String] Writer connection URI for `database` in this process.
    private_class_method def self.writer_uri(database)
      host, port =
        if Cdo::DatabaseProxy.use_rds_proxy?(:writing)
          [CDO.db_endpoint_proxy_writer, CDO.db_endpoint_proxy_writer_port]
        else
          [CDO.db_endpoint_writer, CDO.db_endpoint_writer_port]
        end

      mysql2_uri(
        host: host,
        port: port,
        username: CDO.db_credential_writer['username'],
        password: CDO.db_credential_writer['password'],
        database: database
      )
    end
  end
end
