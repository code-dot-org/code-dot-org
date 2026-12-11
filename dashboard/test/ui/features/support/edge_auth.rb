require 'base64'

# Internal environments sit behind a Basic Auth gate at CloudFront
# (aws/cloudformation/edge-auth.js.erb). Remote browsers cannot answer the
# prompt, so they carry the credential in a cookie the gate also accepts.
EDGE_AUTH_COOKIE = 'cdo_edge_auth'.freeze

def edge_auth_credential
  username, password = ENV.values_at('EDGE_AUTH_USERNAME', 'EDGE_AUTH_PASSWORD')
  return nil if username.to_s.empty? || password.to_s.empty?
  [username, password]
end

# Options for HTTParty requests made from the test runner itself.
def edge_auth_http_options
  username, password = edge_auth_credential
  username ? {basic_auth: {username: username, password: password}} : {}
end

def present_edge_auth_credential(browser)
  username, password = edge_auth_credential
  host = ENV.fetch('DASHBOARD_TEST_DOMAIN', nil)
  return if username.nil? || host.nil? || test_local?
  # The cookie can only be set on a page of its host; /health_check is not gated.
  browser.navigate.to "https://#{host}/health_check"
  browser.manage.add_cookie(
    name: EDGE_AUTH_COOKIE,
    value: Base64.strict_encode64("#{username}:#{password}"),
    secure: true
  )
end
