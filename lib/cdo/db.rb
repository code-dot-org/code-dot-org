require 'uri'
require 'cdo/sequel'
require 'sequel'

# rubocop:disable CustomCops/PegasusDbUsage
PEGASUS_DB = Cdo::Sequel.database_connection_pool Cdo::Sequel.pegasus_writer_uri
POSTE_DB = PEGASUS_DB
# Use Pegasus as the default database for Sequel Models.
Sequel::Model.db = PEGASUS_DB
# rubocop:enable CustomCops/PegasusDbUsage

DASHBOARD_DB = Cdo::Sequel.database_connection_pool Cdo::Sequel.dashboard_writer_uri
