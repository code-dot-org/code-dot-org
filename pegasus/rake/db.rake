require lib_dir 'cdo/data/logging/rake_task_event_logger'
require lib_dir 'cdo/sequel'
include TimedTaskWithLogging

Sequel.extension :migration

def migrations_dir
  pegasus_dir('migrations')
end

# Creates the MySQL database with the given database if it doesn't exist already.
def create_database(name)
  execute_db_statement("CREATE DATABASE IF NOT EXISTS #{name}")
end

# Drops the MySQL database
def drop_database(name)
  execute_db_statement("DROP DATABASE #{name}")
end

# Runs `statement` as the `writer` SQL user without selecting a database, since the statement may create it.
def execute_db_statement(statement)
  credential = CDO.db_credential_writer
  server = Cdo::Sequel.mysql2_uri(
    host: CDO.db_endpoint_writer,
    port: CDO.db_endpoint_writer_port,
    username: credential['username'],
    password: credential['password']
  )
  Sequel.connect(server, test: false) {|db| db.run(statement)}
end

namespace :db do
  desc 'Prints current schema version'
  timed_task_with_logging :version do
    version =
      if DB.tables.include?(:schema_info)
        DB[:schema_info].first[:version]
      end || 0

    puts "Schema Version: #{version}"
  end

  desc 'Ensures that Pegasus database is created'
  timed_task_with_logging :ensure_created do
    create_database CDO.pegasus_db_name
  end

  desc 'Recreate the pegasus database (test only)'
  timed_task_with_logging recreate: [:drop, :ensure_created, :migrate]

  desc 'Drop the pegasus database (test only)'
  timed_task_with_logging :drop do
    unless [:test].include? CDO.rack_env
      raise Exception.new 'Dropping the database is only permitted in test environment.'
    end
    drop_database CDO.pegasus_db_name
  end

  desc 'Perform migration up to latest migration available'
  timed_task_with_logging :migrate do
    Sequel::Migrator.run(DB, migrations_dir)
    Rake::Task['db:version'].execute
  end

  desc 'Perform rollback to specified target or full rollback as default'
  timed_task_with_logging :rollback, :target do |_t, args|
    args.with_defaults(target: 0)

    Sequel::Migrator.run(DB, migrations_dir, target: args[:target].to_i)
    Rake::Task['db:version'].execute
  end

  desc 'Perform migration reset (full rollback and migration)'
  timed_task_with_logging :reset do
    Sequel::Migrator.run(DB, migrations_dir, target: 0)
    Sequel::Migrator.run(DB, migrations_dir)
    Rake::Task['db:version'].execute
  end
end
