require_relative '../test_helper'
require 'cdo/share_filtering'

class ShareFilteringTest < Minitest::Test
  # @param title_name [String] The name of the title of the program.
  # @param title_text [String] The text of the title of the program.
  # @return [String] A sample XML program.
  def generate_xml_program(title_name, title_text)
    '<xml><block type="when_run" deletable="false" id="whenRun">' \
      '<next><block type="studio_showTitleScreen">' \
      "<title name=\"TITLE\">#{title_name}</title>" \
      "<title name=\"TEXT\">#{title_text}</title>" \
      '</block></next></block></xml>'
  end

  # @return [String] A sample JSON program.
  def generate_json_program
    {
      "variables" => [
        {"name" => "myVar"},
        {"name" => ""},
      ],
      "blocks" => {
        "languageVersion" => 0,
        "blocks" => [
          {
            "type" => "when_run",
            "id"   => "abc123",
            "fields" => {
              "TEXT" => '"some text"'
            },
            "inputs" => {},
            "next" => {
              "block" => {
                "type" => "gamelab_comment",
                "id"   => "cmt001",
                "fields" => {
                  "COMMENT" => '<field name="C">nice comment</field>'
                },
                "inputs" => {
                  "INPUT1" => {
                    "block" => {
                      "type" => "some_block",
                      "id"   => "blk002",
                      "fields" => {
                        "TEXT" => '"inner text"'
                      },
                    },
                  }
                },
              }
            }
          }
        ]
      }
    }.to_json
  end

  def test_find_share_failure_with_email_address
    program = generate_xml_program('My Email', 'test@example.com')
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::EMAIL, 'test@example.com'),
      ShareFiltering.find_share_failure(program, 'en', 'playlab')
    )

    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::EMAIL, 'test@example.com'),
      assert_raises(PIIFilterException) do
        ShareFiltering.find_share_failure(program, 'en', 'playlab', exceptions: true)
      end.share_failure
    )
  end

  def test_find_share_failure_temporarily_ignores_street_address
    program = generate_xml_program(
      'My Street Address',
      '1600 Pennsylvania Ave NW, Washington, DC 20500'
    )
    assert_nil ShareFiltering.find_share_failure(program, 'en', 'playlab')
    assert_nil ShareFiltering.find_share_failure(program, 'en', 'playlab', exceptions: true)
  end

  def test_find_share_failure_with_phone_number
    program = generate_xml_program('My Phone Number', '123-456-7890')
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PHONE, '123-456-7890'),
      ShareFiltering.find_share_failure(program, 'en', 'playlab')
    )

    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PHONE, '123-456-7890'),
      assert_raises(PIIFilterException) do
        ShareFiltering.find_share_failure(program, 'en', 'playlab', exceptions: true)
      end.share_failure
    )
  end

  def test_find_share_failure_with_profanity
    WebPurify.stubs(:find_potential_profanities).returns(['damn'])

    program = generate_xml_program('My Profanity', 'damn')
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'damn'),
      ShareFiltering.find_share_failure(program, 'en', 'playlab')
    )

    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'damn'),
      assert_raises(ProfanityFilterException) do
        ShareFiltering.find_share_failure(program, 'en', 'playlab', exceptions: true)
      end.share_failure
    )
  end

  def test_profanity_with_italian_edge_case
    # "fu" is a past-tense "to be" in Italian, but should be blocked
    # as profanity in English.  WebPurify doesn't support this, so we
    # have custom filtering that takes locale into account for this word.
    program = generate_xml_program('My Custom Profanity', 'fu')
    innocent_program = generate_xml_program('My Innocent Program', 'funny tofu')

    # Stub WebPurify because we expect our custom blocking to handle this case.
    WebPurify.stubs(:find_potential_profanities).returns(nil)

    # Blocked in English
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'fu'),
      ShareFiltering.find_share_failure(program, 'en', 'playlab')
    )

    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'fu'),
      assert_raises(ProfanityFilterException) do
        ShareFiltering.find_share_failure(program, 'en', 'playlab', exceptions: true)
      end.share_failure
    )

    # But the innocent program is fine
    assert_nil(
      ShareFiltering.find_share_failure(innocent_program, 'en', 'playlab')
    )

    # Should not raise an exception
    ShareFiltering.find_share_failure(innocent_program, 'en', 'playlab', exceptions: true)

    # Blocked in Spanish
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'fu'),
      ShareFiltering.find_share_failure(program, 'es', 'playlab')
    )

    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'fu'),
      assert_raises(ProfanityFilterException) do
        ShareFiltering.find_share_failure(program, 'es', 'playlab', exceptions: true)
      end.share_failure
    )

    # Allowed in Italian
    assert_nil(
      ShareFiltering.find_share_failure(program, 'it', 'playlab')
    )

    # Should not raise an exception
    ShareFiltering.find_share_failure(program, 'it', 'playlab', exceptions: true)
  end

  def test_profanity_with_swedish_edge_case
    # "fick" means "got" in Swedish, but should be blocked
    # as profanity in English.  WebPurify doesn't support this, so we
    # have custom filtering that takes locale into account for this word.
    questionable_program = generate_xml_program('My Custom Profanity', 'fick')
    innocent_program = generate_xml_program('My Innocent Program', 'fickle')

    # Stub WebPurify because we expect our custom blocking to handle this case.
    WebPurify.stubs(:find_potential_profanities).returns(nil)

    # Blocked in English
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'fick'),
      ShareFiltering.find_share_failure(questionable_program, 'en', 'playlab')
    )

    # But the innocent program is fine
    assert_nil(
      ShareFiltering.find_share_failure(innocent_program, 'en', 'playlab')
    )

    # Blocked in Italian
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'fick'),
      ShareFiltering.find_share_failure(questionable_program, 'it', 'playlab')
    )

    # Allowed in Swedish
    assert_nil(
      ShareFiltering.find_share_failure(questionable_program, 'sv', 'playlab')
    )
  end

  def test_find_share_failure_for_non_filtered_project_types
    program = '<xml><block type=\"controls_repeat\">' \
      '<title name=\"TIMES\">4</title><statement name=\"DO\">' \
      '<block type=\"draw_move_by_constant\">' \
      '<title name=\"DIR\">moveForward</title>' \
      '<title name=\"VALUE\">100</title><next>' \
      '<block type=\"draw_turn_by_constant_restricted\">' \
      '<title name=\"DIR\">turnRight</title>' \
      '<title name=\"VALUE\">90</title></block></next></block></statement>' \
      '</block></xml>'
    assert_nil ShareFiltering.find_share_failure(program, 'en', 'gamelab')
  end

  def test_find_share_failure_for_playlab_without_user_text_indicators
    program = '<xml><block type="when_run" deletable="false"><next>' \
      '<block type="studio_showTitleScreen"></block></next></block></xml>'
    assert_nil ShareFiltering.find_share_failure(program, 'en', 'playlab')
  end

  def test_find_name_failure_calls_find_failure
    text = 'project title'
    locale = 'en'
    ShareFiltering.expects(:find_failure).with(text, locale, {}, exceptions: false).returns nil
    assert_nil ShareFiltering.find_name_failure(text, locale)
  end

  def test_clean_text_value_helper_function
    # Field-tagged value
    wrapped = '<field name="TITLE">"hello world"</field>'
    assert_equal 'hello world', ShareFiltering.clean_text_value(wrapped)

    # No field tag, just quotes
    simple_string = '"just some text"'
    assert_equal 'just some text', ShareFiltering.clean_text_value(simple_string)

    # Non-string or nil
    assert_nil ShareFiltering.clean_text_value(nil)
    assert_nil ShareFiltering.clean_text_value(123)
  end

  def test_extract_text_blockly_helper_function
    json = generate_json_program
    texts = ShareFiltering.extract_text_blockly(json)

    # should strip quotes around the TEXT fields
    assert_includes texts, 'some text'
    assert_includes texts, 'inner text'
    # no duplicates
    assert_equal texts.uniq, texts
    # should have exactly two entries
    assert_equal 2, texts.length
  end

  def test_should_filter_program_check_project_type
    Gatekeeper.stubs(:allows).with('webpurify', default: true).returns(true)
    # 'gamelab' is not in FILTERED_PROJECT_TYPES
    json_program_with_indicator = generate_json_program
    assert_equal false, ShareFiltering.should_filter_program(json_program_with_indicator, 'gamelab')
    assert_equal true, ShareFiltering.should_filter_program(json_program_with_indicator, 'poetry')
  end

  def test_should_filter_program_playlab_only_with_indicator
    Gatekeeper.stubs(:allows).with('webpurify', default: true).returns(true)
    indicator = ShareFiltering::BLOCKLY_TEXT_FIELDS.first

    # no indicator in program
    no_indicator = "<xml><block type=\"studio_showTitleScreen\"/></xml>"
    assert_equal false, ShareFiltering.should_filter_program(no_indicator, 'playlab')

    # has an indicator somewhere
    with_indicator = "<xml><field name=\"FNAME\">#{indicator}</field></xml>"
    assert_equal true,
      ShareFiltering.should_filter_program(with_indicator, 'playlab')
  end

  # @return [Hash] A sample Sketch Lab (React Flow) source, as parsed from
  #   the 'source' field of main.json.
  def generate_sketchlab_source(label: 'shape label', text: 'text node text', alt_text: 'image alt text')
    {
      'nodes' => [
        {
          'id' => 'shape1',
          'type' => 'shape',
          'position' => {'x' => 0, 'y' => 0},
          'data' => {'shapeType' => 'rectangle', 'label' => label, 'backgroundColor' => '#fff'},
        },
        {
          'id' => 'text1',
          'type' => 'text',
          'position' => {'x' => 10, 'y' => 10},
          'data' => {'text' => text, 'fontColor' => '#000'},
        },
        {
          'id' => 'image1',
          'type' => 'image',
          'position' => {'x' => 20, 'y' => 20},
          'data' => {'src' => 'https://example.org/cat.png', 'altText' => alt_text},
        },
        {
          'id' => 'anchor1',
          'type' => 'lineAnchor',
          'position' => {'x' => 30, 'y' => 30},
          'data' => {},
        },
      ],
      'edges' => [
        {'id' => 'edge1', 'source' => 'shape1', 'target' => 'text1', 'data' => {'rotation' => 0}},
      ],
      'viewport' => {'x' => 0, 'y' => 0, 'zoom' => 1},
    }
  end

  def test_find_share_failure_sketchlab_email_in_text_node
    source = generate_sketchlab_source(text: 'write to test@example.com')
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::EMAIL, 'test@example.com'),
      ShareFiltering.find_share_failure(source, 'en', 'sketchlab')
    )

    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::EMAIL, 'test@example.com'),
      assert_raises(PIIFilterException) do
        ShareFiltering.find_share_failure(source, 'en', 'sketchlab', exceptions: true)
      end.share_failure
    )
  end

  def test_find_share_failure_sketchlab_phone_in_label
    source = generate_sketchlab_source(label: 'call 123-456-7890')
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PHONE, '123-456-7890'),
      ShareFiltering.find_share_failure(source, 'en', 'sketchlab')
    )
  end

  def test_find_share_failure_sketchlab_profanity_in_alt_text
    WebPurify.stubs(:find_potential_profanities).returns(['damn'])

    source = generate_sketchlab_source(alt_text: 'damn')
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'damn'),
      ShareFiltering.find_share_failure(source, 'en', 'sketchlab')
    )

    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'damn'),
      assert_raises(ProfanityFilterException) do
        ShareFiltering.find_share_failure(source, 'en', 'sketchlab', exceptions: true)
      end.share_failure
    )
  end

  def test_find_share_failure_sketchlab_clean_source_returns_nil
    WebPurify.stubs(:find_potential_profanities).returns(nil)

    source = generate_sketchlab_source
    assert_nil ShareFiltering.find_share_failure(source, 'en', 'sketchlab')
  end

  def test_find_share_failure_sketchlab_empty_source_skips_filters
    ProfanityFilter.expects(:find_potential_profanity).never
    RegexpUtils.expects(:find_potential_email).never

    source = {'nodes' => [], 'edges' => [], 'viewport' => {'x' => 0, 'y' => 0, 'zoom' => 1}}
    assert_nil ShareFiltering.find_share_failure(source, 'en', 'sketchlab')
  end

  def test_extract_text_sketchlab_collects_all_text_fields
    source = generate_sketchlab_source
    assert_equal(
      ['shape label', 'text node text', 'image alt text'],
      ShareFiltering.extract_text_sketchlab(source)
    )
  end

  def test_extract_text_sketchlab_accepts_json_string
    source = generate_sketchlab_source
    assert_equal(
      ['shape label', 'text node text', 'image alt text'],
      ShareFiltering.extract_text_sketchlab(source.to_json)
    )
  end

  def test_extract_text_sketchlab_skips_blank_and_non_string_values
    source = {
      'nodes' => [
        {'id' => 'a', 'type' => 'shape', 'data' => {'label' => '   '}},
        {'id' => 'b', 'type' => 'text', 'data' => {'text' => 42}},
        {'id' => 'c', 'type' => 'image', 'data' => {'altText' => 'kept'}},
      ],
      'edges' => [],
    }
    assert_equal ['kept'], ShareFiltering.extract_text_sketchlab(source)
  end

  def test_extract_text_sketchlab_deduplicates
    source = {
      'nodes' => [
        {'id' => 'a', 'type' => 'text', 'data' => {'text' => 'same'}},
        {'id' => 'b', 'type' => 'text', 'data' => {'text' => 'same'}},
      ],
    }
    assert_equal ['same'], ShareFiltering.extract_text_sketchlab(source)
  end

  def test_extract_text_sketchlab_robust_to_malformed_input
    assert_equal [], ShareFiltering.extract_text_sketchlab(nil)
    assert_equal [], ShareFiltering.extract_text_sketchlab(42)
    assert_equal [], ShareFiltering.extract_text_sketchlab([])
    assert_equal [], ShareFiltering.extract_text_sketchlab('not json {{{')
    assert_equal [], ShareFiltering.extract_text_sketchlab({})
    assert_equal [], ShareFiltering.extract_text_sketchlab({'nodes' => 'oops'})
    assert_equal [], ShareFiltering.extract_text_sketchlab({'nodes' => [nil, 'oops', {'id' => 'a'}, {'id' => 'b', 'data' => 'oops'}]})
  end

  def test_extract_text_sketchlab_ignores_legacy_excalidraw_sources
    legacy = {
      'elements' => [
        {'type' => 'text', 'text' => 'legacy text'},
        {'type' => 'rectangle'},
      ],
    }
    assert_equal [], ShareFiltering.extract_text_sketchlab(legacy)
  end

  def test_should_filter_program_sketchlab
    Gatekeeper.stubs(:allows).with('webpurify', default: true).returns(true)
    # Hash programs must not crash the blockly field-name regex pre-check.
    assert_equal true, ShareFiltering.should_filter_program(generate_sketchlab_source, 'sketchlab')

    Gatekeeper.stubs(:allows).with('webpurify', default: true).returns(false)
    assert_equal false, ShareFiltering.should_filter_program(generate_sketchlab_source, 'sketchlab')
  end

  def test_hash_program_with_blockly_type_is_unfilterable_not_an_error
    Gatekeeper.stubs(:allows).with('webpurify', default: true).returns(true)

    assert_equal false, ShareFiltering.should_filter_program(generate_sketchlab_source, 'spritelab')
    assert_nil ShareFiltering.find_share_failure(generate_sketchlab_source, 'en', 'spritelab')
  end

  # @return [Hash] a Quest Builder project as main.json holds it: a program
  #   for each scene, beside a top-level one that holds only starting code.
  def generate_quest_builder_project(say: 'Hello!', title: 'You win!', scene_name: 'Scene 2', variable: nil)
    program = lambda do |field, text|
      {
        'blocks' => {
          'languageVersion' => 0,
          'blocks' => [
            {
              'type' => 'spritelab2_whenRun',
              'next' => {
                'block' => {
                  'type' => 'some_block',
                  'fields' => {field => text, 'ANIMATION' => '<field name="ANIMATION">"Sprite 1"</field>'},
                },
              },
            },
          ],
        },
      }
    end
    {
      'animations' => {'orderedKeys' => [], 'propsByKey' => {}},
      'source' => program.call('SPEECH', 'starting code'),
      'scenes' => [
        {'id' => 'scene-1', 'name' => 'Scene 1', 'source' => program.call('SPEECH', say)},
        {
          'id' => 'second-scene',
          'name' => scene_name,
          'source' => program.call('TEXT', title).merge(variable ? {'variables' => [{'name' => variable, 'id' => 'v1'}]} : {}),
        },
      ],
    }
  end

  def test_extract_text_quest_builder_reads_the_block_text_of_every_scene
    assert_equal(
      ['Hello!', 'You win!'],
      ShareFiltering.extract_text_quest_builder(generate_quest_builder_project)
    )
  end

  def test_extract_text_quest_builder_leaves_out_scene_names_and_variable_names
    project = generate_quest_builder_project(scene_name: 'call 123-456-7890', variable: 'test@example.com')
    assert_equal ['Hello!', 'You win!'], ShareFiltering.extract_text_quest_builder(project)
    assert_nil ShareFiltering.find_pii_failure(ShareFiltering.extract_text_quest_builder(project).join(' '))
  end

  def test_extract_text_quest_builder_reads_scenes_saved_inside_source
    project = generate_quest_builder_project
    saved_scenes = project['scenes'].map {|scene| scene.except('source').merge('workspace' => scene['source'])}
    inside = project.except('scenes').merge('source' => {'scenes' => saved_scenes})
    assert_equal ['Hello!', 'You win!'], ShareFiltering.extract_text_quest_builder(inside)
  end

  def test_extract_text_quest_builder_prefers_scenes_inside_source
    project = generate_quest_builder_project
    both = project.merge('source' => {'scenes' => [project['scenes'].last]})
    assert_equal ['You win!'], ShareFiltering.extract_text_quest_builder(both)
  end

  def test_extract_text_quest_builder_reads_source_not_workspace_of_a_scene_beside_source
    project = generate_quest_builder_project
    project['scenes'].each {|scene| scene['workspace'] = {}}
    assert_equal ['Hello!', 'You win!'], ShareFiltering.extract_text_quest_builder(project)
  end

  def test_extract_text_quest_builder_reads_workspace_not_source_of_a_scene_inside_source
    project = generate_quest_builder_project
    scene = project['scenes'].first.merge('workspace' => project['scenes'].last['source'])
    inside = project.except('scenes').merge('source' => {'scenes' => [scene]})
    assert_equal ['You win!'], ShareFiltering.extract_text_quest_builder(inside)
  end

  def test_extract_text_quest_builder_reads_the_top_level_source_of_a_file_with_no_scenes
    program = generate_quest_builder_project['source']
    assert_equal ['starting code'], ShareFiltering.extract_text_quest_builder({'source' => program})
    assert_equal ['starting code'], ShareFiltering.extract_text_quest_builder({'source' => program, 'scenes' => []})
  end

  def test_find_share_failure_quest_builder_with_no_text_skips_filters
    ProfanityFilter.expects(:find_potential_profanity).never
    RegexpUtils.expects(:find_potential_email).never

    project = {'scenes' => [{'id' => 'scene-1', 'name' => 'Scene 1', 'source' => {'blocks' => {'blocks' => [{'type' => 'spritelab2_whenRun'}]}}}]}
    assert_nil ShareFiltering.find_share_failure(project, 'en', 'quest_builder')
  end

  def test_extract_text_quest_builder_accepts_json_string
    assert_equal(
      ['Hello!', 'You win!'],
      ShareFiltering.extract_text_quest_builder(generate_quest_builder_project.to_json)
    )
  end

  def test_extract_text_quest_builder_reads_a_stack_deeper_than_the_default_json_limit
    deepest = {'type' => 'some_block', 'fields' => {'SPEECH' => 'at the bottom'}}
    stack = (1..120).inject(deepest) {|below, _| {'type' => 'some_block', 'next' => {'block' => below}}}
    project = {'scenes' => [{'name' => 'Scene 1', 'source' => {'blocks' => {'blocks' => [stack]}}}]}
    assert_equal(
      ['at the bottom'],
      ShareFiltering.extract_text_quest_builder(project.to_json(max_nesting: false))
    )
  end

  def test_extract_text_quest_builder_robust_to_malformed_input
    assert_equal [], ShareFiltering.extract_text_quest_builder(nil)
    assert_equal [], ShareFiltering.extract_text_quest_builder(42)
    assert_equal [], ShareFiltering.extract_text_quest_builder([])
    assert_equal [], ShareFiltering.extract_text_quest_builder('not json {{{')
    assert_equal [], ShareFiltering.extract_text_quest_builder({})
    assert_equal [], ShareFiltering.extract_text_quest_builder({'source' => 'oops', 'scenes' => 'oops'})
    assert_equal [], ShareFiltering.extract_text_quest_builder({'scenes' => [nil, 'oops', {'source' => {'blocks' => 'oops'}}, {'source' => {'blocks' => {'blocks' => 'oops'}}}]})
  end

  def test_find_share_failure_quest_builder_email_in_a_later_scene
    project = generate_quest_builder_project(title: 'write to test@example.com')
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::EMAIL, 'test@example.com'),
      ShareFiltering.find_share_failure(project, 'en', 'quest_builder')
    )
  end

  def test_find_share_failure_skips_a_project_type_turned_off_in_dcdo
    project = generate_quest_builder_project(title: 'write to test@example.com')
    DCDO.set('share_filtering_disabled_project_types', ['quest_builder'])
    assert_nil ShareFiltering.find_share_failure(project, 'en', 'quest_builder')
    # Other labs are still filtered.
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::EMAIL, 'test@example.com'),
      ShareFiltering.find_share_failure(generate_sketchlab_source(text: 'test@example.com'), 'en', 'sketchlab')
    )
  ensure
    DCDO.set('share_filtering_disabled_project_types', nil)
  end

  def test_find_share_failure_quest_builder_profanity_in_a_say_block
    WebPurify.stubs(:find_potential_profanities).returns(['damn'])

    project = generate_quest_builder_project(say: 'damn')
    assert_equal(
      ShareFailure.new(ShareFiltering::FailureType::PROFANITY, 'damn'),
      ShareFiltering.find_share_failure(project, 'en', 'quest_builder')
    )
  end

  def test_find_share_failure_quest_builder_clean_project_returns_nil
    WebPurify.stubs(:find_potential_profanities).returns(nil)

    assert_nil ShareFiltering.find_share_failure(generate_quest_builder_project, 'en', 'quest_builder')
  end

  def test_whole_project_type
    assert_equal true, ShareFiltering.whole_project_type?('quest_builder')
    assert_equal false, ShareFiltering.whole_project_type?('sketchlab')
    assert_equal false, ShareFiltering.whole_project_type?(nil)
  end

  # Tests for ShareFiltering.extract_text_from_js
  # These tests cover expected extraction behavior.

  def test_extract_text_from_js_returns_empty_for_nil
    assert_equal '', ShareFiltering.extract_text_from_js(nil)
  end

  def test_extract_text_from_js_returns_empty_for_empty_string
    assert_equal '', ShareFiltering.extract_text_from_js('')
  end

  def test_extract_text_from_js_extracts_identifiers
    assert_equal 'var myVar', ShareFiltering.extract_text_from_js('var myVar = 1;')
  end

  def test_extract_text_from_js_extracts_single_line_comment_text
    assert_equal(
      'this is a comment',
      ShareFiltering.extract_text_from_js('// this is a comment')
    )
  end

  def test_extract_text_from_js_single_line_comment_strips_leading_slashes
    assert_equal(
      'note about code',
      ShareFiltering.extract_text_from_js('//   note about code')
    )
  end

  def test_extract_text_from_js_single_line_comment_replaces_syntax_chars_for_tokenization
    # Punctuation in comments is turned into spaces
    # so downstream profanity filters do not glue words across (), [], ;, etc.
    assert_equal(
      'foo a b   arr 0    x   y',
      ShareFiltering.extract_text_from_js('// foo(a,b); arr[0] < x > y')
    )
  end

  def test_extract_text_from_js_extracts_multi_line_comment_text
    assert_equal(
      "hello\nworld",
      ShareFiltering.extract_text_from_js("/* hello\nworld */")
    )
  end

  def test_extract_text_from_js_multi_line_comment_strips_delimiters_and_syntax_chars
    assert_equal(
      'see  foo bar',
      ShareFiltering.extract_text_from_js('/* see: foo(bar); */')
    )
  end

  def test_extract_text_from_js_extracts_string_literal_content
    assert_equal(
      'hello world var',
      ShareFiltering.extract_text_from_js('var x = "hello world";')
    )
  end

  def test_extract_text_from_js_separates_function_name_and_param
    # Key regression: `totals(hit)` must NOT become "totalshit" after syntax stripping.
    assert_equal(
      'function totals hits return hit',
      ShareFiltering.extract_text_from_js('function totals(hits) { return hit; }')
    )
  end

  def test_extract_text_from_js_no_false_positive_from_adjacent_string_literals
    # `"shi"+"ts"` must not become "shits" after syntax stripping.
    assert_equal(
      'shi ts var',
      ShareFiltering.extract_text_from_js('var x = "shi"+"ts";')
    )
  end

  def test_extract_text_from_js_excludes_single_char_identifiers
    # Single-character identifiers are too noisy to be useful.
    assert_equal(
      'for var',
      ShareFiltering.extract_text_from_js('for (var i = 0; i < 10; i++) {}')
    )
  end

  # ShareFiltering.share_filter_text_from_library_request_body — used by files_api libraries PUT.
  def sample_app_lab_library_hash_for_share_filter
    {
      'name' => 'Remix',
      'description' => 'demo',
      'functions' => ['battingAverage'],
      'dropletConfig' => [
        {
          'func' => 'battingAverage',
          'category' => 'Functions',
          'comment' => 'Returns batting average',
          'type' => 'either',
          'params' => ['hits', 'atBats'],
          'paletteParams' => ['hits', 'atBats'],
        },
      ],
      'source' => 'function battingAverage(hits, atBats) { return hits / atBats; }',
    }
  end

  def test_share_filter_text_from_library_request_body_app_lab_json_skips_droplet_config
    library_hash = sample_app_lab_library_hash_for_share_filter
    body = JSON.generate(library_hash)
    expected =
      'function battingAverage hits atBats return hits atBats Remix demo'
    assert_equal expected, ShareFiltering.share_filter_text_from_library_request_body(body)
  end

  def test_share_filter_text_from_library_request_body_double_encoded_json
    library_hash = sample_app_lab_library_hash_for_share_filter
    inner = JSON.generate(library_hash)
    body = JSON.generate(inner)
    expected =
      'function battingAverage hits atBats return hits atBats Remix demo'
    assert_equal expected, ShareFiltering.share_filter_text_from_library_request_body(body)
  end

  def test_share_filter_text_from_library_request_body_nil_optional_fields
    library_hash = {
      'name' => 'N',
      'source' => 'function f() {}',
    }
    body = JSON.generate(library_hash)
    assert_equal 'function N', ShareFiltering.share_filter_text_from_library_request_body(body)
  end

  def test_share_filter_text_from_library_request_body_invalid_json_returns_raw
    body = 'not json {{{'
    assert_equal body, ShareFiltering.share_filter_text_from_library_request_body(body)
  end

  def test_share_filter_text_from_library_request_body_non_library_json_returns_raw
    body = JSON.generate('library' => 'x')
    assert_equal body, ShareFiltering.share_filter_text_from_library_request_body(body)
  end
end
