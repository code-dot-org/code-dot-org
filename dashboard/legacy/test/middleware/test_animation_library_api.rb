require_relative 'middleware_test_helper'
require_relative '../../middleware/animation_library_api'

class AnimationLibraryTest < Minitest::Test
  include Rack::Test::Methods
  include SetupTest

  def build_rack_mock_session
    @session = Rack::MockSession.new(AnimationLibraryApi, 'studio.code.org')
  end

  def test_animation_not_found
    get '/api/v1/animation-library/spritelab/version/animation_not_found.png'
    assert last_response.not_found?
  end

  def test_get_spritelab_animation
    contents = 'TEST_ANIMATION'
    # Ensure the shared S3 client is used by stubbing the client with the expected response.
    AWS::S3.s3 = Aws::S3::Client.new(
      stub_responses: {
        get_object: {body: contents, content_type: 'image/png'}
      }
    )
    get '/api/v1/animation-library/spritelab/version/test_animation.png'
    assert last_response.ok?
    assert_equal contents, last_response.body
  ensure
    AWS::S3.s3 = nil
  end

  # POST endpoints require elevated privileges.
  def test_post_level_animations_forbidden_without_authorization
    post '/api/v1/animation-library/level_animations/test.png', 'DATA', 'CONTENT_TYPE' => 'image/png'
    assert last_response.forbidden?
  end

  # Only users with levelbuilder permission may POST level_animations
  def test_post_level_animations_success_when_levelbuilder
    AnimationLibraryApi.any_instance.stubs(:has_permission?).with('levelbuilder').returns(true)
    Aws::S3::Bucket.any_instance.stubs(:put_object)
    post '/api/v1/animation-library/level_animations/test.png', 'DATA', 'CONTENT_TYPE' => 'image/png'
    assert last_response.ok?
  end

  def test_post_spritelab_forbidden_without_authorization
    post '/api/v1/animation-library/spritelab/cat/test.png', 'DATA', 'CONTENT_TYPE' => 'image/png'
    assert last_response.forbidden?
  end

  # Only users with levelbuilder permission may POST spritelab uploads
  def test_post_spritelab_success_when_levelbuilder
    AnimationLibraryApi.any_instance.stubs(:has_permission?).with('levelbuilder').returns(true)
    Aws::S3::Bucket.any_instance.stubs(:put_object)
    post '/api/v1/animation-library/spritelab/cat/test.png', 'DATA', 'CONTENT_TYPE' => 'image/png'
    assert last_response.ok?
  end

  def test_post_spritelab_rejects_shell_metacharacters_in_category_and_name
    AnimationLibraryApi.any_instance.stubs(:has_permission?).with('levelbuilder').returns(true)
    Aws::S3::Bucket.any_instance.expects(:put_object).never
    [
      'category_%24(id)/poc.json',
      'category_%60id%60/poc.json',
      'category_x%3Bid/poc.json',
      'category_x/a%7Cb.png',
      'category_x/a%0Ab.png',
    ].each do |path|
      post "/api/v1/animation-library/spritelab/#{path}", '{}', 'CONTENT_TYPE' => 'application/json'
      assert_equal 400, last_response.status, path
    end
  end

  def test_post_level_animations_rejects_shell_metacharacters
    AnimationLibraryApi.any_instance.stubs(:has_permission?).with('levelbuilder').returns(true)
    Aws::S3::Bucket.any_instance.expects(:put_object).never
    post '/api/v1/animation-library/level_animations/version/%24(id).png', 'DATA', 'CONTENT_TYPE' => 'image/png'
    assert_equal 400, last_response.status
  end

  def test_post_default_spritelab_metadata_forbidden_without_authorization
    post '/api/v1/animation-library/default-spritelab-metadata/production',
         '{"foo":"bar"}', 'CONTENT_TYPE' => 'application/json'
    assert last_response.forbidden?
  end

  # Only users with levelbuilder permission may POST default-spritelab-metadata
  def test_post_default_spritelab_metadata_success_when_levelbuilder
    AnimationLibraryApi.any_instance.stubs(:has_permission?).with('levelbuilder').returns(true)
    Aws::S3::Bucket.any_instance.stubs(:put_object)
    post '/api/v1/animation-library/default-spritelab-metadata/levelbuilder',
         '{"foo":"bar"}', 'CONTENT_TYPE' => 'application/json'
    assert last_response.ok?
  end

  def test_get_gamelab_animation
    contents = 'TEST_ANIMATION'
    # Ensure the shared S3 client is used by stubbing the client with the expected response.
    AWS::S3.s3 = Aws::S3::Client.new(
      stub_responses: {
        get_object: {body: contents, content_type: 'image/png'}
      }
    )
    get '/api/v1/animation-library/gamelab/version/test_animation.png'
    assert last_response.ok?
    assert_equal contents, last_response.body
  ensure
    AWS::S3.s3 = nil
  end

  def test_get_spritelab_manifest
    contents = 'TEST_MANIFEST'
    # Ensure the shared S3 client is used by stubbing the client with the expected response.
    AWS::S3.s3 = Aws::S3::Client.new(
      stub_responses: {
        get_object: {body: contents, content_type: 'json'}
      }
    )
    get '/api/v1/animation-library/manifest/spritelab/en_us'
    assert last_response.ok?
    assert_equal contents, last_response.body
  ensure
    AWS::S3.s3 = nil
  end

  def test_not_found
    get '/api/v1/animation-library/animation_not_found.png'
    assert last_response.not_found?
    get '/api/v1/animation-library/xyz/'
    assert last_response.not_found?
  end

  def test_get_animation
    contents = 'TEST_ANIMATION'
    # Ensure the shared S3 client is used by stubbing the client with the expected response.
    AWS::S3.s3 = Aws::S3::Client.new(
      stub_responses: {
        get_object: {body: contents, content_type: 'image/png'}
      }
    )
    get '/api/v1/animation-library/version/test_animation.png'
    assert last_response.ok?
    assert_equal contents, last_response.body
  ensure
    AWS::S3.s3 = nil
  end
end
