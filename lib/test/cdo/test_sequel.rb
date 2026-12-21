require_relative '../test_helper'
require 'cdo/sequel'

class SequelTest < Minitest::Test
  def test_mysql2_uri
    assert_equal 'mysql2://reader:secret@db.example.com:3306/dashboard',
      Cdo::Sequel.mysql2_uri(
        host: 'db.example.com',
        port: 3306,
        username: 'reader',
        password: 'secret',
        database: 'dashboard'
      )
  end

  def test_mysql2_uri_accepts_string_port
    assert_equal 'mysql2://reader:secret@db.example.com:3306/dashboard',
      Cdo::Sequel.mysql2_uri(
        host: 'db.example.com',
        port: '3306',
        username: 'reader',
        password: 'secret',
        database: 'dashboard'
      )
  end

  def test_mysql2_uri_omits_optional_parts
    assert_equal 'mysql2://root:@localhost',
      Cdo::Sequel.mysql2_uri(host: 'localhost', username: 'root', password: '')
  end

  # A password containing URI-reserved characters must survive the round-trip
  # Sequel performs: URI.parse followed by unescaping the userinfo components.
  # Without percent-encoding, URI::Generic.build rejects such a password
  # outright, and '@' would truncate the host.
  def test_mysql2_uri_escapes_reserved_characters
    password = "p@ss:w/rd#1 +&?"
    uri = Cdo::Sequel.mysql2_uri(
      host: 'db.example.com',
      port: 3306,
      username: 'read/er',
      password: password,
      database: 'dashboard'
    )

    parsed = URI.parse(uri)
    assert_equal 'db.example.com', parsed.host
    assert_equal 3306, parsed.port
    assert_equal '/dashboard', parsed.path
    assert_equal 'read/er', URI::DEFAULT_PARSER.unescape(parsed.user)
    assert_equal password, URI::DEFAULT_PARSER.unescape(parsed.password)
  end

  # We used to utilize a regular expression to convert `mysql://` to `mysql2://` and that was changing the database
  # name if it ended in `mysql`.
  def test_database_connection_pool_renames_only_the_scheme
    db = Cdo::Sequel.database_connection_pool('mysql://writer:not-a-secret@hostname-that-ends-with-mysql:3306/dashboard_test')

    assert_equal 'hostname-that-ends-with-mysql', db.opts[:host]
    assert_equal 3306, db.opts[:port]
  ensure
    db&.disconnect
  end

  def test_database_connection_pool_accepts_a_uri_already_naming_the_adapter
    db = Cdo::Sequel.database_connection_pool('mysql2://writer:not-a-secret@hostname-that-ends-with-mysql:3306/dashboard_test')

    assert_equal 'hostname-that-ends-with-mysql', db.opts[:host]
    assert_equal 'mysql2', db.adapter_scheme.to_s
  ensure
    db&.disconnect
  end

  # A password carrying the scheme's own text is no longer a hazard, but it is the case that first prompted
  # percent-encoding the userinfo, so it stays covered.
  def test_database_connection_pool_preserves_a_password_containing_the_scheme
    uri = Cdo::Sequel.mysql2_uri(host: 'localhost', username: 'root', password: 'mysql:pw', database: 'dashboard')
    db = Cdo::Sequel.database_connection_pool(uri)

    assert_equal 'mysql:pw', db.opts[:password]
  ensure
    db&.disconnect
  end

  RDS_PROXY_WRITER = 'rds-proxy-writer.example.com'.freeze
  DATABASE_WRITER = 'database-writer.example.com'.freeze

  # Stub the settings the writer URIs compose from.
  def stub_endpoints(db_proxy:, execution_context: nil)
    CDO.stubs(:db_proxy).returns(db_proxy)
    CDO.stubs(:execution_context).returns(execution_context)
    CDO.stubs(:db_endpoint_proxy_writer).returns(RDS_PROXY_WRITER)
    CDO.stubs(:db_endpoint_proxy_writer_port).returns(3306)
    CDO.stubs(:db_endpoint_writer).returns(DATABASE_WRITER)
    CDO.stubs(:db_endpoint_writer_port).returns(3306)
    CDO.stubs(:db_credential_writer).returns({'username' => 'writer', 'password' => 'not-a-secret'})
    CDO.stubs(:dashboard_db_name).returns('dashboard_production')
    CDO.stubs(:pegasus_db_name).returns('pegasus')
  end

  # A stack's `db_proxy` secret can still name ProxySQL, which no longer exists.
  def test_dashboard_writer_uri_connects_directly_unless_rds_proxy_is_configured
    [nil, '', 'proxysql'].each do |db_proxy|
      stub_endpoints(db_proxy: db_proxy, execution_context: :web_application)
      assert_equal DATABASE_WRITER, URI.parse(Cdo::Sequel.dashboard_writer_uri).host,
        "db_proxy #{db_proxy.inspect} must connect directly to the database writer endpoint"
    end
  end

  def test_dashboard_writer_uri_connects_through_rds_proxy_from_the_web_application
    stub_endpoints(db_proxy: 'rdsproxy', execution_context: :web_application)
    assert_equal RDS_PROXY_WRITER, URI.parse(Cdo::Sequel.dashboard_writer_uri).host
  end

  def test_dashboard_writer_uri_connects_directly_from_every_other_process
    [nil, :active_job_worker].each do |context|
      stub_endpoints(db_proxy: 'rdsproxy', execution_context: context)
      assert_equal DATABASE_WRITER, URI.parse(Cdo::Sequel.dashboard_writer_uri).host,
        "#{context.inspect} must connect writes directly to the database writer endpoint"
    end
  end

  def test_dashboard_writer_uri_connects_directly_when_no_proxy_is_configured
    [nil, :web_application].each do |context|
      stub_endpoints(db_proxy: 'none', execution_context: context)
      uri = URI.parse(Cdo::Sequel.dashboard_writer_uri)
      assert_equal DATABASE_WRITER, uri.host, "#{context.inspect} must bypass every proxy"
      assert_equal '/dashboard_production', uri.path
      assert_equal 'writer', uri.user
    end
  end

  def test_pegasus_writer_uri_connects_through_rds_proxy_only_from_the_web_application
    [[:web_application, RDS_PROXY_WRITER], [:active_job_worker, DATABASE_WRITER], [nil, DATABASE_WRITER]].
      each do |context, host|
        stub_endpoints(db_proxy: 'rdsproxy', execution_context: context)
        uri = URI.parse(Cdo::Sequel.pegasus_writer_uri)
        assert_equal host, uri.host, "#{context.inspect} connects to the wrong endpoint"
        assert_equal '/pegasus', uri.path
        assert_equal 'writer', uri.user
      end
  end

  def test_reporting_uri_reads_through_the_reporting_endpoint_as_the_reader
    CDO.stubs(:db_endpoint_proxy_reporting).returns('rds-proxy-reporting.example.com')
    CDO.stubs(:db_endpoint_proxy_reporting_port).returns(3306)
    CDO.stubs(:db_credential_reader).returns({'username' => 'reader', 'password' => 'not-a-secret'})
    uri = URI.parse(Cdo::Sequel.reporting_uri('pegasus'))
    assert_equal 'rds-proxy-reporting.example.com', uri.host
    assert_equal 'reader', uri.user
    assert_equal '/pegasus', uri.path
  end

  # Nitro v6 instances drop the server's replies on TCP flows idle for 350s.
  def test_database_connection_pool_expires_connections_before_nitro_idle_timeout
    db = Cdo::Sequel.database_connection_pool('mysql2://root@localhost/dashboard')
    assert_operator db.pool.connection_expiration_timeout, :<, 350
  ensure
    db&.disconnect
  end

  # RDS Proxy pins a session that sets SQL_AUTO_IS_NULL, and lends a session only connections whose settings match its
  # own, so Sequel must leave every session setting but the character set at the server's value.
  def test_database_connection_pool_keeps_the_server_session_settings
    db = Cdo::Sequel.database_connection_pool('mysql2://root@localhost/dashboard')
    assert_empty db.send(:mysql_connection_setting_sqls)
  ensure
    db&.disconnect
  end
end
