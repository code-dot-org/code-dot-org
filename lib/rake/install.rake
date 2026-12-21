require_relative '../../deployment'
require 'cdo/rake_utils'
require lib_dir 'cdo/data/logging/rake_task_event_logger'
include TimedTaskWithLogging

namespace :install do
  desc 'Install Git hooks.'
  timed_task_with_logging :hooks do
    files = %w(
      pre-commit
      post-checkout
      post-merge
    )
    git_path = ".git/hooks"

    files.each do |f|
      path = "../../tools/hooks/#{f}"
      RakeUtils.ln_s path, "#{git_path}/#{f}"
    end

    # Include custom `.gitconfig`.
    RakeUtils.system 'git config', '--local include.path ../.gitconfig'
  end

  desc 'Create default locals.yml file if it doesn\'t exist'
  timed_task_with_logging :locals_yml do
    config_file = deploy_dir('locals.yml')
    config_defaults = deploy_dir('locals.yml.default')
    unless File.exist?(config_file)
      RakeUtils.system 'cp', config_defaults, config_file
    end
  end

  timed_task_with_logging :apps do
    if RakeUtils.local_environment?
      RakeUtils.install_npm
    end
  end

  desc 'Install Dashboard rubygems and setup database.'
  timed_task_with_logging :dashboard do
    if RakeUtils.local_environment?
      Dir.chdir(dashboard_dir) do
        RakeUtils.bundle_install
        RakeUtils.python_venv_install

        if ENV['CI']
          if ENV['CI_JOB'] == 'unit_tests'
            # Prepare for dashboard unit tests to run.
            RakeUtils.rake_stream_output 'db:create db:test:prepare'
          else
            # If we don't already have a database that's been restored from a
            # cache, prepare one from scratch by creating the database and loading
            # the schema. If we do, make sure it's up to date with the branch
            # being tested. Either way, seeding will be performed in a later step.
            RakeUtils.rake_stream_output 'db:setup_or_migrate'
          end
        else
          RakeUtils.rake_stream_output 'dashboard:setup_db', ([:adhoc, :development].include?(rack_env) ? '--trace' : nil)
        end
      end
    end
  end

  desc 'Install Pegasus rubygems and setup database.'
  timed_task_with_logging :pegasus do
    if RakeUtils.local_environment?
      Dir.chdir(pegasus_dir) do
        RakeUtils.bundle_install
        RakeUtils.rake 'pegasus:setup_db'
      end
    end
  end

  tasks = []
  tasks << :hooks if rack_env?(:development)
  tasks << :locals_yml if rack_env?(:development)
  # Ahead of :dashboard and :pegasus, because the first thing either does with a database is open a connection as the
  # writer or reader SQL user, and after :locals_yml, whose output `bin/provision-mysql` reads.
  tasks << 'mysql:provision' if RakeUtils.local_environment? && (CDO.build_dashboard || CDO.build_pegasus)
  tasks << :apps if CDO.build_apps
  tasks << :dashboard if CDO.build_dashboard
  tasks << :pegasus if CDO.build_pegasus
  timed_task_with_logging all: tasks
end
desc 'Install all OS dependencies.'
timed_task_with_logging install: ['install:all']
