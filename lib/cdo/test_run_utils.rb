require_relative './rake_utils'
require_relative '../../deployment'
require 'cdo/chat_client'

module TestRunUtils
  def self.run_apps_tests
    Dir.chdir(apps_dir) do
      ChatClient.wrap('apps tests') do
        RakeUtils.system_stream_output 'DEV=1 npm run test'
      end
    end
  end

  def self.run_local_ui_test
    feature_path = File.expand_path(ENV.fetch('feature', nil))
    Dir.chdir(dashboard_dir('test/ui/')) do
      RakeUtils.system "./runner.rb --verbose --pegasus=localhost.code.org:3000 --dashboard=localhost-studio.code.org:3000 --local --headed --feature=#{feature_path}"
    end
  end

  def self.run_blockly_core_tests
    Dir.chdir(blockly_core_dir) do
      ChatClient.wrap('blockly core tests') do
        RakeUtils.system './test.sh'
      end
    end
  end

  # Files hashed to name the cached dashboard test database on S3. Globs are
  # relative to dashboard/. A cached database outlives any change to a
  # db:test:prepare input missing here.
  DASHBOARD_SEED_INPUTS = %w[
    db/schema.rb
    lib/tasks/seed.rake
    config/videos.csv
    app/models/game.rb
    app/models/concept.rb
    config/standalone_projects/**/*
    config/secret_words.csv
    config/secret_pictures.csv
    test/fixtures/files/school_districts.tsv
    test/fixtures/files/schools.tsv
    config/standards/*.csv
    config/foorm/library/**/*.json
    config/foorm/forms/**/*.json
    test/fixtures/**/*.yml
  ].freeze

  # @return [Array<String>] sorted paths, relative to root
  def self.dashboard_seed_input_files(root = dashboard_dir)
    DASHBOARD_SEED_INPUTS.
      flat_map {|pattern| Dir.glob(pattern, base: root)}.
      select {|path| File.file?(File.join(root, path))}.
      uniq.
      sort
  end

  # Names the cached database on S3. Paths are hashed along with contents
  # because some seeders name records after the file.
  def self.dashboard_seed_hash(root = dashboard_dir)
    Digest::MD5.hexdigest(
      dashboard_seed_input_files(root).
        map {|path| "#{path}:#{Digest::MD5.file(File.join(root, path))}\n"}.
        join
    )
  end

  DASHBOARD_SEED_BUCKET = 'cdo-build-package'.freeze

  def self.dashboard_seed_s3_key(seed_hash = dashboard_seed_hash)
    "test_db/#{seed_hash}.gz"
  end

  # Setup method to prepare test databases for parallel dashboard tests,
  # which can be called from the QA pass (on the chef-managed test system) or CI (Drone).
  def self.setup_dashboard_tests_parallel(upload_seed_data: false)
    # Parallel tests don't seem to run more quickly over 16 processes.
    ENV['PARALLEL_TEST_PROCESSORS'] = '16' if RakeUtils.nproc > 16

    fixture_hash = dashboard_seed_hash
    CDO.log.info "Fixture hash: #{fixture_hash}"

    # Try to fetch seed data from S3
    bucket_name = DASHBOARD_SEED_BUCKET
    s3_key = dashboard_seed_s3_key(fixture_hash)
    s3_client = Aws::S3::Client.new
    require 'zlib'
    require 'stringio'
    require 'cdo/sequel'

    seed_data = begin
      response = s3_client.get_object(bucket: bucket_name, key: s3_key)
      Zlib::GzipReader.new(response.body).read
    rescue Aws::Errors::MissingCredentialsError, Aws::S3::Errors::ServiceError
      CDO.log.info "Seed data not found on S3 at #{s3_key}"
      nil
    end

    seed_file = Tempfile.new(['db_seed', '.sql'])
    auto_inc = 's/ AUTO_INCREMENT=[0-9]*\b//'
    admin = CDO.db_credential_admin
    server = URI.parse(
      Cdo::Sequel.mysql2_uri(
        host: CDO.db_endpoint_writer,
        port: CDO.db_endpoint_writer_port,
        username: admin['username'],
        password: admin['password']
      )
    )
    database = CDO.dashboard_db_name
    opts = MysqlConsoleHelper.options(server)
    mysqldump_opts = "mysqldump #{opts} --skip-comments --set-gtid-purged=OFF --no-tablespaces"

    if seed_data
      File.write(seed_file, seed_data)
    else
      # Generate new DB contents
      ENV['TEST_ENV_NUMBER'] = '1'
      RakeUtils.rake_stream_output 'db:create db:test:prepare'
      ENV.delete 'TEST_ENV_NUMBER'
      # Store new DB contents
      `#{mysqldump_opts} #{database}1 | sed '#{auto_inc}' > #{seed_file.path}`

      if upload_seed_data
        gzip_data = Zlib::GzipWriter.wrap(StringIO.new) {|gz| IO.copy_stream(seed_file.path, gz); gz.finish}.tap(&:rewind)

        s3_client.put_object(
          bucket: bucket_name,
          key: s3_key,
          body: gzip_data,
          acl: 'public-read'
        )
        CDO.log.info "Uploaded seed data to #{s3_key}"
      else
        CDO.log.info 'Not uploading seed data to S3'
      end
    end

    # Load the seed file into every database.
    require 'parallel_tests'
    procs = ParallelTests.determine_number_of_processes(nil)
    CDO.log.info "Cloning test data across #{procs} databases..."
    databases = (1..procs).map {|i| "#{database}#{i}"}
    databases.each do |db|
      recreate_db = "DROP DATABASE IF EXISTS #{db}; CREATE DATABASE IF NOT EXISTS #{db};"
      RakeUtils.system_stream_output "echo '#{recreate_db}' | mysql #{opts}"
    end
    pipes = databases.map {|db| ">(mysql #{opts} #{db})"}.join(' ')
    RakeUtils.system_stream_output "/bin/bash -c 'tee <#{seed_file.path} #{pipes} >/dev/null'"
  end

  def self.run_dashboard_tests(parallel: false, upload_seed_data: false)
    Dir.chdir(dashboard_dir) do
      ChatClient.wrap('dashboard tests') do
        if parallel
          ENV['PARALLEL_TEST_FIRST_IS_1'] = '1'
          TestRunUtils.setup_dashboard_tests_parallel(upload_seed_data: upload_seed_data)
          RakeUtils.rake_stream_output 'parallel:test'
        else
          RakeUtils.system_stream_output "RAILS_ENV=#{rack_env}", "RACK_ENV=#{rack_env}", 'bundle', 'exec', 'rails', 'test'
        end
      end
    end
  end

  def self.run_dashboard_legacy_tests
    Dir.chdir(dashboard_legacy_dir) do
      ChatClient.wrap('dashboard legacy tests') do
        RakeUtils.rake_stream_output 'test'
      end
    end
  end

  def self.run_dashboard_cdo_contentful_engine_tests
    Dir.chdir(dashboard_engines_dir('cdo_contentful')) do
      ChatClient.wrap('dashboard cdo_contentful engine tests') do
        RakeUtils.rake_stream_output 'test', env: {'BUNDLE_GEMFILE' => dashboard_dir('Gemfile')}
      end
    end
  end

  def self.run_dashboard_hoc_legacy_engine_tests
    Dir.chdir(dashboard_dir) do
      ChatClient.wrap('dashboard hoc_legacy engine tests') do
        RakeUtils.system_stream_output "RAILS_ENV=#{rack_env}", "RACK_ENV=#{rack_env}", 'bundle', 'exec', 'rails', 'test', dashboard_engines_dir('hoc_legacy', 'test')
      end
    end
  end

  def self.run_dashboard_observability_engine_tests
    Dir.chdir(dashboard_dir) do
      ChatClient.wrap('dashboard observability engine tests') do
        RakeUtils.system_stream_output "RAILS_ENV=#{rack_env}", "RACK_ENV=#{rack_env}", 'bundle', 'exec', 'rails', 'test', dashboard_engines_dir('observability', 'test')
      end
    end
  end

  def self.run_pegasus_tests
    Dir.chdir(pegasus_dir) do
      ChatClient.wrap('pegasus tests') do
        # Make sure the pegasus database is created before running pegasus
        # tests. This might be pegasus_test (on development machines) or
        # pegasus_unittest (during ci on the test machine).
        #
        # This does not enforce that all migrations have been applied.
        # Strangely, during our CI process, this is taken care of by the
        # prepare_dbs step in shared/rake/test.rake which works because shared
        # tests run before pegasus tests.
        RakeUtils.rake_stream_output 'db:ensure_created', env: {RAILS_ENV: 'test', RACK_ENV: 'test'}
        RakeUtils.rake_stream_output 'test'
      end
    end
  end

  def self.run_shared_tests
    Dir.chdir(shared_dir) do
      ChatClient.wrap('shared tests') do
        RakeUtils.rake_stream_output 'test'
      end
    end
  end

  def self.run_lib_tests
    Dir.chdir(lib_dir) do
      ChatClient.wrap('lib tests') do
        RakeUtils.rake_stream_output 'test'
      end
    end
  end

  def self.run_python_tests
    ChatClient.wrap('python tests') do
      # Run pytest on every sub-dir in python/ that has a pyproject.toml
      Dir.glob('python/**/pyproject.toml').map {|file| File.dirname(file)}.each do |dir|
        PythonVenv.pytest dir
      end
    end
  end

  def self.run_bin_tests
    Dir.chdir(bin_dir) do
      ChatClient.wrap('bin tests') do
        RakeUtils.rake_stream_output 'test'
      end
    end
  end

  def self.run_frontend_tests
    Dir.chdir(apps_dir) do
      ChatClient.wrap('frontend tests') do
        # The Frontend-CI gate, for the frontend packages `code-dot-org/apps` consumes
        RakeUtils.system_stream_output './script/frontend-dependencies.sh release:dryrun'
      end
    end
  end
end
