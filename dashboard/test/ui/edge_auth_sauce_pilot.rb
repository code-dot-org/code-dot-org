# Manual pilot check on a trusted CI worker with Sauce Connect installed.
# Run from dashboard with bundle exec ruby test/ui/edge_auth_sauce_pilot.rb HOST
# Use a separate checkout per simultaneous run (Sauce Connect has a checkout-local log).
require_relative '../../../deployment'
require 'cdo/sauce_connect'
require 'securerandom'
require 'uri'
require_relative 'utils/selenium_browser'

host = ARGV.fetch(0)
tunnel = "edge-auth-pilot-#{SecureRandom.hex(8)}"
browser = nil
started = false
begin
  Cdo::SauceConnect.start_sauce_connect(pilot_host: host, tunnel_name: tunnel)
  started = true
  options = Selenium::WebDriver::Chrome::Options.new
  options.add_option('sauce:options', {
    username: CDO.saucelabs_username,
    accessKey: CDO.saucelabs_authkey,
    tunnelName: tunnel,
    name: 'Edge Auth pilot, application sign-in',
  })
  browser = SeleniumBrowser.remote('https://ondemand.us-west-1.saucelabs.com/wd/hub', options: options)
  browser.manage.timeouts.page_load = 45
  browser.navigate.to("https://#{host}/users/sign_in")
  Selenium::WebDriver::Wait.new(timeout: 15).until do
    page = URI.parse(browser.current_url)
    page.scheme == 'https' && page.host == host &&
      browser.find_elements(css: 'form input[type=password]').any?(&:displayed?)
  end
  puts "Application sign-in reached on #{host} through the pilot tunnel."
ensure
  begin
    browser&.quit
  ensure
    Cdo::SauceConnect.stop_sauce_connect if started
  end
end
