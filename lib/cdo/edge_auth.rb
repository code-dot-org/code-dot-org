require 'base64'

module Cdo
  # Client side of the shared Basic Auth gate in front of internal environments
  # (aws/cloudformation/edge-auth.js.erb). Automated callers use this to reach
  # test, staging, levelbuilder and adhoc through CloudFront.
  module EdgeAuth
    # Must match COOKIE_NAME in aws/cloudformation/edge-auth.js.erb.
    COOKIE_NAME = 'cdo_edge_auth'.freeze

    Credential = Struct.new(:username, :password) do
      def token
        Base64.strict_encode64("#{username}:#{password}")
      end

      def authorization_header
        "Basic #{token}"
      end

      # Hands the credential to child processes without putting it on a command line.
      def env
        {'EDGE_AUTH_USERNAME' => username, 'EDGE_AUTH_PASSWORD' => password}
      end

      def inspect
        "#<#{self.class.name} username=#{username.inspect}>"
      end
      alias_method :to_s, :inspect
    end

    # The credential from CDO.edge_auth_credential ("username:password"), or nil
    # when this environment has none configured.
    def self.credential
      parse(CDO.edge_auth_credential)
    rescue StandardError => exception
      not_found = defined?(Aws::SecretsManager::Errors::ResourceNotFoundException) &&
        exception.is_a?(Aws::SecretsManager::Errors::ResourceNotFoundException)
      raise unless not_found
      nil
    end

    def self.parse(value)
      username, password = value.to_s.split(':', 2)
      return nil if username.to_s.empty? || password.to_s.empty?
      Credential.new(username, password)
    end

    # Environment for a child process; empty when no credential is configured.
    def self.env
      credential&.env || {}
    end
  end
end
