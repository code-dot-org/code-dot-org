require_relative '../test_helper'
require 'cdo/geocoder'

class GeocoderTest < Minitest::Test
  include SetupTest

  def test_with_errors
    Geocoder.stubs(:search)
    original_configuration = Geocoder::Configuration.instance
    assert_equal [], Geocoder::Configuration.instance.data[:always_raise]

    # success
    Geocoder.with_errors do
      assert_equal :all, Geocoder::Configuration.instance.data[:always_raise]
      Geocoder.search('a location')
    end
    assert_equal original_configuration, Geocoder::Configuration.instance

    # failure
    assert_raises do
      Geocoder.with_errors do
        assert_equal :all, Geocoder::Configuration.instance.data[:always_raise]
        raise 'an error'
      end
    end
    assert_equal original_configuration, Geocoder::Configuration.instance
    assert_equal [], Geocoder::Configuration.instance.data[:always_raise]
  end

  def test_saucelabs_override
    assert_equal 'US', Geocoder.search('66.85.52.120').first.country_code
  end

  def test_result_adapter
    Geocoder.configure lookup: :mapbox, api_key: nil
    expected_summarize = {
      'location_p' => '47.610183,-122.337401',
      'location_street_number_s' => '1501',
      'location_route_s' => '4th Avenue',
      'location_street_address_s' => '1501 4th Avenue',
      'location_city_s' => 'Seattle',
      'location_state_s' => 'Washington',
      'location_state_code_s' => 'WA',
      'location_country_s' => 'United States',
      'location_country_code_s' => 'US',
      'location_postal_code_s' => '98101'
    }
    expected_state_code = 'WA'
    expected_country_code = 'US'
    expected_street_number = '1501'
    expected_route = '4th Avenue'
    expected_street_address = '1501 4th Avenue'
    expected_address = '1501 4th Avenue, Seattle, Washington 98101, United States'
    expected_formatted_address = '1501 4th Avenue, Seattle, Washington 98101, United States'

    location = Geocoder.search('1501 4th Ave, Seattle, WA 98101').first
    assert_equal(expected_summarize, location.summarize)
    assert_equal(expected_state_code, location.state_code)
    assert_equal(expected_country_code, location.country_code)
    assert_equal(expected_street_number, location.street_number)
    assert_equal(expected_route, location.route)
    assert_equal(expected_street_address, location.street_address)
    assert_equal(expected_address, location.address)
    assert_equal(expected_formatted_address, location.formatted_address)
  end

  def test_can_parse_result_with_empty_context_field
    Geocoder.configure lookup: :mapbox, api_key: nil
    expected_summarize = {
      'location_p' => '45.6649521968376,16.6791068850861',
      'location_route_s' => 'Croatia',
      'location_street_address_s' => 'Croatia',
      'location_country_code_s' => 'HR'
    }

    # This search resulted in a null context being returned in production
    location = Geocoder.search('Sesvete, Croatia').first
    assert_equal(expected_summarize, location.summarize)
    assert_equal('HR', location.country_code)
    assert_nil(location.state_code)
    assert_nil(location.city)
    assert_nil(location.state)
    assert_nil(location.postal_code)
    assert_nil(location.country)
    assert_nil(location.neighborhood)
  end

  def test_can_get_country_code_for_direct_country_searches
    Geocoder.configure lookup: :mapbox, api_key: nil
    # This search resulted in a null context being returned in production
    location = Geocoder.search('Croatia').first
    assert_equal('HR', location.country_code)
  end

  # FreeGeoIP (used for IP lookups) returns the raw ISO 3166-2 subdivision code as the state code, which can be longer
  # than two characters outside the US (e.g. 'ENG' for England). Columns like hoc_activity.state_code are two characters.
  def test_two_letter_state_code
    freegeoip_result = ->(region_code) {Geocoder::Result::Freegeoip.new('region_code' => region_code)}

    assert_equal 'WA', Geocoder.two_letter_state_code(freegeoip_result.call('WA'))
    assert_equal 'AN', Geocoder.two_letter_state_code(freegeoip_result.call('AN'))
    assert_equal '', Geocoder.two_letter_state_code(freegeoip_result.call(''))
    assert_nil Geocoder.two_letter_state_code(freegeoip_result.call(nil))
    # Longer subdivision codes would not fit the column, and truncating them would store a wrong value.
    assert_nil Geocoder.two_letter_state_code(freegeoip_result.call('ENG'))
    assert_nil Geocoder.two_letter_state_code(freegeoip_result.call('SCT'))
    # Results without a state code (e.g. the Sauce Labs override) are handled.
    assert_nil Geocoder.two_letter_state_code(OpenStruct.new(country_code: 'US'))
  end

  def test_localhost_lookup
    # Verify localhost lookups result in the same behavior as FreeGeoIP service for backwards compatibility
    # https://github.com/alexreisner/geocoder/blob/350cf0cc6a158d510aec3d91594d9b5718f877a9/lib/geocoder/lookups/freegeoip.rb#L41-L54
    location = Geocoder.search("127.0.0.1").first
    assert_equal("127.0.0.1", location.ip)
    assert_equal("RD", location.country_code)
    assert_equal("Reserved", location.country)
    assert_equal("0", location.latitude)
    assert_equal("0", location.longitude)
  end

  def test_freegeoip_overrides
    # Our self-hosted FreeGeoIP service only supports HTTP
    assert_equal([:http], Geocoder::Lookup::Freegeoip.new.supported_protocols)
  end
end
