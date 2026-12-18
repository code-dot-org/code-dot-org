require_relative '../../deployment'

namespace :mysql do
  desc 'Provision the non-root writer and reader MySQL users, and set the MySQL global variables Aurora sets.'
  task :provision do
    sh deploy_dir('bin', 'provision-mysql')
  end
end
