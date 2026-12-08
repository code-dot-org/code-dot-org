#
# Cookbook Name:: cdo-mysql
# Recipe:: default
#

include_recipe 'cdo-mysql::client'

include_recipe 'cdo-mysql::server' if node['cdo-mysql']['local_server']
