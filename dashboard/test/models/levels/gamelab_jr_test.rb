require 'test_helper'

class GamelabJrTest < ActiveSupport::TestCase
  test 'a level with noProject in its level_config has no project' do
    level = create(:spritelab, uses_lab2: true, level_config: {'focus' => 'play', 'edits' => [], 'noProject' => true})
    refute level.channel_backed?
    level.level_config = {'focus' => 'play', 'edits' => []}
    level.project_template_level_name = 'some-template'
    assert level.channel_backed?
  end

  test 'a level whose level_config is not a hash keeps its project' do
    level = create(:spritelab, uses_lab2: true, project_template_level_name: 'some-template')
    level.level_config = '{"noProject": true}'
    assert level.channel_backed?
  end
end
