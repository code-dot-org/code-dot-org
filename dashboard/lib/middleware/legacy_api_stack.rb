# frozen_string_literal: true

require 'shared_resources'
require_relative '../../legacy/middleware/animation_library_api'
require_relative '../../legacy/middleware/channels_api'
require_relative '../../legacy/middleware/files_api'
require_relative '../../legacy/middleware/net_sim_api'
require_relative '../../legacy/middleware/sound_library_api'

module Middleware
  # Groups the legacy Sinatra applications into a single Rack middleware stack.
  # Each app is configured to re-raise unhandled errors so downstream Rails
  # exceptions can continue propagating to Rails' exception-handling middleware.
  class LegacyApiStack
    APPS = [
      FilesApi,
      ChannelsApi,
      SharedResources,
      NetSimApi,
      AnimationLibraryApi,
      SoundLibraryApi,
    ].freeze

    # The marketing site needs to make authenticated POST requests
    # cross-origin to learning platform, such as when submitting the
    # Amazon Future Engineers form. Bypass the default behavior of dropping
    # the session for the official marketing site hostnames.
    def self.permitted_origins
      origins = [CDO.code_org_url('', 'https:'), *CDO.marketing_sites_hosts]
      # Codespaces rewrites the Origin header to `http://localhost:[port]`,
      # the forwarded port. These are permitted only when running in Codespaces.
      origins += %w[http://localhost:3000 http://localhost:9000] if codespaces?
      origins
    end

    def self.protection
      options = {permitted_origins: permitted_origins}
      # The Codespaces tunnel can send an X-Real-IP absent from X-Forwarded-For,
      # which IPSpoofing takes for an attack and answers by clearing the session.
      options[:except] = [:ip_spoofing] if codespaces?
      options
    end

    def self.codespaces?
      Rails.env.development? && ENV['CODESPACES'].present?
    end

    def initialize(app)
      protection = self.class.protection
      @app = Rack::Builder.new do
        APPS.each do |middleware|
          # Prevent Sinatra from converting downstream exceptions into generic 500
          # responses before Rails has a chance to handle them appropriately.
          middleware.set :raise_errors, true
          middleware.set :show_exceptions, false
          middleware.set :protection, protection

          use middleware
        end

        run app
      end.to_app
    end

    def call(env)
      @app.call(env)
    end
  end
end
