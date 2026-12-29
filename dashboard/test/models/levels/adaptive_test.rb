require 'test_helper'

class AdaptiveTest < ActiveSupport::TestCase
  setup do
    @dir = Pathname.new(Dir.mktmpdir)
    @dir.join('skills').mkpath
    @dir.join('sample.json').write({'id' => 'sample', 'title' => 'Sample'}.to_json)
    @dir.join('needs-skill.json').write({
      'id' => 'needs-skill',
      'steps' => [{'id' => 'tree', 'kind' => 'skillTree', 'skills' => [{'skillId' => 'ghost'}]}],
    }.to_json
)
    AdaptiveContent.stubs(:content_dir).returns(@dir)
    AdaptiveContent.reset_cache!
  end

  teardown do
    AdaptiveContent.reset_cache!
    FileUtils.remove_entry(@dir)
  end

  test "uses_lab2? is true" do
    assert create(:adaptive).uses_lab2?
  end

  test "counts as a level with essential AI chat tools" do
    assert_includes Level.with_essential_ai_chat_tools, create(:adaptive)
  end

  test "requires a content id whose file exists" do
    refute build(:adaptive, adaptive_id: nil).valid?
    refute build(:adaptive, adaptive_id: 'missing').valid?
    refute build(:adaptive, adaptive_id: '../sample').valid?
    assert build(:adaptive, adaptive_id: 'sample').valid?
  end

  test "creating from the level builder with a name alone points at the sample content" do
    level = Adaptive.create_from_level_builder({user: create(:levelbuilder)}, {name: 'Adaptive quick'})

    assert_equal 'sample', level.adaptive_id
    assert_equal Game.adaptive, level.game
    assert_equal 'custom', level.level_num
  end

  test "creating from the level builder keeps a chosen content id" do
    level = Adaptive.create_from_level_builder({user: create(:levelbuilder)}, {name: 'Adaptive chosen', adaptive_id: 'needs-skill'})

    assert_equal 'needs-skill', level.adaptive_id
  end

  test "lab2 properties include the parsed content" do
    level = create(:adaptive)
    script_level = create(:script_level, levels: [level])

    properties = level.summarize_for_lab2_properties(script_level.script, script_level, create(:student))

    assert_equal 'adaptive', properties[:appName]
    assert_equal 'sample', properties['adaptiveId']
    assert_equal 'Sample', properties[:pathway]['title']
  end

  test "lab2 properties carry no user-specific keys" do
    level = create(:adaptive)
    script_level = create(:script_level, levels: [level])

    properties = level.summarize_for_lab2_properties(script_level.script, script_level, create(:student))

    assert_empty properties.keys.map(&:to_s).grep(/state|progress/i)
  end

  test "lab2 properties inline each referenced level's properties" do
    template = create(:weblab2, name: 'adaptive-test-template')
    sandbox = create(:weblab2, name: 'adaptive-test-sandbox')
    write_levels_pathway

    pathway = create(:adaptive, adaptive_id: 'levels').summarize_for_lab2_properties(nil, nil, create(:student))[:pathway]

    assert_equal template.id, pathway['project']['levelProperties'][:id]
    try, ghost, read = pathway['checkpoints'][0]['steps']
    assert_equal sandbox.id, try['levelProperties'][:id]
    assert_equal 'weblab2', try['levelProperties'][:appName]
    refute ghost.key?('levelProperties'), 'an unknown level name passes through unresolved'
    refute read.key?('levelProperties'), 'only level steps are resolved'
    so_far, showcase = pathway['finish']['checkpoint']['steps']
    assert_equal template.id, showcase['levelProperties'][:id], "the finish checkpoint's levels resolve too"
    refute so_far.key?('levelProperties')
  end

  test "lab2 properties leave a level that does not run on Lab2 unresolved" do
    create(:weblab2, name: 'adaptive-test-template')
    create(:applab, name: 'adaptive-test-sandbox')
    write_levels_pathway

    pathway = create(:adaptive, adaptive_id: 'levels').summarize_for_lab2_properties(nil, nil, create(:student))[:pathway]

    try = pathway['checkpoints'][0]['steps'][0]
    refute try.key?('levelProperties'), 'a classic level passes through unresolved, like an unknown one'
  end

  test "resolving levels leaves the cached pathway untouched" do
    create(:weblab2, name: 'adaptive-test-sandbox')
    write_levels_pathway

    create(:adaptive, adaptive_id: 'levels').summarize_for_lab2_properties(nil, nil, create(:student))

    cached = AdaptiveContent.load('levels')
    refute cached['project'].key?('levelProperties')
    refute cached['checkpoints'][0]['steps'][0].key?('levelProperties')
  end

  test "lab2 properties inline resolved video URLs for video steps" do
    video = Video.create!(key: 'adaptive-test-video', youtube_code: 'abc123', download: 'https://videos.code.org/youtube/adaptive-test-video.mp4')
    write_video_pathway

    pathway = create(:adaptive, adaptive_id: 'video').summarize_for_lab2_properties(nil, nil, create(:student))[:pathway]

    watch, panels = pathway['checkpoints'][0]['steps']
    assert_equal 'video', watch['kind']
    assert watch['src'].include?('abc123'), 'src must contain the youtube code'
    assert_equal video.download, watch['download']
    assert_equal video.thumbnail_url, watch['thumbnail']
    refute panels.key?('src'), 'only video steps are resolved'
  end

  test "video step with unknown key passes through unresolved" do
    write_video_pathway

    pathway = create(:adaptive, adaptive_id: 'video').summarize_for_lab2_properties(nil, nil, create(:student))[:pathway]

    watch = pathway['checkpoints'][0]['steps'][0]
    refute watch.key?('src'), 'missing video key passes through unresolved'
  end

  test "resolving videos leaves the cached pathway untouched" do
    Video.create!(key: 'adaptive-test-video', youtube_code: 'abc123', download: 'https://videos.code.org/youtube/adaptive-test-video.mp4')
    write_video_pathway

    create(:adaptive, adaptive_id: 'video').summarize_for_lab2_properties(nil, nil, create(:student))

    cached = AdaptiveContent.load('video')
    refute cached['checkpoints'][0]['steps'][0].key?('src')
  end

  test "find_step finds authored steps and the project screen's step" do
    write_levels_pathway
    level = create(:adaptive, adaptive_id: 'levels')

    assert_equal 'level', level.find_step('try')['kind']
    assert_equal 'panels', level.find_step('read')['kind']
    assert_equal 'stats', level.find_step('so-far')['kind'], "the finish checkpoint's steps are found"
    project = level.find_step('project')
    assert_equal 'level', project['kind']
    assert_equal 'adaptive-test-template', project['level']
    assert_nil level.find_step('unknown')
  end

  test "step_levels lists each existing level step's level by step id, the project included" do
    template = create(:weblab2, name: 'adaptive-test-template')
    sandbox = create(:weblab2, name: 'adaptive-test-sandbox')
    write_levels_pathway
    level = create(:adaptive, adaptive_id: 'levels')

    assert_equal({'try' => sandbox, 'showcase' => template, 'project' => template}, level.step_levels)
  end

  test "lookups are empty without content" do
    level = build(:adaptive, adaptive_id: 'levels')

    assert_nil level.find_step('try')
    assert_empty level.step_levels
  end

  test "progress_json is empty for a user with no progress, and creates nothing" do
    write_levels_pathway
    level = create(:adaptive, adaptive_id: 'levels')
    unit = create(:script_level, levels: [level]).script

    assert_no_difference ['UserLevel.count', 'UserAdaptiveStep.count'] do
      assert_equal({'steps' => {}}, level.progress_json(user_id: create(:student).id, script_id: unit.id))
    end
  end

  test "progress_json merges a level step's UserLevel over its step row" do
    sandbox = create(:weblab2, name: 'adaptive-test-sandbox')
    write_levels_pathway
    level = create(:adaptive, adaptive_id: 'levels')
    unit = create(:script_level, levels: [level]).script
    student = create(:student)
    adaptive_user_level = create(:user_level, user: student, level: level, script: unit)
    UserAdaptiveStep.create!(user_level: adaptive_user_level, step_id: 'try', generated_instructions: {'instructions' => 'Go.'})
    UserAdaptiveStep.create!(user_level: adaptive_user_level, step_id: 'read', progress: {'startedAt' => '2026-10-01T00:00:00Z', 'timeSpent' => 4})
    create(:user_level, user: student, level: sandbox, script: unit, best_result: ActivityConstants::FREE_PLAY_RESULT, time_spent: 9)

    steps = level.progress_json(user_id: student.id, script_id: unit.id)['steps']

    assert_equal({'status' => 'complete', 'timeSpent' => 9, 'generatedInstructions' => {'instructions' => 'Go.'}}, steps['try'])
    assert_equal 'started', steps['read']['status']
    assert_equal 4, steps['read']['timeSpent']
  end

  test "progress_json reads only the given user's and unit's progress" do
    sandbox = create(:weblab2, name: 'adaptive-test-sandbox')
    write_levels_pathway
    level = create(:adaptive, adaptive_id: 'levels')
    unit = create(:script_level, levels: [level]).script
    other_student = create(:student)
    create(:user_level, user: other_student, level: sandbox, script: unit, best_result: ActivityConstants::FREE_PLAY_RESULT)
    create(:user_level, user: other_student, level: sandbox, script: create(:unit), best_result: ActivityConstants::FREE_PLAY_RESULT)

    assert_empty level.progress_json(user_id: create(:student).id, script_id: unit.id)['steps']
  end

  test "sharing_levels lists every level with the same content id, by name" do
    second = create(:adaptive, name: 'Adaptive B', adaptive_id: 'sample')
    first = create(:adaptive, name: 'Adaptive A', adaptive_id: 'sample')
    create(:adaptive, name: 'Adaptive C', adaptive_id: 'needs-skill')

    assert_equal [first, second], second.sharing_levels
  end

  describe '#setup_pathway_levels' do
    let!(:template) {create(:weblab2, name: 'adaptive-test-template')}
    let!(:sandbox) {create(:weblab2, name: 'adaptive-test-sandbox')}

    before {write_levels_pathway}

    it 'lists level steps in pathway order with their step ids, then the template, leaving out missing levels' do
      level = create(:adaptive, adaptive_id: 'levels')

      _(pathway_rows(level)).must_equal [
        ['adaptive_step', 'try', sandbox.id, 0],
        ['adaptive_step', 'showcase', template.id, 1],
        ['adaptive_template', nil, template.id, 2],
      ]
      _(level.pathway_level_ids).must_equal [sandbox.id, template.id, template.id]
    end

    it 'adds a row once the missing level exists' do
      level = create(:adaptive, adaptive_id: 'levels')
      ghost = create(:weblab2, name: 'adaptive-test-missing')

      Adaptive.setup_pathway_levels_for([level])

      _(pathway_rows(level).map {|row| row[2]}).must_equal [sandbox.id, ghost.id, template.id, template.id]
    end

    it 'rebuilds the rows when the content changes' do
      level = create(:adaptive, adaptive_id: 'levels')
      write_pathway('levels', [{'id' => 'only', 'kind' => 'level', 'level' => 'adaptive-test-sandbox'}])

      level.setup_pathway_levels

      _(pathway_rows(level)).must_equal [['adaptive_step', 'only', sandbox.id, 0]]
    end

    it 'leaves matching rows alone' do
      level = create(:adaptive, adaptive_id: 'levels')
      ids = level.adaptive_pathway_levels.ids

      level.setup_pathway_levels

      _(level.adaptive_pathway_levels.reload.ids).must_equal ids
    end

    it 'keeps a level once when two steps play it' do
      steps = %w(first again).map {|id| {'id' => id, 'kind' => 'level', 'level' => 'adaptive-test-sandbox'}}
      write_pathway('levels', steps)

      _(pathway_rows(create(:adaptive, adaptive_id: 'levels'))).must_equal [['adaptive_step', 'first', sandbox.id, 0]]
    end

    it 'deletes the rows with either level' do
      level = create(:adaptive, adaptive_id: 'levels')

      sandbox.destroy
      _(pathway_rows(level).map {|row| row[2]}).must_equal [template.id, template.id]

      level.destroy
      _(AdaptivePathwayLevel.where(adaptive_level_id: level.id)).must_be_empty
    end
  end

  describe '#adaptive_pathways' do
    it 'lists every pathway that plays the level, each sharing level included' do
      sandbox = create(:weblab2, name: 'adaptive-test-sandbox')
      write_levels_pathway
      write_pathway('other', [{'id' => 'elsewhere', 'kind' => 'level', 'level' => 'adaptive-test-sandbox'}])
      pathways = [
        create(:adaptive, adaptive_id: 'levels'),
        create(:adaptive, adaptive_id: 'levels'),
        create(:adaptive, adaptive_id: 'other'),
      ]
      create(:adaptive, adaptive_id: 'sample')

      _(sandbox.adaptive_pathways.sort_by(&:id)).must_equal pathways
      _(Adaptive.with_content('levels').sort_by(&:id)).must_equal pathways.first(2)
    end
  end

  private def pathway_rows(level)
    level.adaptive_pathway_levels.reload.map {|row| [row.kind, row.step_id, row.level_id, row.position]}
  end

  private def write_pathway(id, steps)
    @dir.join("#{id}.json").write({'id' => id, 'checkpoints' => [{'id' => 'only', 'steps' => steps}]}.to_json)
    AdaptiveContent.reset_cache!
  end

  private def write_levels_pathway
    @dir.join('levels.json').write({
      'id' => 'levels',
      'project' => {'templateLevel' => 'adaptive-test-template', 'description' => 'A site.'},
      'checkpoints' => [{
        'id' => 'basics',
        'steps' => [
          {'id' => 'try', 'kind' => 'level', 'level' => 'adaptive-test-sandbox'},
          {'id' => 'ghost', 'kind' => 'level', 'level' => 'adaptive-test-missing'},
          {'id' => 'read', 'kind' => 'panels', 'panels' => []},
        ],
      }],
      'finish' => {
        'checkpoint' => {
          'id' => 'wrap-up',
          'steps' => [
            {'id' => 'so-far', 'kind' => 'stats'},
            {'id' => 'showcase', 'kind' => 'level', 'level' => 'adaptive-test-template', 'project' => true},
          ],
        },
      },
    }.to_json
)
    AdaptiveContent.reset_cache!
  end

  private def write_video_pathway
    @dir.join('video.json').write({
      'id' => 'video',
      'checkpoints' => [{
        'id' => 'intro',
        'steps' => [
          {'id' => 'watch', 'kind' => 'video', 'videoKey' => 'adaptive-test-video'},
          {'id' => 'read', 'kind' => 'panels', 'panels' => []},
        ],
      }],
    }.to_json
)
    AdaptiveContent.reset_cache!
  end
end
