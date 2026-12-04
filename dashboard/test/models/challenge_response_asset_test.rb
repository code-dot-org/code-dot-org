require 'test_helper'

class ChallengeResponseAssetTest < ActiveSupport::TestCase
  describe '#s3_key' do
    it 'carries a .png extension for whiteboard images' do
      asset = create(:challenge_response_asset, asset_type: 'whiteboard_image')

      _(asset.s3_key).must_equal "challenge_response_assets/#{asset.challenge_response_id}/#{asset.id}.png"
    end

    it 'has no extension for other asset types' do
      asset = create(:challenge_response_asset, asset_type: 'video')

      _(asset.s3_key).must_equal "challenge_response_assets/#{asset.challenge_response_id}/#{asset.id}"
    end
  end

  describe '#accepts_content_type?' do
    it 'accepts only PNG for whiteboard images' do
      asset = create(:challenge_response_asset, asset_type: 'whiteboard_image')

      _(asset.accepts_content_type?('image/png')).must_equal true
      _(asset.accepts_content_type?('image/jpeg')).must_equal false
    end
  end

  describe '#summarize' do
    it "includes a whiteboard image's AI alt text" do
      asset = create(:challenge_response_asset, ai_alt_text: 'Three boxes joined by arrows.')

      _(asset.summarize(upload: true)[:ai_alt_text]).must_equal 'Three boxes joined by arrows.'
    end

    it 'omits alt text for other asset types' do
      asset = create(:challenge_response_asset, asset_type: 'video')

      _(asset.summarize(upload: true)).wont_include :ai_alt_text
    end
  end

  describe '#destroy' do
    before do
      AWS::S3.stubs(:user_content_bucket).returns('test-user-content')
    end

    it 'deletes the S3 object' do
      asset = create(:challenge_response_asset)
      AWS::S3.expects(:delete_from_bucket).with('test-user-content', asset.s3_key)

      asset.destroy!

      _(ChallengeResponseAsset.exists?(asset.id)).must_equal false
    end

    it 'keeps the row when the S3 delete fails' do
      asset = create(:challenge_response_asset)
      AWS::S3.stubs(:delete_from_bucket).raises(Aws::S3::Errors::ServiceError.new(nil, 'boom'))

      assert_raises(Aws::S3::Errors::ServiceError) {asset.destroy}

      _(ChallengeResponseAsset.exists?(asset.id)).must_equal true
    end
  end
end
