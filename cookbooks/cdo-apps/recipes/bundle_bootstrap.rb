# Bootstrap the first `bundle install` on a new system.

# Although 'rake build' runs `bundle install` itself to keep our gems up to date,
# the Rakefile itself depends on gems to begin with so this bootstrap step is necessary.

env = node.chef_environment
user = node[:user]
home = node[:home]
root = File.join home, env
rack_envs = [:development, :production, :adhoc, :staging, :test, :levelbuilder, :integration]
without = rack_envs - [env.to_sym]
cores = ENV['SPROCKETS_DERAILLEUR_WORKER_COUNT'] || node['cpu']['total']
env = {
  'BUNDLE_WITHOUT' => without.join(':'),
  'BUNDLE_GEMFILE' => "#{root}/Gemfile",
  'BUNDLE_JOBS' => cores.to_s,
  # Ignore any existing 'remembered options' in favor of the provided environment.
  # Ref:
  # http://bundler.io/man/bundle-install.1.html#REMEMBERED-OPTIONS
  # http://bundler.io/man/bundle-config.1.html
  'BUNDLE_IGNORE_CONFIG' => '1',
  # Avoid writing 'remembered options' to the default local config (./bundle/config).
  'BUNDLE_APP_CONFIG' => "#{Chef::Config[:file_cache_path]}/.bundle",
  # Install gems to vendor/bundle as per https://bundler.io/guides/deploying.html
  'BUNDLE_DEPLOYMENT' => 'true',
}
node.default['cdo-apps']['bundle_env'] = env
directory(env['BUNDLE_APP_CONFIG']) {owner user; group user}

# Export bundler environment to project root config ($HOME/$REPO/.bundle/config).
# Used in case we run 'bundle' manually without the provided environment.
directory("#{root}/.bundle") {owner user; group user}
file "#{root}/.bundle/config" do
  owner user
  group user
  content env.to_yaml
end

install_env = node['cdo-apps']['bundle_env']
if node.chef_environment == 'adhoc'
  # Git 2.25 can reject a locked commit when Bundler retries with a full clone.
  install_env = install_env.merge('GIT_CONFIG_PARAMETERS' => "'protocol.version=2'")

  # Bundler treats a directory left by a failed Git checkout as an installed revision.
  if node.name.to_s.start_with?('ami-')
    execute 'preserve incomplete Bundler Git checkouts' do
      cwd root
      group user
      user user
      command <<~'SH'
        ruby -rtmpdir - <<'RUBY'
        Dir.glob('vendor/bundle/ruby/*/bundler/gems/*-????????????').each do |path|
          next unless path.match?(/-[0-9a-f]{12}\z/) && File.directory?(path) && !File.symlink?(path)
          git = File.join(path, '.git')
          next unless File.directory?(git) && !File.symlink?(git) && !File.exist?(File.join(git, 'index'))
          next unless Dir.children(path) == ['.git']

          backup = Dir.mktmpdir('.incomplete-', File.dirname(path))
          File.rename(path, File.join(backup, File.basename(path)))
          puts "Preserved incomplete Git checkout in #{backup}"
        end
        RUBY
      SH
    end
  end
end

# Run initial bundle install
execute 'bundle install' do
  cwd root
  environment install_env
  group user
  user user
  not_if 'bundle check', cwd: root
end
