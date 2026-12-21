require 'geocoder'
require 'geocoder/results/mapbox'
require 'geocoder/lookups/freegeoip'
require "active_support/cache/redis_cache_store"
require 'retryable'

module Geocoder
  module Result
    class Base
      def summarize(prefix = 'location_')
        {}.tap do |results|
          results['location_p'] = "#{latitude},#{longitude}" if latitude && longitude
          %w(street_number route street_address city state state_code country country_code postal_code).each do |component_name|
            component = try component_name
            results["#{prefix}#{component_name}_s"] = component unless component.nil? || component.empty?
          end
        end
      end

      # Left over from when we used to use Google as our Geocoder service. This should be removed once none of our code
      # depends on it.
      def formatted_address
        address
      end

      def relevance
        1.0
      end
    end

    # This override for the Mapbox class is being added because we are transition from call the Google Maps location
    # services to the Mapbox location services. Unfortunately, the data from Mapbox service is significantly different
    # than the Google responses. In order for our existing code to keep working, this adapter will alter the Mapbox
    # to give data in the same format as the Google response.
    # The long term fix would be to add our own API wrapper for Geocoder responses and then refactor the rest of the
    # codebase to depend on that API instead of directly on the Google/Mapbox API. However, we need this adapter patch
    # quickly before the Google Maps API is turned off for us.
    module CdoResultAdapter
      def state_code
        # e.g. 'US-WA', 'GB-ENG'
        country_state_code = mapbox_context('region')&.[]('short_code')
        # The state code comes after the '-'
        country_state_code&.split('-')&.last&.upcase
      end

      def country_code
        # The Mapbox result parser in the Geocoder gem doesn't extract the country code direct searches of a country
        # so we will extract the country code ourselves.
        if @data['place_type'] == ['country']
          return @data['properties']&.[]('short_code')&.upcase
        end
        mapbox_context('country')&.[]('short_code')&.upcase
      end

      def street_number
        data['address']
      end

      def route
        data['text']
      end

      def street_address
        "#{data['address']} #{data['text']}".strip
      end

      def address
        data['place_name']
      end

      def relevance
        data['relevance']
      end

      private def mapbox_context(name)
        context.map do |c|
          c if c['id']&.match?(Regexp.new(name))
        end&.compact&.first
      end
    end
    Mapbox.prepend CdoResultAdapter
  end

  RETRIES = 2

  def self.find(query, options = {})
    Retryable.retryable(on: [Redis::CannotConnectError, Timeout::Error], tries: RETRIES) do
      search(query, options).first
    end
  end

  # Returns the location's state code only if it fits in a two-character column (e.g. hoc_activity.state_code), else nil.
  # IP lookups (FreeGeoIP) return the raw subdivision code, which is longer than two characters for some regions
  # (e.g. 'ENG' for England). Truncating such a code would store a wrong value, so it is dropped instead.
  # @param location [Geocoder::Result::Base, #state_code] a geocoder result
  # @return [String, nil]
  def self.two_letter_state_code(location)
    state_code = location.try(:state_code)
    state_code unless state_code && state_code.length > 2
  end

  # Temporarily, for a given block, configure Geocoder to raise all errors.
  # Normally Geocoder swallows errors. There is no way to tell if an empty result
  # is a successful query for a nonexistent location, or a failed query.
  # See https://github.com/alexreisner/geocoder#error-handling
  # @yield [] block to execute with raising errors enabled
  def self.with_errors
    previous_always_raise_configuration = Geocoder::Configuration.instance.data[:always_raise]
    begin
      Geocoder.configure(always_raise: :all)
      yield
    ensure
      Geocoder.configure(always_raise: previous_always_raise_configuration)
    end
  end

  # Override Geocoder#search to ensure all queries for Sauce Labs IP addresses resolve to the United States.
  module SauceLabsOverride
    # Ref: https://support.saucelabs.com/hc/en-us/articles/115003359593-IP-Blocks-Used-by-Sauce-Labs-Services
    SAUCELABS_CIDR = [
      IPAddr.new('162.222.72.0/21'),
      IPAddr.new('66.85.48.0/21')
    ]

    def search(query, options = {})
      ip = begin
        IPAddr.new(query)
      rescue
        nil
      end
      if SAUCELABS_CIDR.any? {|cidr| cidr.include?(ip)}
        [OpenStruct.new(country_code: 'US', country: 'United States')]
      else
        super
      end
    end
  end
  singleton_class.prepend SauceLabsOverride

  # Override Geocoder#search to default to the same behavior as the FreeGeoIP service used on our staging and production
  # servers. Localhost lookups are usually because UI tests are making requests and we want our developer and CI
  # environments to behave similar to production and staging.
  # https://github.com/alexreisner/geocoder/blob/350cf0cc6a158d510aec3d91594d9b5718f877a9/lib/geocoder/lookups/freegeoip.rb#L41-L54
  module LocalhostOverride
    def search(query, options = {})
      ip = begin
        IPAddr.new(query)
      rescue
        nil
      end
      if ip&.loopback?
        [OpenStruct.new(
          ip: ip.to_s,
          country_code: 'RD',
          country: 'Reserved',
          longitude: '0',
          latitude: '0'
        )]
      else
        super
      end
    end
  end
  singleton_class.prepend LocalhostOverride
end

# We need to override some of the behavior of Geocoder::Lookup::Freegeoip in order for is to work with our self-hosted
# FreeGeoIP service.
module FreegeoipOverride
  # Our self-hosted service only supports HTTP but Geocoder::Lookup::Freegeoip is configured to only use HTTPS.
  def supported_protocols
    [:http]
  end
end
Geocoder::Lookup::Freegeoip.prepend FreegeoipOverride

def geocoder_config
  {
    cache: Hash.new,
    timeout: 10,
    units: :km,
  }.tap do |config|
    config[:cache] = ActiveSupport::Cache::RedisCacheStore.new(
      url: CDO.redis_url,
      expires_in: 1.week,

      # Because this is used outside of the context of a Rails application,
      # starting in Rails 7.1 it will by default attempt to use a deprecated
      # serializer. If in the future we restrict this module to Dashboard or
      # if a future version of Rails uses supported defaults, we can safely
      # remove this line.
      serializer: ActiveSupport::Cache::SerializerWithFallback[:marshal_7_1]
    )
    if CDO.mapbox_access_token
      config[:lookup] = :mapbox
      config[:use_https] = true
      config[:api_key] = CDO.mapbox_access_token
    end
    if CDO.freegeoip_host
      config[:ip_lookup] = :freegeoip
      config[:freegeoip] = {host: CDO.freegeoip_host}
    end
  end
end

Geocoder.configure(geocoder_config)
