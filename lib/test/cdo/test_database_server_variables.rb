require_relative '../test_helper'
require 'cdo/database_server_variables'

class DatabaseServerVariablesTest < Minitest::Test
  VALUES = Cdo::DatabaseServerVariables::VALUES

  def test_statements_quote_and_escape_strings_but_not_integers
    statements = Cdo::DatabaseServerVariables.statements {|value| "escaped(#{value})"}

    assert_includes statements, "SET PERSIST wait_timeout = #{VALUES.fetch('wait_timeout')}"
    assert_includes statements, "SET PERSIST sql_mode = 'escaped(#{VALUES.fetch('sql_mode')})'"
  end

  def test_mismatches_ignore_the_order_of_sql_mode
    reordered = VALUES.fetch('sql_mode').split(',').reverse.join(',')
    server = VALUES.transform_values(&:to_s).merge('sql_mode' => reordered)
    mismatched = Cdo::DatabaseServerVariables.mismatches {|name| server.fetch(name)}

    assert_empty mismatched
  end

  def test_mismatches_name_each_differing_variable
    server = {'sql_mode' => 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES', 'wait_timeout' => VALUES.fetch('wait_timeout')}
    mismatched = Cdo::DatabaseServerVariables.mismatches {|name| server.fetch(name)}

    assert_equal ['sql_mode'], mismatched
  end

  def test_provision_from_config_does_nothing_on_an_aurora_cluster
    CDO.stubs(:db_cluster_id).returns('autoscale-prod-cluster')

    assert_nil Cdo::DatabaseServerVariables.provision_from_config!
  end

  # These servers never run `bin/provision-sql-users`, so they start with the values instead.
  def test_container_mysql_servers_start_with_the_values
    %w[k8s/helm/templates/services/mysql.yaml docker/rails/compose.yaml].each do |path|
      definition = File.read(File.expand_path("../../../#{path}", __dir__))
      VALUES.each do |name, value|
        assert_includes definition, "--#{name.tr('_', '-')}=#{value}", "#{path} must start mysqld with #{name}"
      end
    end
  end
end
