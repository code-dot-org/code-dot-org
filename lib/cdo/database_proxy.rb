module Cdo
  # Which database proxy, if any, a process connects through. ActiveRecord and Sequel both use this module to initialize.
  module DatabaseProxy
    RDSPROXY = 'rdsproxy'.freeze
    NONE = 'none'.freeze # No proxy: connect to the database endpoints directly.

    # The proxy this process uses.
    def self.selected
      CDO.db_proxy.to_s.strip == RDSPROXY ? RDSPROXY : NONE
    end

    # Whether this process sends its writes through RDS Proxy. Connection multiplexing is for optimizing connections
    # when multiple processes are executing requests concurrently. Build jobs and administrative Ruby shell
    # scripts should talk directly to the cluster's writer endpoint to minimize complexity and risk.
    def self.rds_proxy_for_writes?
      selected == RDSPROXY && CDO.running_web_application?
    end
  end
end
