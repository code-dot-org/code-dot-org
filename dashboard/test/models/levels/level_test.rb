require 'test_helper'

class LevelTest < ActiveSupport::TestCase
  include ActionDispatch::TestProcess

  STUB_ENCRYPTION_KEY = SecureRandom.base64(Encryption::KEY_LENGTH / 8)

  setup do
    @turtle_data = {game_id: 23, name: "__bob4", level_num: "custom", skin: "artist", short_instructions: "sdfdfs", type: 'Artist'}
    @custom_turtle_data = {user_id: 1}
    @maze_data = {game_id: 25, name: "__bob4", level_num: "custom", skin: "birds", short_instructions: "sdfdfs", type: 'Maze'}
    @custom_maze_data = @maze_data.merge(user_id: 1)
    @gamelab_data = {game_id: 48, name: 'some gamelab level', level_num: 'custom', type: 'Gamelab'}
    @custom_level = Level.create(@custom_maze_data.dup)
    @level = Level.create(@maze_data.dup)

    Rails.application.config.stubs(:levelbuilder_mode).returns false
  end

  # Raises an exception if level_class or any of its descendants do not exist in either
  # TYPES_WITH_IDEAL_LEVEL_SOURCE.include or TYPES_WITHOUT_IDEAL_LEVEL_SOURCE.include.
  def raise_unless_specifies_ideal_level_source(level_class)
    unless (Level::TYPES_WITH_IDEAL_LEVEL_SOURCE.include? level_class.to_s) ||
        (Level::TYPES_WITHOUT_IDEAL_LEVEL_SOURCE.include? level_class.to_s)
      raise "#{level_class} does not specify if it has ideal level sources"
    end
    level_class.descendants.each do |descendant|
      raise_unless_specifies_ideal_level_source(descendant)
    end
  end

  test 'with_ai_tutor_available returns levels with ai_tutor_available true or prompt settings with answer types' do
    level_true = Level.create(name: 'ai_tutor_true', properties: {'ai_tutor_available' => true})
    level_str_true = Level.create(name: 'ai_tutor_str_true', properties: {'ai_tutor_available' => 'true'})
    level_prompt_settings = Level.create(name: 'ai_tutor_prompt_settings', properties: {'ai_tutor_prompt_settings' => {'answerTypes' => ['hint']}})
    level_empty_prompt_settings = Level.create(name: 'ai_tutor_empty_prompt_settings', properties: {'ai_tutor_prompt_settings' => {'answerTypes' => []}})
    level_false = Level.create(name: 'ai_tutor_false', properties: {'ai_tutor_available' => false})
    level_nil = Level.create(name: 'ai_tutor_nil', properties: {})

    result = Level.with_ai_tutor_available
    assert_includes result, level_true
    assert_includes result, level_str_true
    assert_includes result, level_prompt_settings
    refute_includes result, level_empty_prompt_settings
    refute_includes result, level_false
    refute_includes result, level_nil
  end

  test 'with_essential_ai_chat_tools returns levels with type Aichat or Weblab2' do
    aichat_level = Level.create(name: 'aichat', type: 'Aichat')
    weblab2_level = Level.create(name: 'weblab2', type: 'Weblab2')
    maze_level = Level.create(name: 'maze', type: 'Maze')

    result = Level.with_essential_ai_chat_tools
    assert_includes result, aichat_level
    assert_includes result, weblab2_level
    refute_includes result, maze_level
  end

  test 'with_any_ai_chat_tools returns levels with type Aichat, Weblab2, or ai_tutor_available true' do
    aichat_level = Level.create(name: 'aichat', type: 'Aichat')
    weblab2_level = Level.create(name: 'weblab2', type: 'Weblab2')
    ai_tutor_level = Level.create(name: 'ai_tutor', properties: {'ai_tutor_available' => 'true'})
    maze_level = Level.create(name: 'maze', type: 'Maze')

    result = Level.with_any_ai_chat_tools
    assert_includes result, aichat_level
    assert_includes result, weblab2_level
    assert_includes result, ai_tutor_level
    refute_includes result, maze_level
  end

  test 'with_essential_us_only_ai_models returns Aichat levels configured with a US only model and Weblab2 levels' do
    us_only_aichat_level = Level.create(
      name: 'us_only_aichat',
      type: 'Aichat',
      properties: {'aichat_settings' => {'initialCustomizations' => {'selectedModelId' => SharedConstants::AI_CHAT_MODEL_IDS[:GEMINI_2_5_FLASH]}}}
    )
    openai_aichat_level = Level.create(
      name: 'openai_aichat',
      type: 'Aichat',
      properties: {'aichat_settings' => {'initialCustomizations' => {'selectedModelId' => SharedConstants::AI_CHAT_MODEL_IDS[:CHATGPT]}}}
    )
    # AI Tutor has no per-level model and always uses a US only model, which
    # blocks Weblab2, where the tutor is essential.
    weblab2_level = Level.create(name: 'weblab2_us_only', type: 'Weblab2')
    # Elsewhere the tutor is optional, so a blocked tutor still leaves the level
    # completable.
    ai_tutor_level = Level.create(name: 'ai_tutor_us_only', properties: {'ai_tutor_available' => 'true'})
    maze_level = Level.create(name: 'maze_us_only', type: 'Maze')

    result = Level.with_essential_us_only_ai_models
    assert_includes result, us_only_aichat_level
    assert_includes result, weblab2_level
    refute_includes result, ai_tutor_level
    refute_includes result, openai_aichat_level
    refute_includes result, maze_level
  end

  test 'types marked as having ideal level sources' do
    raise_unless_specifies_ideal_level_source(Level)
  end

  test 'create level' do
    Level.create(game_id: 25, name: "__bob4", level_num: "custom", skin: "birds", short_instructions: "sdfdfs", type: 'Maze')
  end

  test "throws argument error on bad data" do
    maze = CSV.new(fixture_file_upload("maze_level_invalid.csv", "r"))
    assert_raises ArgumentError do
      Maze.load_maze(maze, 8)
    end
  end

  test "reads and converts data" do
    csv = stub(read: [['0', '1'], ['1', '2']])
    maze = Maze.load_maze(csv, 2)
    assert_equal [[0, 1], [1, 2]], maze
  end

  test "parses maze data" do
    csv = stub(read: [['0', '1'], ['1', '2']])
    maze = Maze.parse_maze(Maze.load_maze(csv, 2).to_json)
    assert_equal({'maze' => [[0, 1], [1, 2]].to_json}, maze)
  end

  test "karel checks total value" do
    json = [[
      {tileType: 1, value: 1},
      {tileType: 1, value: 2},
      {tileType: 1, value: 3},
    ]].to_json

    assert_nothing_raised do
      Karel.parse_maze(json, 6)
    end

    assert_raises ArgumentError do
      Karel.parse_maze(json, 7)
    end
  end

  test "cannot create two custom levels with same name" do
    assert_does_not_create(Level) do
      level2 = Level.create(@custom_maze_data)
      refute level2.valid?
      assert_includes(level2.errors, :name)
    end
  end

  test "cannot create two custom levels with same name case insensitive" do
    assert_does_not_create(Level) do
      name_upcase = @custom_maze_data[:name].upcase
      level2 = Level.create(@custom_maze_data.merge(name: name_upcase))
      refute level2.valid?
      assert_includes(level2.errors, :name)
    end
  end

  test "can create two custom levels with different names" do
    assert_creates(Level) do
      @custom_maze_data[:name] = "__swoop"
      level2 = Level.create(@custom_maze_data)
      assert level2.valid?
    end
  end

  test "reject bad chars in custom level name" do
    assert_does_not_create(Level) do
      level = Level.create(@custom_maze_data.merge(name: 'bad <chars>'))
      refute level.valid?
      assert_includes(level.errors, :name)
    end
  end

  test "allow whitelisted chars in custom level name" do
    assert_creates(Level) do
      name = '+-=_(&"\''
      level = Level.create(@custom_maze_data.merge(name: name))
      assert level.valid?
      assert_equal name, level.name
    end
  end

  test "should not allow pairing with levelgroup type levels" do
    level = Level.create({type: "LevelGroup"})
    assert_equal level.should_allow_pairing?(0), false
  end

  test "should allow pairing with non levelgroup type levels" do
    level = Level.create
    assert_equal level.should_allow_pairing?(0), true
  end

  test "should not allow pairing when the parent is a levelgroup" do
    parent = create(:level_group, name: 'LevelGroupLevel', type: 'LevelGroup')
    child = create(:level)
    parent.child_levels << child
    script = create(:script, :in_single_unit_course)
    create(:script_level, script: script, levels: [parent])
    assert_equal [parent], child.parent_levels

    assert_equal child.should_allow_pairing?(script.id), false
  end

  test "summarize returns object with expected fields" do
    summary = @level.summarize
    assert_equal(summary[:level_id], @level.id.to_s)
    assert_equal(summary[:type], 'Maze')
    assert_equal(summary[:name], '__bob4')
    assert_nil(summary[:display_name])
  end

  test "summarize_for_edit returns object with expected fields" do
    user = User.create(name: 'Best Curriculum Writer')
    level = Level.create!(name: 'test_level', type: 'Maze', user: user, updated_at: Time.new(2020, 3, 27, 0, 0, 0, "-07:00"))

    summary = level.summarize_for_edit

    assert_equal(summary[:id], level.id.to_s)
    assert_equal(summary[:type], 'Maze')
    assert_equal(summary[:name], 'test_level')
    assert_equal(summary[:owner], 'Best Curriculum Writer')
    assert_includes(summary[:updated_at], "03/27/20 at") # The time is different locally than on CI
    assert_equal(summary[:url], "/levels/#{level.id}/edit")
  end

  test "summarize_for_edit returns level_num for name on blockly level" do
    game = Game.find_by_name("CustomMaze")
    blockly_level = create(:level, name: 'blockly', level_num: 'special_blockly_level', game_id: game.id, type: "Maze")

    summary = blockly_level.summarize_for_edit

    assert_equal(summary[:name], 'blockly:CustomMaze:special_blockly_level')
  end

  test "get_question_text returns question text for free response level" do
    free_response_level = create(:level, name: 'A question', long_instructions: 'Answer this question.',
      type: 'FreeResponse'
)
    assert_equal free_response_level.get_question_text, 'Answer this question.'
  end

  test "create turtle level of correct subclass" do
    level = Level.create(@turtle_data)
    assert_equal "Artist", level.type
  end

  test "create maze level of correct subclass" do
    level = Level.create(@maze_data)
    assert_equal "Maze", level.type
  end

  test "create turtle level from level builder" do
    level = Artist.create_from_level_builder(@turtle_data, {name: 'create_turtle_name'})

    assert_equal "Artist", level.type
    assert_equal 'custom', level.level_num
  end

  test "basic toolbox check" do
    level = Level.create(@maze_data)
    toolbox = Nokogiri::XML(level.complete_toolbox(:start_blocks))

    assert_equal "xml", toolbox.root.name
    assert_equal "toolbox", toolbox.root.attributes["id"].value

    first_category = toolbox.root.children.first
    assert_equal "category", first_category.name

    first_block = toolbox.root.css('category > *').first
    assert_equal "block", first_block.name
    assert_equal 'category', first_block.attributes['type'].value
  end

  test "include type in json" do
    maze = Level.create(@maze_data)
    maze_from_json = Level.create(JSON.parse(maze.to_json))
    assert maze_from_json.is_a? Maze
  end

  test 'serialize properties' do
    level = Blockly.new
    level.short_instructions = 'test!'
    assert_equal 'test!', level.properties['short_instructions']
    assert_equal level.short_instructions, level.properties['short_instructions']
  end

  test 'create with serialized properties' do
    level = Blockly.create(short_instructions: 'test')
    assert_equal 'test', level.short_instructions
    level.short_instructions = 'test2'
    assert_equal 'test2', level.short_instructions
  end

  test 'update serialized column with properties hash' do
    level = Blockly.create(short_instructions: 'test')
    level.update(short_instructions: 'test2', properties: {skin: 'skin'})
    assert_equal 'test2', level.short_instructions
    assert_equal 'skin', level.skin
  end

  test 'cannot have non-existent properties' do
    level = Blockly.create(short_instructions: 'test')
    level.update(properties: {property_that_does_not_exist: 'impossible value storage'})
    assert_raises(NoMethodError) do
      level.property_that_does_not_exist
    end
  end

  test 'can have video key' do
    level = Blockly.create(short_instructions: 'test')
    video = create(:video)
    level.update(properties: {video_key: video.key})
    assert_equal video.key, level.video_key
  end

  test 'returns specified video with related videos' do
    level = create(:level)
    video = create(:video)
    level.update(properties: {video_key: video.key})
    assert_includes(level.related_videos, video)
  end

  test 'returns locale-specific video with related videos' do
    level = create(:level)
    en_video = create(:video)
    es_video = create(:video)
    es_video.locale = 'es-MX'
    es_video.key = en_video.key
    es_video.save!
    level.update(properties: {video_key: en_video.key})

    with_locale('es-MX') do
      assert_includes(level.related_videos, es_video)
      refute_includes(level.related_videos, en_video)
    end
    with_locale('en-US') do
      assert_includes(level.related_videos, en_video)
      refute_includes(level.related_videos, es_video)
    end
  end

  test 'returns concept videos with related videos' do
    level = create(:level)
    level.concepts = create_list(:concept, 2, :with_video)
    assert_includes(level.related_videos, level.concepts.first.related_video)
    assert_includes(level.related_videos, level.concepts.second.related_video)
  end

  test 'update custom level from file' do
    LevelLoader.import_levels 'config/levels/custom/maze/K-1 Bee 2.level'
    level = Level.find_by_name('K-1 Bee 2')
    assert_equal 'bee', level.skin
    assert_equal '[[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,1,0,-1,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]]',
      level.properties['initial_dirt']
  end

  test 'creating custom level from file sets level_concept_difficulty' do
    Level.find_by_name('K-1 Bee 2')&.destroy
    assert_nil Level.find_by_name('K-1 Bee 2')
    LevelLoader.import_levels 'config/levels/custom/maze/K-1 Bee 2.level'
    level = Level.find_by_name('K-1 Bee 2')
    refute_nil level

    assert_equal 3, level.level_concept_difficulty.sequencing
  end

  test 'prioritize property over column data in merged update' do
    level = Level.create(short_instructions: 'test', type: 'Maze')
    level.update(maze: '', properties: {maze: 'maze'})
    assert_equal 'maze', level.maze
  end

  test 'level save without changes does not update timestamp' do
    level = Level.create!(name: 'test_level_save', type: 'Maze')
    time = level.updated_at.to_i
    Timecop.travel(5) do
      level.save!
    end
    assert_equal time, level.updated_at.to_i
  end

  def update_contract_match
    name = 'contract match test'
    dsl_text = <<~DSL
      name 'Eval Contracts 1 B'
      title 'Eval Contracts 1 B'
      content1 'Write a contract for the star function'
      content2 'Eval Contracts 1 A.solution_blocks, 300'
      answer 'star|image|color:string|radius:Number|style:string'
    DSL
    cm = ContractMatch.create_from_level_builder({}, {name: name, type: 'ContractMatch', dsl_text: dsl_text})

    # update the same level with different dsl text
    dsl_text = dsl_text.gsub('star', 'bar')
    cm.update(name: name, type: 'ContractMatch', dsl_text: dsl_text, published: true)

    cm = ContractMatch.find(cm.id)
    # star -> bar
    assert_equal 'bar|image|color:string|radius:Number|style:string', cm.properties['answers'].first
    assert_equal 'Write a contract for the bar function', cm.properties['content1']
  end

  test 'updating ContractMatch level updates it in levelbuilder mode' do
    Rails.application.config.stubs(:levelbuilder_mode).returns true
    # mock file so we don't actually write a file
    File.expects(:write).twice # once for create and once for save

    update_contract_match
  end

  test 'updating ContractMatch level does not write file in non levelbuilder mode' do
    File.expects(:write).never

    update_contract_match
  end

  def update_maze
    maze = Maze.last
    maze.start_blocks = '<xml/>'
    maze.published = true
    maze.save!

    maze.reload
    assert_equal '<xml/>', maze.start_blocks
  end

  test 'updating maze level updates it in levelbuilder mode' do
    Rails.application.config.stubs(:levelbuilder_mode).returns true
    File.expects(:write).once

    update_maze
  end

  test 'updating maze level does not write file in non levelbuilder mode' do
    File.expects(:write).never

    update_maze
  end

  def create_maze
    maze = create(:maze, published: true)
    assert maze
  end

  test 'creating maze level creates it in levelbuilder mode' do
    Rails.application.config.stubs(:levelbuilder_mode).returns true
    File.expects(:write).once

    create_maze
  end

  test 'creating maze level does not write file in non levelbuilder mode' do
    File.expects(:write).never

    create_maze
  end

  test 'delete removed level properties on import' do
    level = Level.create(name: 'test delete properties', short_instructions: 'test', type: 'Studio', embed: true)

    assert_equal true, level.embed

    # Delete property from level XML
    level_xml = level.to_xml
    n = Nokogiri::XML(level_xml, &:noblanks)
    level_config = n.xpath('//../config').first.child
    level_hash = JSON.parse(level_config.text)
    level_hash['properties'].delete 'embed'
    level_config.content = level_hash.to_json
    level_xml = n.to_xml

    # Import level XML
    Services::LevelFiles.load_custom_level_xml(level_xml, level)

    assert_nil level.embed
  end

  test 'encrypted level properties are preserved after export and import' do
    CDO.stubs(:properties_encryption_key).returns(STUB_ENCRYPTION_KEY)

    level = Level.create(name: 'test encrypted properties', short_instructions: 'test', type: 'Artist', encrypted: true, disable_sharing: true, notes: 'original notes')
    assert level.disable_sharing
    assert level.encrypted

    level_xml = level.to_xml
    n = Nokogiri::XML(level_xml, &:noblanks)
    level_config = n.xpath('//../config').first.child
    encrypted_hash = JSON.parse(level_config.text)
    assert encrypted_hash['encrypted_properties']&.is_a? String
    refute encrypted_hash['properties']
    assert encrypted_hash['encrypted_notes']&.is_a? String
    refute encrypted_hash['notes']

    level.disable_sharing = false
    level.notes = nil
    decrypted_hash = level.load_level_xml(n)
    refute decrypted_hash['encrypted_properties']
    assert decrypted_hash['properties']
    assert decrypted_hash['properties']['disable_sharing']
    assert decrypted_hash['properties']['encrypted']
    refute decrypted_hash['encrypted_notes']
    assert_equal decrypted_hash['notes'], 'original notes'
  end

  test 'key_to_params' do
    assert_equal({name: "Course 4 Level 1"}, Level.key_to_params('Course 4 Level 1'))
    assert_equal({game_id: Game.find_by_name('studio').id, level_num: 'playlab_1'}, Level.key_to_params('blockly:Studio:playlab_1'))
    assert_equal({game_id: Game.find_by_name('maze').id, level_num: '2_11'}, Level.key_to_params('blockly:Maze:2_11'))
  end

  test 'find_by_key' do
    level = create(:level, level_num: 'test_unplugged', game: Game.unplugged)
    assert_equal level, Level.find_by_key('blockly:Unplugged:test_unplugged')

    level = create(:level, level_num: 'test_maze', game: Game.find_by_name('maze'))
    assert_equal level, Level.find_by_key('blockly:Maze:test_maze')

    level = create(:level, name: 'TestFindByName')
    assert_equal level, Level.find_by_key('TestFindByName')
  end

  test 'cannot create two blockly levels with same key' do
    game = create(:game, name: 'Artist')
    level1 = create(:artist, name: 'blockly', level_num: '5_5_5', user_id: nil, game: game)
    assert_equal 'blockly:Artist:5_5_5', level1.key
    e = assert_raises ActiveRecord::RecordInvalid do
      create(:artist, name: 'blockly', level_num: '5_5_5', user_id: nil, game: game)
    end
    assert_includes e.message, 'Validation failed: Level num has already been taken'
  end

  test 'cannot create multi and match levels with same key' do
    multi = create(:multi, name: 'multi match', level_num: nil, user_id: nil)
    assert_equal 'multi match', multi.key
    e = assert_raises ActiveRecord::RecordInvalid do
      create(:match, name: 'multi match', level_num: nil, user_id: nil)
    end
    assert_includes e.message, 'Validation failed: Name has already been taken'
  end

  test 'cannot create custom and dsl levels with same key' do
    level1 = create(:artist, name: 'artist multi')
    assert_equal 'artist multi', level1.key
    e = assert_raises ActiveRecord::RecordInvalid do
      create(:multi, name: 'artist multi', level_num: nil, user_id: nil)
    end
    assert_includes e.message, 'Validation failed: Name has already been taken'
  end

  test 'applab examples' do
    CDO.stubs(:properties_encryption_key).returns(STUB_ENCRYPTION_KEY)

    level = Applab.create(name: 'applab_with_example')
    level.examples = ['xxxxxx', 'yyyyyy']

    # go through a save/load
    level.save!
    level = level.reload

    assert_equal ['xxxxxx', 'yyyyyy'], level.examples

    # this property is encrypted, not plaintext
    assert_nil level.properties['examples']
    assert level.properties['encrypted_examples']

    # take out nils and empty strings
    level.examples = ['xxxxxx', nil, "", 'yyyyyy', ""]

    # go through a save/load
    level.save!
    level = level.reload

    assert_equal ['xxxxxx', 'yyyyyy'], level.examples

    # does not crash if decryption is busted
    CDO.stubs(:properties_encryption_key).returns(nil)
    assert_nil level.examples
  end

  test 'gamelab examples' do
    CDO.stubs(:properties_encryption_key).returns(STUB_ENCRYPTION_KEY)

    level = Gamelab.create(name: 'gamelab_with_example')
    level.examples = ['xxxxxx', 'yyyyyy']

    # go through a save/load
    level.save!
    level = level.reload

    assert_equal ['xxxxxx', 'yyyyyy'], level.examples

    # this property is encrypted, not plaintext
    assert_nil level.properties['examples']
    assert level.properties['encrypted_examples']

    # take out nils and empty strings
    level.examples = ['xxxxxx', nil, "", 'yyyyyy', ""]

    # go through a save/load
    level.save!
    level = level.reload

    assert_equal ['xxxxxx', 'yyyyyy'], level.examples

    # does not crash if decryption is busted
    CDO.stubs(:properties_encryption_key).returns(nil)
    assert_nil level.examples
  end

  test 'weblab examples' do
    CDO.stubs(:properties_encryption_key).returns(STUB_ENCRYPTION_KEY)

    level = Weblab.create(name: 'weblab_with_example')
    level.examples = ['xxxxxx', 'yyyyyy']

    # go through a save/load
    level.save!
    level = level.reload

    assert_equal ['xxxxxx', 'yyyyyy'], level.examples

    # this property is encrypted, not plaintext
    assert_nil level.properties['examples']
    assert level.properties['encrypted_examples']

    # take out nils and empty strings
    level.examples = ['xxxxxx', nil, "", 'yyyyyy', ""]

    # go through a save/load
    level.save!
    level = level.reload

    assert_equal ['xxxxxx', 'yyyyyy'], level.examples

    # does not crash if decryption is busted
    CDO.stubs(:properties_encryption_key).returns(nil)
    assert_nil level.examples
  end

  test 'cached_find' do
    cache_custom_level = Level.cache_find(@custom_level.id)
    assert_equal(@custom_level, cache_custom_level)

    # Make sure that we can also locate a newly created level.
    new_level = create(:level)
    assert_equal(new_level, Level.cache_find(new_level.id))
  end

  test 'where we want to calculate ideal level source' do
    match_level = Match.create(name: 'a match level')
    level_with_ideal_level_source_already = Artist.create(name: 'an artist level with a solution', solution_blocks: '<xml></xml>')
    freeplay_artist = Artist.create(name: 'freeplay artist', free_play: true)
    regular_artist = Artist.create(name: 'regular artist')

    levels = Level.where_we_want_to_calculate_ideal_level_source

    refute_includes(levels, match_level)
    refute_includes(levels, level_with_ideal_level_source_already)
    refute_includes(levels, freeplay_artist)
    assert_includes(levels, regular_artist)
  end

  test 'validated? requires free_play false on Artist levels' do
    true_artist = Artist.create(name: 'freeplay true artist', free_play: 'true')
    false_artist = Artist.create(name: 'freeplay false artist', free_play: 'false')
    nil_artist = Artist.create(name: 'freeplay nil artist', free_play: nil)

    assert false_artist.validated?
    refute nil_artist.validated?
    refute true_artist.validated?
  end

  test 'calculate_ideal_level_source_id does nothing if no level sources' do
    level = Maze.create(name: 'maze level with no level sources')
    assert_nil level.ideal_level_source_id

    level.calculate_ideal_level_source_id
    assert_nil level.ideal_level_source_id
  end

  test 'calculate_ideal_level_source_id sets ideal_level_source_id to best solution' do
    level = Maze.create(name: 'maze level with level sources')
    assert_nil level.ideal_level_source_id

    right = create(:level_source, level: level, data: "<xml><right/></xml>")
    create_list(:activity, 6, level: level, level_source: right, test_result: 100)

    wrong = create(:level_source, level: level, data: "<xml><wrong/></xml>")
    create_list(:activity, 10, level: level, level_source: wrong, test_result: 0)

    right_but_unpopular = create(:level_source, level: level, data: "<xml><right_but_unpopular/></xml>")
    create_list(:activity, 2, level: level, level_source: right_but_unpopular, test_result: 100)

    level.calculate_ideal_level_source_id
    assert_equal right, level.ideal_level_source
  end

  test 'localizes rubric properties' do
    test_locale = :'te-ST'
    level_name = 'test_localize_callouts'

    I18n.locale = test_locale
    custom_i18n = {
      'data' => {
        'mini_rubric' => {
          level_name => {
            rubric_key_concept: "first test markdown",
            rubric_performance_level_1: "second test markdown",
            rubric_performance_level_2: "third test markdown",
            rubric_performance_level_3: "fourth test markdown",
            rubric_performance_level_4: "fifth test markdown"
          }
        }
      }
    }

    I18n.backend.store_translations test_locale, custom_i18n

    level = Level.create(
      name: level_name,
      level_num: 'custom',
      mini_rubric: 'true',
      rubric_key_concept: "first english markdown",
      rubric_performance_level_1: "second english markdown",
      rubric_performance_level_2: "third english markdown",
      rubric_performance_level_3: "fourth english markdown",
      rubric_performance_level_4: "fifth english markdown"
    )

    assert_equal level.localized_rubric_property('rubric_key_concept'), "first test markdown"
    assert_equal level.localized_rubric_property('rubric_performance_level_1'), "second test markdown"
    assert_equal level.localized_rubric_property('rubric_performance_level_2'), "third test markdown"
    assert_equal level.localized_rubric_property('rubric_performance_level_3'), "fourth test markdown"
    assert_equal level.localized_rubric_property('rubric_performance_level_4'), "fifth test markdown"
  end

  test 'handles rubric properties localization with non-existent translations' do
    test_locale = :'te-ST'
    level_name = 'test_localize_callouts'

    I18n.locale = test_locale
    custom_i18n = {
      'data' => {
        'mini_rubric' => {
          level_name => {
            rubric_key_concept: nil,
            rubric_performance_level_1: nil
          }
        }
      }
    }

    I18n.backend.store_translations test_locale, custom_i18n

    level = Level.create(
      name: level_name,
      level_num: 'custom',
      mini_rubric: 'true',
      rubric_key_concept: "first english markdown",
      rubric_performance_level_1: "second english markdown"
    )

    # Should return default English string if it exists and translation lookup is nil
    assert_equal level.localized_rubric_property('rubric_key_concept'), "first english markdown"
    assert_equal level.localized_rubric_property('rubric_performance_level_1'), "second english markdown"
    # Should return nil on a non-existing property
    assert_nil level.localized_rubric_property('rubric_performance_level_9')
  end

  test 'create unplugged level from level builder' do
    Unplugged.any_instance.stubs(:update_i18n).with do |name, new_strings|
      I18n.backend.store_translations I18n.locale, {'data' => {'unplugged' => {name => new_strings}}}
    end

    data = {name: 'New Unplugged Name', title: 'Test Unplugged Level', description: 'This is a test.'}
    level = Unplugged.create_from_level_builder({}, data)

    assert_equal data[:name], level.name
    assert_equal data[:title], level.title
    assert_equal data[:description], level.description
    assert_equal data[:description], I18n.t("data.unplugged.#{data[:name]}.desc")
  end

  test "audit log is initially null" do
    data = @custom_maze_data.dup
    data[:name] = "test audit log nul"
    level = Level.create(data)
    assert level.valid?
    assert_nil level.audit_log
  end

  test "audit log will explode properties" do
    data = @custom_maze_data.dup
    data[:name] = "test audit log properties"
    level = Level.create(data)

    level.skin = "bee"
    level.log_changes

    assert_equal 1, JSON.parse(level.audit_log).length
    assert_equal ["skin"], JSON.parse(level.audit_log).first["changed"]
  end

  test "audit log will self-truncate" do
    data = @custom_maze_data.dup
    data[:name] = "test audit log truncation"
    level = Level.create(data)

    # Create an audit log that is almost the max length
    huge_array = ["test"] * 9360
    level.audit_log = JSON.dump(huge_array)

    assert_equal 65521, level.audit_log.length
    assert_equal 9360, JSON.parse(level.audit_log).length

    # add a new entry that will put us over the limit
    level.short_instructions = "new actual instructions"
    level.log_changes

    # audit log should have dropped off several entries in order get back under
    # the limit, since the test entries are individually much smaller than the
    # new actual entry
    assert_equal 65532, level.audit_log.length
    assert_equal 9350, JSON.parse(level.audit_log).length
  end

  test "can validate XML field with valid XML" do
    level = Level.new(@turtle_data.merge({name: 'xml validation level'}))

    level.start_blocks = '<xml>blah blah</xml>'

    assert level.valid?
  end

  test "can save non-XML in a non-XML field" do
    Level.find_by_name(@gamelab_data[:name]).try(:destroy)
    level = Level.new(@gamelab_data)

    level.start_blocks = 'var i = 1;'

    assert level.valid?
  end

  test "cannot save non-XML in an XML field" do
    level = Level.new(@turtle_data.merge({name: 'xml validation level'}))

    level.start_blocks = 'var i = 1'

    assert_raises(Nokogiri::XML::SyntaxError) do
      level.valid?
    end
  end

  test 'does not use droplet for weblab levels' do
    level = Weblab.new(
      name: 'test studioEC level',
      type: 'Blockly',
      game_id: Game.by_name('weblab'),
    )

    refute level.uses_droplet?
  end

  test 'can clone' do
    old_level = create(:level, name: 'old level', start_blocks: '<xml>foo</xml>')
    new_level = old_level.clone_with_name('new level')
    assert_equal 'new level', new_level.name
    assert_equal '<xml>foo</xml>', new_level.start_blocks
  end

  test 'can clone multi level and preserve encrypted flag' do
    dsl_text = <<~DSL
      name 'old multi level'
      title 'Multiple Choice'
      question 'What is your favorite color?'
      wrong 'Red'
      wrong 'Green'
      right 'Blue'
    DSL

    old_level = create(:multi, name: 'old multi level')
    old_level.stubs(:dsl_text).returns(dsl_text)

    new_level = old_level.clone_with_name('new multi level')
    assert_equal 'new multi level', new_level.name
    assert_equal 1, new_level.properties['questions'].length
    assert_equal 3, new_level.properties['answers'].length
    assert_equal 'Blue', new_level.properties['answers'].last['text']
    refute new_level.encrypted

    old_level.encrypted = true
    new_level = old_level.clone_with_name('encrypted level')
    assert_equal 'encrypted level', new_level.name
    assert_equal 1, new_level.properties['questions'].length
    assert_equal 3, new_level.properties['answers'].length
    assert_equal 'Blue', new_level.properties['answers'].last['text']
    assert new_level.encrypted, 'clone_with_name preserves encrypted flag'

    new_level = old_level.clone_with_suffix('_copy')
    assert_equal 'old multi level_copy', new_level.name
    assert_equal 3, new_level.properties['answers'].length
    assert new_level.encrypted, 'clone_with_suffix preserves encrypted flag'
  end

  test 'can clone with suffix' do
    old_level = create(:level, name: 'level', start_blocks: '<xml>foo</xml>')
    new_level = old_level.clone_with_suffix('_copy')
    assert_equal 'level_copy', new_level.name
    assert_equal '<xml>foo</xml>', new_level.start_blocks
    assert_equal '_copy', new_level.name_suffix
  end

  test 'underscore is prepended to suffix on clone_with_suffix' do
    old_level = create(:level, name: 'level', start_blocks: '<xml>foo</xml>')
    new_level = old_level.clone_with_suffix('copy')
    assert_equal 'level_copy', new_level.name
    assert_equal '<xml>foo</xml>', new_level.start_blocks
    assert_equal '_copy', new_level.name_suffix
  end

  test 'doesnt clone with suffix deprecated blockly levels' do
    old_level = create(:level, name: 'blockly', level_num: 'blockly_level', start_blocks: '<xml>foo</xml>')
    new_level = old_level.clone_with_suffix('_copy')
    assert_equal old_level, new_level
  end

  test 'clone with suffix does not replaces old suffix that are not in version year format' do
    level_1 = create(:level, name: 'my_level_1')

    # level_1 has no name suffix, so the new suffix is appended.
    level_2 = level_1.clone_with_suffix('pilot')
    assert_equal 'my_level_1_pilot', level_2.name
    assert_equal '_pilot', level_2.name_suffix

    # level_2 has a name suffix, which the new suffix replaces.
    level_3 = level_2.clone_with_suffix('_3')
    assert_equal 'my_level_1_pilot_3', level_3.name
    assert_equal '_3', level_3.name_suffix
  end

  test 'clone with suffix only replaces trailing version year in suffix' do
    level_1 = create(:level, name: 'my_level_1')

    # level_1 has no name suffix, so the new suffix is appended.
    level_2 = level_1.clone_with_suffix('new_2024')
    assert_equal 'my_level_1_new_2024', level_2.name
    assert_equal '_new_2024', level_2.name_suffix

    # level_2 has a name suffix, which the new suffix replaces.
    level_3 = level_2.clone_with_suffix('2025')
    assert_equal 'my_level_1_new_2025', level_3.name
    assert_equal '_2025', level_3.name_suffix
  end

  test 'clone with suffix properly escapes suffixes' do
    level_1 = create(:level, name: 'your_level_1')

    tricky_suffix = '!(."'

    level_2 = level_1.clone_with_suffix(tricky_suffix)
    assert_equal "your_level_1_#{tricky_suffix}", level_2.name

    level_3 = level_2.clone_with_suffix('_3')
    assert_equal "your_level_1_#{tricky_suffix}_3", level_3.name
  end

  test 'clone with suffix truncates long names' do
    # make old name long enough that we'll exceed the 70 character limit on
    # level names if we don't truncate it before adding the suffix
    old_name = 'x' * 67
    suffix = '_long_suffix'
    new_name = ('x' * 58) + suffix
    assert_equal(70, new_name.length)

    old_level = create(:level, name: old_name, start_blocks: '<xml>foo</xml>')
    new_level = old_level.clone_with_suffix(suffix)
    assert_equal new_name, new_level.name
    assert_equal suffix, new_level.name_suffix
  end

  test 'clone with same suffix copies and shares project template level' do
    template_level = create(:level, name: 'template level', start_blocks: '<xml>template</xml>')
    level_1 = create(:level, name: 'level 1')
    level_1.project_template_level_name = template_level.name
    level_2 = create(:level, name: 'level 2')
    level_2.project_template_level_name = template_level.name

    level_1_copy = level_1.clone_with_suffix('_copy')
    level_2_copy = level_2.clone_with_suffix('_copy')

    template_level_copy = Level.find_by_name('template level_copy')
    assert_equal '_copy', template_level_copy.name_suffix
    assert_equal '<xml>template</xml>', template_level_copy.start_blocks

    assert_equal template_level_copy, level_1_copy.project_template_level
    assert_equal 'level 1_copy', level_1_copy.name
    assert_equal '_copy', level_1_copy.name_suffix

    assert_equal template_level_copy, level_2_copy.project_template_level
    assert_equal 'level 2_copy', level_2_copy.name
    assert_equal '_copy', level_2_copy.name_suffix
  end

  test 'clone with suffix copies contained levels' do
    contained_level_1 = create(:free_response, name: 'contained level 1')
    multi_dsl_text = <<~DSL
      name 'contained level 2'
      title 'Multiple Choice'
      question 'What is your favorite color?'
      wrong 'Red'
      right 'Blue'
    DSL
    contained_level_2 = create(:multi, name: 'contained level 2')
    Multi.any_instance.stubs(:dsl_text).returns(multi_dsl_text)
    File.stubs(:write)

    # level 1 has 1 contained level

    level_1 = create(:level, name: 'level 1')
    level_1.contained_level_names = [contained_level_1.name]
    level_1.save!
    level_1_copy = level_1.clone_with_suffix('_copy')

    refute_nil level_1_copy.contained_levels
    assert_equal 1, level_1_copy.contained_levels.size
    contained_level_1_copy = Level.find_by_name('contained level 1_copy')
    assert_equal 'FreeResponse', contained_level_1_copy.type
    assert_equal contained_level_1_copy, level_1_copy.contained_levels.first

    # level 2 has 2 contained levels, one of which has already been copied

    level_2 = create(:level, name: 'level 2')
    level_2.contained_level_names = [
      contained_level_1.name,
      contained_level_2.name
    ]
    level_2.save!
    level_2_copy = level_2.clone_with_suffix('_copy')
    contained_level_2_copy = Level.find_by_name('contained level 2_copy')
    refute_nil level_2_copy.contained_levels
    assert_equal 2, level_2_copy.contained_levels.size
    assert_equal contained_level_1_copy, level_2_copy.contained_levels.first
    assert_equal contained_level_2_copy, level_2_copy.contained_levels.last
  end

  test 'clone with suffix copies child levels of bubble choice sublevels' do
    template_level = create(:level, name: 'template level', start_blocks: '<xml>template</xml>')
    level_1 = create(:level, name: 'level 1')
    level_1.project_template_level_name = template_level.name
    level_1.save!

    contained_level = create(:level, name: 'contained level', type: 'FreeResponse')
    level_2 = create(:level, name: 'level 2')
    level_2.contained_level_names = [contained_level.name]
    level_2.save!

    dsl_text = <<~DSL
      name 'bubble choice'
      sublevels
      level 'level 1'
      level 'level 2'
    DSL

    bubble_choice = BubbleChoice.create_from_level_builder({}, {name: 'bubble choice', type: 'BubbleChoice', dsl_text: dsl_text})
    bubble_choice.stubs(:dsl_text).returns(dsl_text)
    File.stubs(:write)
    assert_equal bubble_choice.sublevels.first.name, 'level 1'
    assert_equal bubble_choice.sublevels.last.name, 'level 2'

    bubble_choice_copy = bubble_choice.clone_with_suffix('copy')

    level_1_copy = bubble_choice_copy.sublevels.first
    assert_equal level_1_copy.name, 'level 1_copy'
    template_level_copy = level_1_copy.project_template_level
    assert_equal template_level_copy.name, 'template level_copy'

    level_2_copy = bubble_choice_copy.sublevels.last
    assert_equal level_2_copy.name, 'level 2_copy'
    contained_level_copy = level_2_copy.contained_levels.first
    assert_equal contained_level_copy.name, 'contained level_copy'
  end

  test 'clone with suffix copies level concept difficulty' do
    level_1 = create(:level, name: 'level 1')
    level_1.assign_attributes(
      'level_concept_difficulty' => {'sequencing' => 3, 'debugging' => 5}
    )

    refute_nil level_1.level_concept_difficulty
    assert_equal 3, level_1.level_concept_difficulty.sequencing
    assert_equal 5, level_1.level_concept_difficulty.debugging

    level_1_copy = level_1.clone_with_suffix('_copy')

    refute_nil level_1_copy.level_concept_difficulty
    assert_equal 3, level_1_copy.level_concept_difficulty.sequencing
    assert_equal 5, level_1_copy.level_concept_difficulty.debugging
  end

  test 'clone with suffix sets editor experiment' do
    old_level = create(:level, name: 'old level')
    new_level = old_level.clone_with_suffix('_copy', editor_experiment: 'level-editors')
    assert_equal 'old level_copy', new_level.name
    assert_equal 'level-editors', new_level.editor_experiment, 'clone_with_suffix adds editor experiment'
  end

  test 'cloning multi level sets editor experiment' do
    old_dsl_text = <<~DSL
      name 'old multi level'
      title 'Multiple Choice'
      question 'What is your favorite color?'
      wrong 'Red'
      wrong 'Green'
      right 'Blue'
    DSL

    expected_new_dsl_text = <<~DSL
      name 'old multi level_copy'
      editor_experiment 'level-editors'
      title 'Multiple Choice'
      question 'What is your favorite color?'
      wrong 'Red'
      wrong 'Green'
      right 'Blue'
    DSL

    Rails.application.config.stubs(:levelbuilder_mode).returns true
    File.expects(:write).once.with do |_pathname, new_dsl_text|
      new_dsl_text == expected_new_dsl_text
    end

    old_level = create(:multi, name: 'old multi level')
    old_level.stubs(:dsl_text).returns(old_dsl_text)

    new_level = old_level.clone_with_suffix('_copy', editor_experiment: 'level-editors')
    assert_equal 'old multi level_copy', new_level.name
    assert_equal 'level-editors', new_level.editor_experiment
  end

  test 'cloning multi level overwrites existing editor experiment' do
    old_dsl_text = <<~DSL
      name 'old multi level'
      title 'Multiple Choice'
      editor_experiment 'old-level-editors'
      question 'What is your favorite color?'
      wrong 'Red'
      wrong 'Green'
      right 'Blue'
    DSL

    expected_new_dsl_text = <<~DSL
      name 'old multi level_copy'
      editor_experiment 'new-level-editors'
      title 'Multiple Choice'
      question 'What is your favorite color?'
      wrong 'Red'
      wrong 'Green'
      right 'Blue'
    DSL

    Rails.application.config.stubs(:levelbuilder_mode).returns true
    File.expects(:write).once.with do |_pathname, new_dsl_text|
      new_dsl_text == expected_new_dsl_text
    end

    old_level = create(:multi, name: 'old multi level')
    old_level.stubs(:dsl_text).returns(old_dsl_text)

    new_level = old_level.clone_with_suffix('_copy', editor_experiment: 'new-level-editors')
    assert_equal 'old multi level_copy', new_level.name
    assert_equal 'new-level-editors', new_level.editor_experiment
  end

  test 'clone with suffix uses existing levels when level names match' do
    existing_level = create(:level, name: 'old level_2020')
    old_level = create(:level, name: 'old level')
    new_level = old_level.clone_with_suffix('_2020')
    assert_equal existing_level, new_level
  end

  test 'clone with suffix does not use exactly levels when allow_existing is false' do
    existing_level = create(:level, name: 'old level_2020')
    old_level = create(:level, name: 'old level')
    new_level = old_level.clone_with_suffix('_2020', allow_existing: false)
    refute_equal existing_level, new_level
    assert_equal 'old level_copy1_2020', new_level.name
  end

  test 'contained_level_names filters blank names before validation' do
    level = build(:level)
    create(:level, name: 'real_name')
    level.contained_level_names = ['', 'real_name']
    assert_equal level.contained_level_names, ['', 'real_name']
    level.valid?
    assert_equal level.contained_level_names, ['real_name']
  end

  test 'hint_prompt_enabled is true for levels in a script where hint_prompt_enabled is true' do
    script = create(:csf_script)
    assert script.hint_prompt_enabled?
    level = create(:level)
    create(:script_level, levels: [level], script: script)
    assert level.hint_prompt_enabled?
  end

  test 'hint_prompt_enabled is true for levels in many scripts if at least one script is hint_prompt_enabled' do
    hint_script = create(:csf_script)
    assert hint_script.hint_prompt_enabled?
    no_hint_script = create(:csp_script)
    refute no_hint_script.hint_prompt_enabled?
    level = create(:level)
    create(:script_level, levels: [level], script: hint_script)
    create(:script_level, levels: [level], script: no_hint_script)
    assert level.hint_prompt_enabled?
  end

  test 'hint_prompt_enabled is false for levels in scripts where hint_prompt_enabled is false' do
    no_hint_script = create(:csp_script)
    refute no_hint_script.hint_prompt_enabled?
    level = create(:level)
    create(:script_level, levels: [level], script: no_hint_script)
    refute level.hint_prompt_enabled?
  end

  test 'validates game for deprecated blockly level' do
    error = assert_raises ActiveRecord::RecordInvalid do
      create(:deprecated_blockly_level, game: nil)
    end
    assert_includes error.message, 'Game required for non-custom levels'

    level = create(:deprecated_blockly_level)
    level.game = nil
    error = assert_raises ActiveRecord::RecordInvalid do
      level.save!
    end
    assert_includes error.message, 'Game required for non-custom levels'
  end

  test 'can compute keys for all levels from test fixtures without errors' do
    Level.all.map(&:key)
  end

  test "get search options" do
    unit = create(:script)
    search_options = Level.search_options
    assert_equal search_options[:levelOptions].map {|option| option[0]}, [
      "All types", "Adaptive", "Aichat", "Ailab", "Applab", "Artist", "Blockly", "Bounce", "BubbleChoice",
      "Craft", "CurriculumReference", "Dancelab", "EvaluationMulti", "External",
      "ExternalLink", "Fish", "Flappy", "FreeResponse", "FrequencyAnalysis", "Gamelab",
      "GamelabJr", "Javalab", "Karel", "LevelGroup", "Map", "Match", "Maze", "Multi", "Music", "NetSim",
      "Odometer", "Panels", "Pixelation", "Poetry", "PublicKeyCryptography", "Pythonlab", "Quiz", "Sketchlab", "StandaloneVideo",
      "StarWarsGrid", "Studio", "TextCompression", "TextMatch", "Unplugged",
      "Vigenere", "Weblab", "Weblab2"
    ]
    scripts = ["All scripts", unit.name]
    assert (scripts - search_options[:scriptOptions].map {|option| option[0]}).empty?
    assert (["Any owner"] - search_options[:ownerOptions].map {|option| option[0]}).empty?
  end

  test "get_level_for_progress returns the level if there are no sublevels or contained levels" do
    level = create(:level)
    script_level = create(:script_level, levels: [level])
    student = create(:student)
    level_for_progress = level.get_level_for_progress(student, script_level.script)
    assert_equal level, level_for_progress
  end

  test "get_level_for_progress returns the sublevel with the best result if no sublevels have keepWorking feedback" do
    student = create(:student)

    sublevel1 = create(:level)
    sublevel2 = create(:level)
    bubble_choice = create(:bubble_choice_level, name: 'bubble_choices', display_name: 'Bubble Choices', sublevels: [sublevel1, sublevel2])
    script_level = create(:script_level, levels: [bubble_choice])
    script = script_level.script

    create(:user_level, user: student, level: sublevel1, script: script, best_result: 20)
    create(:user_level, user: student, level: sublevel2, script: script, best_result: 100)

    level_for_progress = bubble_choice.get_level_for_progress(student, script)
    assert_equal sublevel2, level_for_progress
  end

  test "get_level_for_progress returns the sublevel with keepWorking feedback if one has keepWorking feedback" do
    teacher = create(:teacher)
    student = create(:student)
    section = create(:section, teacher: teacher)
    section.students << student # we query for feedback where student is currently in section

    sublevel1 = create(:level)
    sublevel2 = create(:level)
    bubble_choice = create(:bubble_choice_level, name: 'bubble_choices', display_name: 'Bubble Choices', sublevels: [sublevel1, sublevel2])
    script_level = create(:script_level, levels: [bubble_choice])
    script = script_level.script

    create(:user_level, user: student, level: sublevel1, script: script, best_result: 20)
    create(:user_level, user: student, level: sublevel2, script: script, best_result: 100)
    create(:teacher_feedback, student: student, teacher: teacher, level: sublevel1, script: script, review_state: TeacherFeedback::REVIEW_STATES.keepWorking)

    level_for_progress = bubble_choice.get_level_for_progress(student, script)
    assert_equal sublevel1, level_for_progress
  end

  test "get_level_for_progress returns the first contained level if the level has contained levels" do
    student = create(:student)

    contained_level_1 = create(:free_response, name: 'contained level 1')
    contained_level_2 = create(:multi, name: 'contained level 2')

    level = create(:level, name: 'level 1')
    level.contained_level_names = [contained_level_1.name, contained_level_2.name]
    level.save!
    script_level = create(:script_level, levels: [level])

    level_for_progress = level.get_level_for_progress(student, script_level.script)
    assert_equal contained_level_1, level_for_progress
  end

  test "get_level_for_progress returns the level itself for a predict level even when it has contained levels" do
    student = create(:student)

    contained_level = create(:multi, name: 'predict contained level')

    level = create(:level, name: 'predict level with contained', properties: {predict_settings: {isPredictLevel: true}})
    level.contained_level_names = [contained_level.name]
    level.save!
    script_level = create(:script_level, levels: [level])

    level_for_progress = level.get_level_for_progress(student, script_level.script)
    assert_equal level, level_for_progress
  end

  test "levels_for_progress returns just the level for a plain level" do
    level = create(:level, name: 'plain level for progress')
    assert_equal [level], level.levels_for_progress
  end

  test "levels_for_progress returns the contained level for a non-predict contained level" do
    contained_level = create(:multi, name: 'non-predict contained')
    level = create(:level, name: 'level with non-predict contained')
    level.contained_level_names = [contained_level.name]
    level.save!

    assert_equal [contained_level], level.levels_for_progress
  end

  test "levels_for_progress returns the level then its contained level for a migrated predict level" do
    contained_level = create(:multi, name: 'migrated predict contained')
    level = create(:level, name: 'migrated predict level', properties: {predict_settings: {isPredictLevel: true}})
    level.contained_level_names = [contained_level.name]
    level.save!

    # The level itself is preferred (new progress); the contained level is the
    # fallback for progress recorded before migration.
    assert_equal [level, contained_level], level.levels_for_progress
  end

  test "summarize_for_lesson_show does not include teacher markdown if can_view_teacher_markdown is false" do
    summary = @custom_level.summarize_for_lesson_show(false)
    refute summary.key?('teacherMarkdown')
  end

  test "can_have_feedback_review_state? returns false if the level has contained levels" do
    contained_level = create(:multi)
    level_with_contained = create(:level, contained_level_names: [contained_level.name])

    refute level_with_contained.can_have_feedback_review_state?
  end

  test 'next_unused_name_for_copy finds next available level name' do
    level = create(:level, name: 'my-level')
    assert_equal 'my-level_copy1_2020', level.next_unused_name_for_copy('_2020')

    create(:level, name: 'my-level_copy1_2020')
    create(:level, name: 'my-level_copy2_2020')
    create(:level, name: 'my-level_copy4_2020')
    assert_equal 'my-level_copy3_2020', level.next_unused_name_for_copy('_2020')
  end

  test 'next_unused_name_for_copy returns name under the maximum length' do
    long_name = 'abcdefghij123456789012345678901234567890123456789012345678901234567890'
    assert_equal 70, long_name.length
    level = create(:level, name: long_name)
    next_name = level.next_unused_name_for_copy('_2020')

    # the maximum is 70. allow a little extra room for longer numbers.
    assert next_name.length <= 68
    assert next_name.match /_copy1_2020$/
  end

  test 'localized_teacher_markdown reads from top-level locale' do
    test_locale = :'te-ST'
    level_name = 'test_localize_teacher_markdown'

    custom_i18n = {
      'data' => {
        'teacher_markdown' => {
          level_name => "translated markdown"
        }
      }
    }

    I18n.backend.store_translations test_locale, custom_i18n

    level = Level.create(
      name: level_name,
      level_num: 'custom',
      properties: {
        teacher_markdown: "untranslated markdown"
      }
    )

    # Falls back to the untranslated version normalized in the level
    assert_equal level.localized_teacher_markdown, "untranslated markdown"

    # Uses the localized form
    I18n.locale = test_locale
    assert_equal level.localized_teacher_markdown, "translated markdown"
  end

  test 'localized_teacher_markdown reads from dsl locale for DSL-based levels' do
    test_locale = :'te-ST'
    level_name = 'test_dsl_localize_teacher_markdown'

    custom_i18n = {
      'data' => {
        'teacher_markdown' => {
          level_name => "bogus translated markdown"
        },
        'dsls' => {
          level_name => {
            'teacher_markdown' => "actual translated markdown"
          }
        }
      }
    }

    I18n.backend.store_translations test_locale, custom_i18n

    # An "External" level is a prime example of where this will generally get
    # used in a level. This is used for blocks of text, such as the preliminary
    # text in pre/post surveys.
    level = External.create(
      name: level_name,
      level_num: 'custom',
      properties: {
        teacher_markdown: "untranslated markdown"
      }
    )

    # Falls back to the untranslated version normalized in the level
    assert_equal level.localized_teacher_markdown, "untranslated markdown"

    # Uses the localized form
    I18n.locale = test_locale
    assert_equal level.localized_teacher_markdown, "actual translated markdown"
  end

  test 'get_validations returns validations for level' do
    level = create(:level, name: 'test_level', properties: {validations: 'test validations'})

    assert_equal 'test validations', level.get_validations
  end

  test 'get_validations returns nil if there are no validations' do
    level = create(:level, name: 'test_level')

    assert_nil level.get_validations
  end

  test "summarize_for_lab2_properties should return level properties" do
    script = create(:script, :in_single_unit_course, tts: true)
    lesson_group = create(:lesson_group, script: script)
    lesson = create(:lesson, script: script, lesson_group: lesson_group)
    level = create(:music, name: 'music 1', properties: {level_data: {hello: "there"}, other: "other"})
    script_level = create(
      :script_level,
      lesson: lesson,
      script: script,
      levels: [level]
    )

    properties = level.summarize_for_lab2_properties(script, script_level).stringify_keys

    assert_equal level.id, properties["id"]
    assert_equal level.name, properties["name"]
    assert_equal({"hello" => "there"}, properties["levelData"])
    assert_equal "other", properties["other"]
    assert_equal "Music", properties["type"]
    assert_equal "music", properties["appName"]
    assert_equal true, properties["usesProjects"]
    assert_equal true, properties["offerBrowserTts"]
    assert_match Regexp.new("^/s/bogus-script-[0-9]+"), properties["finishUrl"]
    assert_nil properties["showRubric"]
  end

  # A fresh hash each time: the model edits predict settings in place when saving.
  def read_only_predict_settings
    {'isPredictLevel' => true, 'solution' => 'x', 'questionType' => 'freeResponse', 'codeEditableAfterSubmit' => false}
  end

  test "uses_projects? is true for a channel-backed level and for a project level" do
    assert create(:pythonlab).uses_projects?
    assert create(:weblab2, is_project_level: true).uses_projects?
    refute create(:level, game: create(:game, app: 'maze')).uses_projects?
  end

  test "usesProjects is a boolean for a level backed by a project template, never the template itself" do
    template = create(:pythonlab)
    level = create(:pythonlab, project_template_level_name: template.name)
    assert_equal template, level.project_template_level

    assert_equal true, level.channel_backed?
    assert_equal true, level.uses_projects?
    assert_equal true, level.summarize_for_lab2_properties(nil)[:usesProjects]
  end

  test "uses_projects? is false for a predict level whose code is never editable" do
    [:pythonlab, :music, :weblab2, :javalab].each do |type|
      level = create(type, predict_settings: read_only_predict_settings)
      assert level.predict_level?, type
      refute level.uses_projects?, type
    end
  end

  test "uses_projects? is true for a predict level whose code is editable after submit" do
    level = create(:pythonlab, predict_settings: read_only_predict_settings.merge('codeEditableAfterSubmit' => true))
    assert level.uses_projects?
  end

  test "summarize_for_lab2_properties reports usesProjects from uses_projects?" do
    assert_equal true, create(:pythonlab).summarize_for_lab2_properties(nil)[:usesProjects]
    read_only_predict = create(:pythonlab, predict_settings: read_only_predict_settings)
    assert_equal false, read_only_predict.summarize_for_lab2_properties(nil)[:usesProjects]
  end

  test "summarize_for_lab2_properties omits levelbuilder generator state" do
    script = create(:script, :in_single_unit_course)
    lesson_group = create(:lesson_group, script: script)
    lesson = create(:lesson, script: script, lesson_group: lesson_group)
    level = create(:pythonlab, properties: {generate_outline: 'author prompt', generate_supplied_code: 'print("secret")', long_instructions: 'Do it.'})
    script_level = create(:script_level, lesson: lesson, script: script, levels: [level])

    properties = level.summarize_for_lab2_properties(script, script_level).stringify_keys

    assert_equal 'Do it.', properties["longInstructions"]
    assert_nil properties["generateOutline"]
    assert_nil properties["generateSuppliedCode"]
  end

  test "summarize_for_lab2_properties marks long instructions without a translation as untranslated" do
    level = create(:music, long_instructions: 'Drag a block.')

    properties = with_locale('es-MX') {level.summarize_for_lab2_properties(nil).stringify_keys}

    assert_equal 'Drag a block.', properties["longInstructions"]
    assert properties["longInstructionsUntranslated"]
  end

  test "summarize_for_lab2_properties leaves translated long instructions unmarked" do
    level_name = 'test_lab2_translated_instructions'
    I18n.backend.store_translations :'es-MX', {'data' => {'long_instructions' => {level_name => 'Arrastra un bloque.'}}}
    level = create(:music, name: level_name, long_instructions: 'Drag a block.')

    properties = with_locale('es-MX') {level.summarize_for_lab2_properties(nil).stringify_keys}

    assert_equal 'Arrastra un bloque.', properties["longInstructions"]
    refute properties.key?("longInstructionsUntranslated")
  end

  test "summarize_for_lab2_properties leaves English long instructions unmarked" do
    level = create(:music, long_instructions: 'Drag a block.')

    properties = level.summarize_for_lab2_properties(nil).stringify_keys

    refute properties.key?("longInstructionsUntranslated")
  end

  test "student_properties drops every generate_* property and generate_fields keeps them" do
    level = create(:pythonlab, properties: {generate_outline: 'author prompt', generate_supplied_code: 'print("secret")', long_instructions: 'Do it.'})

    assert_equal({'long_instructions' => 'Do it.'}, level.student_properties.slice('long_instructions', 'generate_outline', 'generate_supplied_code'))
    assert_equal({generateOutline: 'author prompt', generateSuppliedCode: 'print("secret")'}, level.generate_fields)
  end

  test "summarize_for_lab2_properties shows rubric if level matches lesson rubric level" do
    script = create(:script, :in_single_unit_course, tts: true)
    lesson_group = create(:lesson_group, script: script)
    lesson = create(:lesson, script: script, lesson_group: lesson_group)
    level = create(:music, name: 'music 1', properties: {level_data: {hello: "there"}, other: "other"})
    create(:rubric, level: level, lesson: lesson)
    script_level = create(
      :script_level,
      lesson: lesson,
      script: script,
      levels: [level]
    )

    properties = level.summarize_for_lab2_properties(script, script_level).stringify_keys

    assert_equal true, properties["showRubric"]
  end

  test "summarize_for_lab2_properties shows rubric if level shares template with rubric level" do
    script = create(:script, :in_single_unit_course, tts: true)
    lesson_group = create(:lesson_group, script: script)
    lesson = create(:lesson, script: script, lesson_group: lesson_group)
    template_level = create(:music, name: 'music template')
    rubric_level = create(:music, name: 'music assessment project', properties: {project_template_level_name: template_level.name})
    level = create(:music, name: 'music 1', properties: {project_template_level_name: template_level.name})
    create(:rubric, level: rubric_level, lesson: lesson)
    script_level = create(
      :script_level,
      lesson: lesson,
      script: script,
      levels: [level]
    )

    properties = level.summarize_for_lab2_properties(script, script_level).stringify_keys

    assert_equal true, properties["showRubric"]
  end

  test "summarize_for_lab2_properties shows rubric if parent level matches lesson rubric level" do
    script = create(:script, :in_single_unit_course, tts: true)
    lesson_group = create(:lesson_group, script: script)
    lesson = create(:lesson, script: script, lesson_group: lesson_group)
    parent_level = create(:bubble_choice_level, name: 'parent bubble choice')
    child_level = create(:music, name: 'music sublevel')
    parent_level.child_levels << child_level
    create(:rubric, level: parent_level, lesson: lesson)
    script_level = create(
      :script_level,
      lesson: lesson,
      script: script,
      levels: [parent_level]
    )

    properties = child_level.summarize_for_lab2_properties(script, script_level).stringify_keys

    assert_equal true, properties["showRubric"]
  end

  test "summarize_for_lab2_properties does not show rubric if parent level is in different script" do
    script = create(:script, :in_single_unit_course, tts: true)
    other_script = create(:script, :in_single_unit_course, tts: true)
    lesson_group = create(:lesson_group, script: script)
    lesson = create(:lesson, script: script, lesson_group: lesson_group)
    parent_level = create(:bubble_choice_level, name: 'parent bubble choice 2')
    child_level = create(:music, name: 'music sublevel 2')
    parent_level.child_levels << child_level
    create(:rubric, level: parent_level, lesson: lesson)
    # Parent is in other_script, not the script with the rubric
    create(:script_level, script: other_script, levels: [parent_level])
    script_level = create(
      :script_level,
      lesson: lesson,
      script: script,
      levels: [child_level]
    )

    properties = child_level.summarize_for_lab2_properties(script, script_level).stringify_keys

    assert_nil properties["showRubric"]
  end

  test "summarize_for_lab2_properties shows rubric for sublevel when rubric level has sublevel with same template" do
    script = create(:script, :in_single_unit_course, tts: true)
    lesson_group = create(:lesson_group, script: script)
    lesson = create(:lesson, script: script, lesson_group: lesson_group)
    template_level = create(:music, name: 'shared music template')

    # Rubric level is a bubble choice with a sublevel that has the template
    rubric_level = create(:bubble_choice_level, name: 'rubric bubble choice')
    rubric_sublevel = create(:music, name: 'rubric sublevel', properties: {project_template_level_name: template_level.name})
    rubric_level.child_levels << rubric_sublevel

    # Current level is a sublevel with the same template
    current_level = create(:music, name: 'current sublevel', properties: {project_template_level_name: template_level.name})

    create(:rubric, level: rubric_level, lesson: lesson)
    script_level = create(
      :script_level,
      lesson: lesson,
      script: script,
      levels: [current_level]
    )

    properties = current_level.summarize_for_lab2_properties(script, script_level).stringify_keys

    assert_equal true, properties["showRubric"]
  end

  describe '#available_callouts' do
    let(:available_callouts) {level.available_callouts(script_level)}

    let(:level) {build(:level)}
    let(:script_level_callout) {build(:callout)}
    let(:script_level) {build(:script_level)}

    let(:level_is_custom) {false}
    let(:level_is_localizable) {false}

    before do
      level.stubs(:custom?).returns(level_is_custom)
      level.stubs(:should_localize?).returns(level_is_localizable)

      script_level.callouts = [script_level_callout] if script_level
    end

    it 'returns script level callouts' do
      _(available_callouts).must_equal [script_level_callout]
    end

    context 'when script level is not provided' do
      let(:script_level) {nil}

      it 'returns empty array' do
        _(available_callouts).must_equal []
      end
    end

    context 'when level is custom without callout_json' do
      let(:level_is_custom) {true}

      it 'returns empty array' do
        _(available_callouts).must_equal []
      end
    end

    context 'when level is custom with callout_json' do
      let(:level_is_custom) {true}

      let(:callout_element_id) {'expected_callout_element_id'}
      let(:callout_localization_key) {'expected_callout_localization_json'}
      let(:callout_text) {'expected_callout_text'}
      let(:callout_qtip_config) {'expected_callout_qtip_config'}
      let(:callout_on) {'expected_callout_on'}

      before do
        level.callout_json = JSON.dump(
          [
            element_id: callout_element_id,
            localization_key: callout_localization_key,
            callout_text: callout_text,
            qtip_config: callout_qtip_config,
            on: callout_on,
          ]
        )
      end

      it 'returns its callouts' do
        _(available_callouts.size).must_equal 1
        _(available_callouts.first).must_be_kind_of Callout
        assert_attributes available_callouts.first, {
          element_id: callout_element_id,
          localization_key: callout_localization_key,
          callout_text: callout_text,
          qtip_config: callout_qtip_config.to_json,
          on: callout_on,
        }
      end

      context 'if it is localizable and i18n string exists' do
        let(:level_is_localizable) {true}

        let(:callout_localization_key) {''}
        let(:callout_localized_text) {'expected_callout_localized_text'}

        before do
          I18n.backend.store_translations I18n.locale, {
            data: {
              callouts: {
                level.name => {
                  callout_localization_key => callout_localized_text
                }
              }
            }
          }
        end

        it 'returns its callout with localized text' do
          assert_attributes available_callouts.first, {
            localization_key: callout_localization_key,
            callout_text: callout_localized_text,
          }
        end
      end

      context 'if it is localizable but i18n string does not exist' do
        let(:level_is_localizable) {true}

        it 'returns callout with original text' do
          assert_attributes available_callouts.first, {
            localization_key: callout_localization_key,
            callout_text: callout_text,
          }
        end
      end
    end
  end

  test 'ui_test_partition_name? detects the "UI Test " prefix' do
    assert Level.ui_test_partition_name?('UI Test Some Level')
    assert Level.ui_test_partition_name?('ui test lowercase')
    refute Level.ui_test_partition_name?('Some Level')
    refute Level.ui_test_partition_name?('My UI Test Level')
    refute Level.ui_test_partition_name?('UI Testless')
    refute Level.ui_test_partition_name?(nil)

    assert create(:level, name: 'UI Test predicate probe').ui_test?
    refute create(:level, name: 'Regular predicate probe').ui_test?
  end

  test 'cannot rename a level across the UI Test boundary while used by a script' do
    level = create(:level, name: 'LevelTest boundary rename')
    create(:script_level, levels: [level])

    level.name = 'UI Test LevelTest boundary rename'
    refute level.valid?
    assert_includes level.errors.full_messages.first, 'UI Test'

    # renames within the same partition are unaffected
    level.reload.name = 'LevelTest boundary rename 2'
    assert level.valid?
  end

  test 'can rename a level across the UI Test boundary when not used by a script' do
    level = create(:level, name: 'LevelTest free rename')
    level.name = 'UI Test LevelTest free rename'
    assert level.valid?
  end

  test 'UI test levels cannot be created, edited, or destroyed on levelbuilder' do
    ui_test_level = create(:level, name: 'UI Test LevelTest levelbuilder guard')
    prod_level = create(:level, name: 'LevelTest levelbuilder guard')

    CDO.stubs(:rack_env).returns(:levelbuilder)
    CDO.stubs(:running_web_application?).returns(true)

    refute build(:level, name: 'UI Test LevelTest levelbuilder create').valid?

    ui_test_level.notes = 'edited'
    refute ui_test_level.valid?
    assert_includes ui_test_level.errors.full_messages.first, 'levelbuilder'

    # renaming a UI Test level to a production name is still an edit
    ui_test_level.reload.name = 'LevelTest levelbuilder rename'
    refute ui_test_level.valid?

    refute ui_test_level.reload.destroy
    refute ui_test_level.destroyed?

    # production levels are unaffected
    prod_level.notes = 'edited'
    assert prod_level.valid?
    assert prod_level.destroy
  end

  test 'standalone partition levels cannot be changed on levelbuilder, except by a seed' do
    project = create(:level, name: 'New LevelTest Levelbuilder Project')
    subproject = create(:level, name: 'LevelTest Levelbuilder Subproject')
    prod_level = create(:level, name: 'LevelTest levelbuilder standalone lock')

    CDO.stubs(:rack_env).returns(:levelbuilder)
    CDO.stubs(:running_web_application?).returns(true)

    refute build(:level, name: 'New LevelTest Levelbuilder Created Project').valid?
    project.notes = 'edited'
    refute project.valid?
    assert_includes project.errors.full_messages.first, 'levelbuilder'
    subproject.notes = 'edited'
    refute subproject.valid?, 'the lock covers levels the yml does not name'
    refute project.reload.destroy
    refute project.destroyed?
    prod_level.name = 'LevelTest levelbuilder standalone lock Subproject'
    refute prod_level.valid?, 'renaming a level into the partition is refused too'

    # a seed runs outside the web application and loads new and changed
    # levels from the repo, with validations
    CDO.stubs(:running_web_application?).returns(false)
    Level.import!([{name: 'LevelTest Levelbuilder Seeded Subproject'}])
    project.reload.notes = 'seeded'
    assert project.valid?
  end

  test 'cannot rename a level into or out of the standalone partition while attached to another level' do
    child = create(:level, name: 'LevelTest Attached Subproject')
    parent = create(:level, name: 'New LevelTest Attached Project', child_levels: [child])

    child.name = 'LevelTest Attached Plain Child'
    refute child.valid?
    assert_includes child.errors[:name].first, 'another partition'

    parent.name = 'LevelTest Attached Plain Parent'
    refute parent.valid?

    # renames within the standalone partition are unaffected
    child.reload.name = 'LevelTest Attached Renamed Subproject'
    assert child.valid?
  end
  test 'a name may match only one partition rule' do
    ['UI Test LevelTest Probe Subproject', 'ui test levelTest lowercase subproject'].each do |name|
      level = build(:level, name: name)
      refute level.valid?
      assert_includes level.errors[:name].first, 'only one partition rule'
    end

    level = create(:level, name: 'LevelTest one rule probe')
    level.name = 'UI Test LevelTest Probe Subproject'
    refute level.valid?
  end

  test 'cannot rename a level across the UI Test boundary while attached to another level' do
    child = create(:level, name: 'LevelTest attached child')
    parent = create(:level, name: 'LevelTest attached parent', child_levels: [child])

    # a child with no script_levels of its own is still pinned by its parent
    child.name = 'UI Test LevelTest attached child'
    refute child.valid?
    assert_includes child.errors[:name].first, 'UI Test'

    # and a parent is pinned by its children
    parent.name = 'UI Test LevelTest attached parent'
    refute parent.valid?
    assert_includes parent.errors[:name].first, 'UI Test'
  end
end
