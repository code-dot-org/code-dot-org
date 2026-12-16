# Long-lived servers such as the AMI builder keep ProxySQL installed until this recipe removes it.

service 'proxysql' do
  action [:stop, :disable]
end

package 'proxysql' do
  action :purge
end

file '/etc/proxysql.cnf' do
  action :delete
end

directory '/var/lib/proxysql' do
  recursive true
  action :delete
end

file "#{Chef::Config[:file_cache_path]}/proxysql_2.7.0-ubuntu20_amd64.deb" do
  action :delete
end
