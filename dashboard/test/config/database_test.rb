require 'test_helper'
require 'cdo/database_server_variables'

# Guards the invariant that config/database.yml declares every database ApplicationRecord connects to, in every
# environment. Read splitting used to be conditional: `primary_replica` was omitted wherever the reader and writer
# credentials matched, which silently left local development, continuous integration builds and adhocs without one.
class DatabaseConfigurationTest < ActiveSupport::TestCase
  CONFIGS = ActiveRecord::Base.configurations.configs_for(env_name: Rails.env, include_hidden: true).freeze

  test 'declares every database ApplicationRecord connects to' do
    assert_equal %w[primary primary_replica primary_reporting].sort, CONFIGS.map(&:name).sort
  end

  test 'declares the reader databases as replicas' do
    %w[primary_replica primary_reporting].each do |name|
      config = CONFIGS.find {|candidate| candidate.name == name}
      assert config.replica?, "#{name} must be declared `replica: true`"
    end
  end

  test 'connects the reader databases as a different SQL user than the writer' do
    # Where there is no Aurora cluster the reader endpoint names the same MySQL server as the writer, so the SQL user
    # is the only thing separating a read connection from a write connection.
    writer = CONFIGS.find {|config| config.name == 'primary'}
    %w[primary_replica primary_reporting].each do |name|
      reader = CONFIGS.find {|config| config.name == name}
      refute_equal writer.configuration_hash[:username], reader.configuration_hash[:username],
        "#{name} must not connect as the writer's SQL user"
    end
  end

  test 'closes idle pooled connections before Nitro v6 drops their TCP flows' do
    # The reaper closes a connection on its first pass after the connection has been idle for `idle_timeout`.
    CONFIGS.each do |config|
      assert_operator config.idle_timeout + config.reaping_frequency, :<, 350,
        "#{config.name} must close idle connections within 350s"
    end
  end

  test 'keeps the server wait_timeout' do
    expected = Cdo::DatabaseServerVariables::VALUES.fetch('wait_timeout')
    CONFIGS.each do |config|
      assert_equal expected, config.configuration_hash[:wait_timeout],
        "#{config.name} must keep the server's wait_timeout"
    end
  end

  test "takes the character set's default collation" do
    CONFIGS.each do |config|
      refute config.configuration_hash.key?(:collation), "#{config.name} must not set a collation"
    end
  end

  test 'sets the server sql_mode' do
    expected = Cdo::DatabaseServerVariables::VALUES.fetch('sql_mode')
    CONFIGS.each do |config|
      assert_equal expected, config.configuration_hash.dig(:variables, 'sql_mode'),
        "#{config.name} must set the server's sql_mode"
    end
  end

  test 'connects to a MySQL server with the cluster parameter group global variables' do
    connection = ActiveRecord::Base.connection
    mismatched = Cdo::DatabaseServerVariables.mismatches {|name| connection.select_value("SELECT @@GLOBAL.#{name}")}
    assert_empty mismatched, 'Run `bin/provision-sql-users` to set them.'
  end

  RDS_PROXY_WRITER = 'rds-proxy-writer.example.com'.freeze
  DATABASE_WRITER = 'database-writer.example.com'.freeze
  PROXYSQL_HOST = '127.0.0.1'.freeze

  # Re-renders config/database.yml against a stubbed deployment and execution context. `database_configuration` is not
  # memoized, so each call reads and renders the file again. Local development and continuous integration builds point
  # every endpoint at the same host, so distinct hostnames are what make the assertions below meaningful.
  def rendered_pool(name, db_proxy:, execution_context:)
    CDO.stubs(:db_proxy).returns(db_proxy)
    CDO.stubs(:execution_context).returns(execution_context)
    CDO.stubs(:db_endpoint_proxy_writer).returns(RDS_PROXY_WRITER)
    CDO.stubs(:db_endpoint_writer).returns(DATABASE_WRITER)
    Rails.application.config.database_configuration.fetch(Rails.env).fetch(name)
  end

  test 'connects writes through RDS Proxy from the web application' do
    assert_equal RDS_PROXY_WRITER,
      rendered_pool('primary', db_proxy: 'rdsproxy', execution_context: :web_application)['host']
  end

  test 'connects writes directly to the database writer endpoint from every other process' do
    # The build, migrations, cron jobs and dashboard-console run one long task rather than many concurrent short ones,
    # so they gain nothing from multiplexing and should not inherit the proxy's timeout and pinning behavior.
    #
    # Active Job workers run on the `daemon` instance, which has never had ProxySQL installed, so they have always
    # connected directly to the cluster's writer endpoint. They also hold MySQL advisory locks, which RDS Proxy must
    # pin to a single database connection for the remainder of the session.
    [nil, :active_job_worker].each do |context|
      assert_equal DATABASE_WRITER,
        rendered_pool('primary', db_proxy: 'rdsproxy', execution_context: context)['host'],
        "#{context.inspect} must connect writes directly to the database writer endpoint"
    end
  end

  test 'connects writes through ProxySQL from every process' do
    # ProxySQL's endpoint is substituted into CDO.dashboard_db_writer by the Chef recipe at build time, so there is no
    # unproxied alternative to fall back to and the execution context makes no difference.
    CDO.stubs(:db_proxy_admin).returns("mysql://admin:not-a-secret@#{PROXYSQL_HOST}:6032/")
    CDO.stubs(:dashboard_db_writer).
      returns("mysql://dashboard:not-a-secret@#{PROXYSQL_HOST}:6033/#{CDO.dashboard_db_name}")
    [nil, :web_application, :active_job_worker].each do |context|
      assert_equal PROXYSQL_HOST,
        rendered_pool('primary', db_proxy: 'proxysql', execution_context: context)['host'],
        "#{context.inspect} must connect writes through ProxySQL"
    end
  end

  test 'connects reads through the proxy from every process' do
    # Unlike the writer pool, the reader pools have no direct endpoint to fall back to: configuration publishes only
    # proxy endpoints for reads, so bypassing would move reads onto the writer instance.
    [nil, :web_application, :active_job_worker].each do |context|
      refute_equal DATABASE_WRITER,
        rendered_pool('primary_replica', db_proxy: 'rdsproxy', execution_context: context)['host'],
        "#{context.inspect} must not move reads onto the writer instance"
    end
  end
end
