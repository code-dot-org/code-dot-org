require 'cdo/sql_user_provisioner'

module Cdo
  # MySQL global variables that the Aurora cluster parameter group sets, that `bin/provision-sql-users` sets on the
  # community-edition MySQL servers standing in for Aurora, and that ActiveRecord sets on each session it opens
  # (dashboard/config/database.yml). RDS Proxy lends a database connection only to a client session whose settings
  # match it.
  module DatabaseServerVariables
    VALUES = {
      'sql_mode' => 'NO_AUTO_VALUE_ON_ZERO,STRICT_ALL_TABLES',
      'wait_timeout' => 28800,
    }.freeze

    # `SET PERSIST` keeps a value across server restarts. The block escapes a string for use inside SQL single quotes.
    def self.statements
      VALUES.map do |name, value|
        # MySQL rejects a quoted value for an integer variable.
        literal = value.is_a?(Integer) ? value.to_s : "'#{yield(value)}'"
        "SET PERSIST #{name} = #{literal}"
      end
    end

    # The names in VALUES whose global value on the server differs. The block returns a variable's global value.
    def self.mismatches
      VALUES.keys.reject {|name| same?(VALUES.fetch(name), yield(name))}
    end

    # Set VALUES on this deployment's MySQL server, or return nil where the Aurora cluster parameter group sets them.
    def self.provision_from_config!
      return nil if SqlUserProvisioner.aurora_cluster?

      client = SqlUserProvisioner.admin_client
      begin
        statements {|value| client.escape(value)}.each {|statement| client.query(statement)}
      ensure
        client.close
      end
      VALUES
    end

    # The names in VALUES whose global value differs on this deployment's MySQL server; empty where it can't tell.
    def self.mismatches_from_config
      return [] if SqlUserProvisioner.aurora_cluster?

      require 'mysql2'
      credential = CDO.db_credential_writer
      client = Mysql2::Client.new(
        host: CDO.db_endpoint_writer,
        port: CDO.db_endpoint_writer_port,
        username: credential['username'],
        password: credential['password'],
        connect_timeout: 2
      )
      begin
        mismatches {|name| client.query("SELECT @@GLOBAL.#{name}", as: :array).first.first}
      ensure
        client.close
      end
    rescue StandardError
      []
    end

    # MySQL reports sql_mode, a set, in its own order.
    def self.same?(expected, actual)
      expected.to_s.split(',').sort == actual.to_s.split(',').sort
    end
    private_class_method :same?
  end
end
