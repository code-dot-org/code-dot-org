require 'test_helper'
require 'webmock/minitest'
WebMock.disable_net_connect!(allow_localhost: true)

class MediaProxyControllerTest < ActionController::TestCase
  IMAGE_URI = 'http://images.code.org/foo.jpg'
  BLOCKED_IMAGE_URI = 'http://www.example.com/foo.jpg'
  SOUND_URI = 'http://audio.code.org/foo.mp3'
  ANTHEM_URI = 'http://www.nationalanthems.info/af.mp3'
  # Allowlisted for student web requests, but not a media source.
  DATA_API_URI = 'http://api.themoviedb.org/foo.jpg'
  IMAGE_DATA = 'JPG_\u0000\u00FF'.force_encoding(Encoding::BINARY)
  PUBLIC_IP = '93.184.216.34'.freeze

  test "should fetch proxied media in all content types" do
    content_types = [
      'image/bmp', 'image/x-windows-bmp', 'image/gif', 'image/jpeg',
      'image/png', 'image/svg+xml', 'audio/basic', 'audio/mid', 'audio/mpeg',
      'audio/mp3', 'audio/mp4', 'audio/ogg', 'audio/vnd.wav'
    ]

    content_types.each do |content_type|
      stub_request(:get, IMAGE_URI).to_return(body: IMAGE_DATA, headers: {content_type: content_type})
      get :get, params: {u: IMAGE_URI}
      assert_response :success
      assert_equal content_type, response.content_type
      cache_control = response['Cache-Control']
      assert cache_control =~ /public/i, 'Response should be publically cacheable'
      assert cache_control =~ /max-age=#{ActiveSupport::Duration.build(10.years).to_i}/i, 'Response should expired in 10 years'
      assert_includes(cache_control, 'no-transform')
      assert_equal response['Content-Transfer-Encoding'], 'binary'
      assert_equal response['Content-Disposition'], 'inline'
      assert_equal IMAGE_DATA, response.body
    end
  end

  test "should fetch proxied media with redirects" do
    # Cycle through a redirect followed by the actual data.
    stub_request(:get, IMAGE_URI).to_return(
      {body: 'Redirect', status: 302, headers: {location: IMAGE_URI}},
      {body: IMAGE_DATA, headers: {content_type: 'image/jpeg'}}
    )
    get :get, params: {u: IMAGE_URI}
    assert_response :success
    assert_equal IMAGE_DATA, response.body
  end

  test "should fail if invalid URL" do
    stub_request(:get, IMAGE_URI).to_return(body: IMAGE_DATA, headers: {content_type: 'image/jpeg'})
    bad_uri = '/foo'
    get :get, params: {u: bad_uri}
    assert_response 400
  end

  test "should fail if missing URL" do
    stub_request(:get, IMAGE_URI).to_return(body: IMAGE_DATA, headers: {content_type: 'image/jpeg'})
    get :get, params: {foo: 'bar'}
    assert_response 400
  end

  test "should fail if hostname is not allowlisted" do
    get :get, params: {u: BLOCKED_IMAGE_URI}
    assert_response 400
    assert_includes response.body, "not in the list of allowed hostnames"
  end

  test "should fetch media from a code.org subdomain" do
    IPSocket.stubs(:getaddress).returns(PUBLIC_IP)
    stub_request(:get, SOUND_URI).to_return(body: IMAGE_DATA, headers: {content_type: 'audio/mpeg'})
    get :get, params: {u: SOUND_URI}
    assert_response :success
    assert_equal IMAGE_DATA, response.body
  end

  test "sends the edge auth credential to gated hosts only, per redirect hop" do
    IPSocket.stubs(:getaddress).returns(PUBLIC_IP)
    CDO.stubs(:edge_auth_credential).returns('engineer:hunter2')
    gated_uri = 'https://levelbuilder-studio.code.org/blockly/media/foo.mp3'
    basic = "Basic #{Base64.strict_encode64('engineer:hunter2')}"
    stub_request(:get, gated_uri).with(headers: {'Authorization' => basic}).
      to_return(status: 302, headers: {location: SOUND_URI})
    stub_request(:get, SOUND_URI).to_return(body: IMAGE_DATA, headers: {content_type: 'audio/mpeg'})
    get :get, params: {u: gated_uri}
    assert_response :success
    assert_requested(:get, SOUND_URI) {|request| !request.headers.key?('Authorization')}
  end

  test "should fetch media from an allowlisted audio host" do
    IPSocket.stubs(:getaddress).returns(PUBLIC_IP)
    stub_request(:get, ANTHEM_URI).to_return(body: IMAGE_DATA, headers: {content_type: 'audio/mpeg'})
    get :get, params: {u: ANTHEM_URI}
    assert_response :success
    assert_equal IMAGE_DATA, response.body
  end

  test "should fail for hostnames allowlisted only for student web requests" do
    IPSocket.stubs(:getaddress).returns(PUBLIC_IP)
    get :get, params: {u: DATA_API_URI}
    assert_response 400
    assert_includes response.body, "not in the list of allowed hostnames"
  end

  test "can't access loopback IP addresses" do
    get :get, params: {u: 'http://0.0.0.0'}
    assert_response 400
  end

  test "should fail if too many redirects" do
    response = {body: 'Redirect', status: 302, headers: {location: IMAGE_URI}}
    stub_request(:get, IMAGE_URI).to_return(
      response,
      response,
      response,
      response,
      response,
      response
    )
    get :get, params: {u: IMAGE_URI}
    assert_response 500
  end

  test "should fail on unauthorized content types" do
    stub_request(:get, IMAGE_URI).to_return(body: IMAGE_DATA, headers: {content_type: 'text/html'})
    get :get, params: {u: IMAGE_URI}
    assert_response 400
  end

  test "should pass through server errors" do
    stub_request(:get, IMAGE_URI).to_return(body: IMAGE_DATA, headers: {content_type: 'image/jpeg'}, status: 503)
    get :get, params: {u: IMAGE_URI}
    assert_response 503
  end

  test "should return 400 on upstream timeouts" do
    stub_request(:get, IMAGE_URI).to_timeout
    get :get, params: {u: IMAGE_URI}
    assert_response 400
    assert_includes response.body, 'Network error'
  end

  test "should return 400 on SSL errors" do
    stub_request(:get, IMAGE_URI).to_raise(OpenSSL::SSL::SSLError)
    get :get, params: {u: IMAGE_URI}
    assert_response 400
    assert_includes response.body, 'Remote host SSL certificate error'
  end

  test "should return 400 on EOF errors" do
    stub_request(:get, IMAGE_URI).to_raise(EOFError)
    get :get, params: {u: IMAGE_URI}
    assert_response 400
    assert_includes response.body, 'Remote host closed the connection'
  end
end
