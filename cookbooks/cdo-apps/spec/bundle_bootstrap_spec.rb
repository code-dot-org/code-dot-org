require 'chefspec'

describe 'cdo-apps::bundle_bootstrap' do
  let(:chef_run) do
    allow(Chef::Environment).to receive(:load).and_return(Chef::Environment.new)
    stub_command('bundle check').and_return(false)
    recipe = File.expand_path("../recipes/bundle_bootstrap.rb", __dir__)
    runner = ChefSpec::SoloRunner.new(platform: 'ubuntu', version: '20.04') do |node|
      node.chef_environment = chef_environment
      node.automatic['cpu']['total'] = 2
      node.automatic[:home] = '/home/ubuntu'
      node.automatic[:user] = 'ubuntu'
    end
    runner.converge_block {from_file(recipe)}
  end

  let(:install_env) {chef_run.execute('bundle install').environment}

  context 'on an ad hoc' do
    let(:chef_environment) {'adhoc'}

    it 'uses Git protocol v2 only during the first bundle install' do
      expect(install_env['GIT_CONFIG_PARAMETERS']).to eq("'protocol.version=2'")
      expect(install_env['BUNDLE_DEPLOYMENT']).to eq('true')
      expect(chef_run.node['cdo-apps']['bundle_env']).not_to have_key('GIT_CONFIG_PARAMETERS')
    end
  end

  context 'in production' do
    let(:chef_environment) {'production'}

    it 'keeps the default Git protocol' do
      expect(install_env).not_to have_key('GIT_CONFIG_PARAMETERS')
    end
  end
end
