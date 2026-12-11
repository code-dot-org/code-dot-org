require 'base64'
require 'uri'
require 'open-uri'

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

    # Studio hosts behind the gate, in every environment that shares the credential.
    # Main hosts (test.code.org and the like) are not served by gated distributions.
    GATED_HOST = /\A(?:(?:test|staging|levelbuilder)-studio\.code\.org|adhoc-[a-z0-9-]+-studio\.cdn-code\.org)\z/

    def self.gated_host?(host)
      GATED_HOST.match?(host.to_s.downcase)
    end

    # The credential for a request to url, or nil unless url is https on a gated
    # host and this environment holds the credential. Production never does.
    def self.credential_for(url)
      return nil if CDO.rack_env?(:production)
      uri = url.is_a?(URI::Generic) ? url : URI.parse(url.to_s)
      return nil unless uri.scheme == 'https' && gated_host?(uri.host)
      credential
    rescue URI::InvalidURIError
      nil
    end

    # Headers that pass the gate for a request to url; empty when none apply.
    def self.headers_for(url)
      credential = credential_for(url)
      credential ? {'Authorization' => credential.authorization_header} : {}
    end

    # For requests whose Authorization header already carries other credentials:
    # the gate falls back to its cookie and leaves a non-Basic header in place.
    def self.cookie_for(url)
      credential = credential_for(url)
      credential ? "#{COOKIE_NAME}=#{credential.token}" : nil
    end

    # URI#open with the gate credential. open-uri keeps headers across redirects,
    # so each hop is opened separately with headers for its own host.
    def self.open_uri(url, redirect_limit: 5)
      uri = URI.parse(url.to_s)
      uri.open(headers_for(uri).merge(redirect: false))
    rescue OpenURI::HTTPRedirect => exception
      raise if redirect_limit <= 0
      open_uri(exception.uri, redirect_limit: redirect_limit - 1)
    end
  end
end
