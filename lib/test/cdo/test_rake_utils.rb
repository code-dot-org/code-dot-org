require_relative '../test_helper'
require 'cdo/rake_utils'
require 'webmock/minitest'

class RakeUtilsTest < Minitest::Test
  describe 'system_stream_output' do
    # The args are joined into one shell line, so the script needs its own quotes.
    SECRET_IS_SET = %q(sh -c 'test -n "$SECRET"')

    it 'passes env_secrets to the child and logs the name redacted' do
      CDO.log.expects(:info).with {|line| line.include?('SECRET=<redacted>') && !line.include?('s3cret')}

      status = RakeUtils.system_stream_output(SECRET_IS_SET, env_secrets: {'SECRET' => 's3cret'})

      assert_equal 0, status
    end

    it 'fails the child without env_secrets' do
      CDO.log.stubs(:info)

      assert_raises(RuntimeError) {RakeUtils.system_stream_output(SECRET_IS_SET)}
    end

    it 'raises when the child fails' do
      CDO.log.stubs(:info)

      assert_raises(RuntimeError) {RakeUtils.system_stream_output('false')}
    end
  end

  describe 'wait_for_url' do
    URL = 'https://test-studio.code.org/'.freeze

    it 'counts any response as up by default' do
      stub_request(:get, URL).to_return(status: 401)

      assert_equal '401', RakeUtils.wait_for_url(URL, tries: 1).code
    end

    it 'retries an error status with require_ok, sending the given headers' do
      stub_request(:get, URL).with(headers: {'Authorization' => 'Basic x'}).
        to_return({status: 401}, {status: 200})

      assert_equal '200', RakeUtils.wait_for_url(URL, tries: 2, sleep_secs: 0, headers: {'Authorization' => 'Basic x'}, require_ok: true).code
    end

    it 'gives up on an error status with require_ok' do
      stub_request(:get, URL).to_return(status: 401)

      assert_raises(RuntimeError) {RakeUtils.wait_for_url(URL, tries: 2, sleep_secs: 0, require_ok: true)}
    end
  end
end
