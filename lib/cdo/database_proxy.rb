module Cdo
  # Which database proxy, if any, a process connects through. ActiveRecord and Sequel both use this module to initialize.
  module DatabaseProxy
    PROXYSQL = 'proxysql'.freeze
    RDSPROXY = 'rdsproxy'.freeze
    NONE = 'none'.freeze # No proxy: connect to the database endpoints directly.

    # The proxy this process uses, reconciled against what is actually installed.
    def self.selected
      proxysql_installed = !CDO.db_proxy_admin.nil?
      proxy = CDO.db_proxy.to_s.strip
      # An unset `CDO.db_proxy` preserves the current production functionality, rather than silently moving
      # connections off ProxySQL.
      proxy = proxysql_installed ? PROXYSQL : NONE if proxy.empty?
      # ProxySQL serves connections only where the Chef recipe installed it.
      proxy = NONE if proxy == PROXYSQL && !proxysql_installed
      proxy
    end

    # Whether this process connects through RDS Proxy for the ActiveRecord connection `role`.
    def self.use_rds_proxy?(role)
      return false unless selected == RDSPROXY
      case role
      # Connection multiplexing is for optimizing connections when multiple processes are executing requests
      # concurrently. Build jobs and administrative Ruby shell scripts should talk directly to the cluster's writer
      # endpoint to minimize complexity and risk.
      when :writing then CDO.running_web_application?
      # Reporting queries always go to the reporting endpoint, which can be an RDS Proxy even where `db_proxy` selects
      # none, so this can say no to a reporting connection that is proxied.
      when :reading, :reporting then true
      else false
      end
    end
  end
end
