require_relative '../test_helper'
require 'cdo/project_json'

class ProjectJsonTest < Minitest::Test
  def test_parses_json_nested_deeper_than_the_default_limit
    assert_raises(JSON::NestingError) {JSON.parse(nested(101))}

    parsed = ProjectJson.parse(nested(ProjectJson::MAX_DEPTH))

    assert_equal nested(ProjectJson::MAX_DEPTH), ProjectJson.generate(parsed)
  end

  def test_raises_past_the_limit
    too_deep = nested(ProjectJson::MAX_DEPTH + 1)

    assert_raises(JSON::NestingError) {ProjectJson.parse(too_deep)}
    assert_raises(JSON::NestingError) do
      ProjectJson.generate(JSON.parse(too_deep, max_nesting: false))
    end
  end

  def test_limit_follows_dcdo
    DCDO.stubs(:get).with('share_filtering_blockly_json_max_depth', ProjectJson::MAX_DEPTH).returns(10)

    assert_equal nested(10), ProjectJson.generate(ProjectJson.parse(nested(10)))
    assert_raises(JSON::NestingError) {ProjectJson.parse(nested(11))}
  end

  private def nested(depth)
    ('[' * depth) + (']' * depth)
  end
end
