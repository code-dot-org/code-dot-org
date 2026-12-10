require 'mini_magick'
require 'mini_magick/image'
require 'test_helper'

class ImageLibTest < ActiveSupport::TestCase
  def test_overlay_image
    bg_url =  test_image_path('blank_sharing_drawing_anna.png')
    fg_blob = test_image('foreground_overlay.png').to_blob

    framed_image = ImageLib.overlay_image(
      {
        background_url: bg_url,
        foreground_blob: fg_blob
      }
    )

    expected_image_name = 'expected_overlaid_image.png'
    expected_image = test_image(expected_image_name)

    matching = images_equal?(framed_image, expected_image)
    unless matching
      # Save the generated image to a file to help with debugger
      tmp_path = '/tmp/framed_image.png'
      framed_image.write(tmp_path)

      message = [
        "Overlaid image did not match expected value",
        "Actual image: #{tmp_path}",
        "Expected image: #{test_image_path(expected_image_name)}."
      ].join("\n")
      assert false, message
    end
  end

  def test_overlay_image_centers_an_odd_width_on_an_even_width
    framed_image = ImageLib.overlay_image(
      {
        background_blob: solid_image_blob('4x4', 'black'),
        foreground_blob: solid_image_blob('1x1', 'white')
      }
    )

    white = [255, 255, 255]
    white_positions = []
    framed_image.get_pixels.each_with_index do |row, y|
      row.each_with_index {|pixel, x| white_positions << [x, y] if pixel == white}
    end
    assert_equal [[2, 2]], white_positions
  end

  def test_overlay_image_centers_an_even_width_on_a_smaller_odd_width
    foreground_blob = MiniMagick::Tool::Convert.new do |c|
      c.size('2x2')
      c << 'xc:black'
      c.fill('white')
      c.draw('point 1,1')
      c << 'png:-'
    end.b

    framed_image = ImageLib.overlay_image(
      {
        background_blob: solid_image_blob('1x1', 'black'),
        foreground_blob: foreground_blob
      }
    )

    assert_equal [[[255, 255, 255]]], framed_image.get_pixels
  end

  # Make sure the images_match helper function is working correctly.
  def test_images_match
    assert(
      images_equal?(
        test_image('foreground_overlay.png'),
        test_image('foreground_overlay_copy.png')
      ),
      'Identical images should match'
    )
    assert(
      images_equal?(
        test_image('foreground_overlay.png'),
        test_image('foreground_overlay.png')
      ),
      'Image should match itself'
    )
    refute(
      images_equal?(
        test_image('foreground_overlay.png'),
        test_image('foreground_overlay_tweaked.png')
      ),
      'Images with same size but different pixels should not match'
    )
    refute(
      images_equal?(
        test_image('foreground_overlay.png'),
        test_image('blank_sharing_drawing_anna.png')
      ),
      'Images with different sizes and pixels should not match'
    )
  end

  def test_to_png_for_png
    original_png = File.read('test/fixtures/artist_image_1.png', binmode: true)

    assert_equal original_png, ImageLib.to_png(original_png)
  end

  def test_to_png_for_jpg
    original_jpg = File.read('test/fixtures/playlab_image.jpg', binmode: true)

    png = ImageLib.to_png(original_jpg)

    tmp_path = '/tmp/image.png'
    File.binwrite(tmp_path, png)

    assert_equal 'PNG', MiniMagick::Image.read(png).info(:format)

    refute_equal original_jpg, png
    assert images_equal?(MiniMagick::Image.read(original_jpg), MiniMagick::Image.read(png))
  end

  # Return true if image1 and image2 are identical as determined by
  # the ImageMagic compare tool.
  private def images_equal?(image1, image2)
    result = capture_stderr do
      MiniMagick::Tool::Compare.new(whiny: false) do |c|
        # Use the absolute error metric, which outputs non-zero to stderr
        # if images don't match.
        c.metric('ae')
        c << image1.path << image2.path << 'null:'
      end
    end
    result.strip!
    result == '0'
  end

  # Helper function to evaluate and return output to stderr.
  private def capture_stderr
    $stderr = StringIO.new
    yield
    result = $stderr.string
    $stderr = STDERR
    result
  end

  private def test_image_path(name)
    Rails.root.join("test/fixtures/#{name}")
  end

  private def solid_image_blob(size, color)
    MiniMagick::Tool::Convert.new do |c|
      c.size(size)
      c << "xc:#{color}"
      c << 'png:-'
    end.b
  end

  private def test_image(name)
    MiniMagick::Image.open(test_image_path(name))
  end
end
