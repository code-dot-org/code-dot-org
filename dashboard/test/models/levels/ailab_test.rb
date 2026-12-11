require 'test_helper'

class AilabTest < ActiveSupport::TestCase
  test 'non_blockly_puzzle_level_options returns translated dynamic_instructions when necessary' do
    level = create(:ailab, name: 'ailab_test')
    dynamic_instructions = {
      "selectDataset" => "Original selectDataset",
      "uploadedDataset" => "Original uploadedDataset",
      "selectedDataset" => "Original selectedDataset",
      "dataDisplayLabel" => "Original dataDisplayLabel",
      "dataDisplayFeatures" => "Original dataDisplayFeatures",
      "selectedFeatureNumerical" => "Original selectedFeatureNumerical",
      "selectedFeatureCategorical" => "Original selectedFeatureCategorical",
      "trainModel" => "Original trainModel",
      "generateResults" => "Original generateResults",
      "results" => "Original results",
      "resultsDetails" => "Original resultsDetails",
      "saveModel" => "Original saveModel",
      "modelSummary" => "Original modelSummary"
    }

    level.dynamic_instructions = JSON.dump(dynamic_instructions)
    translated_dynamic_instructions = Hash.new
    dynamic_instructions.each do |k, v|
      translated_dynamic_instructions[k] = v.sub 'Original', 'Translated'
    end

    test_locale = :'te-ST'
    I18n.locale = test_locale
    custom_i18n = {
      "data" => {
        "dynamic_instructions" => {
          "ailab_test" => translated_dynamic_instructions
        }
      }
    }

    I18n.backend.store_translations test_locale, custom_i18n

    options = level.non_blockly_puzzle_level_options
    # The option keys are camelized for the frontend
    assert_equal options['dynamicInstructions'], JSON.dump(translated_dynamic_instructions)
  end

  test 'lab2 level is valid with exactly one known dataset' do
    level = build(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"], "hideSave": true}')
    assert level.valid?, level.errors.full_messages.join(', ')
  end

  test 'lab2 level without a dataset lets students choose one' do
    ['', '{"hideSave": true}', '{"datasets": []}', '{"hideSelectLabel": false}'].each do |mode|
      level = build(:ailab, uses_lab2: 'true', mode: mode)
      assert level.valid?, "expected mode #{mode.inspect} to be valid: #{level.errors.full_messages.join(', ')}"
    end
  end

  test 'lab2 level lists at most one known dataset' do
    ['{"datasets": ["zoo", "heart"]}', '{"datasets": ["nope"]}', '{"datasets": "zoo"}'].each do |mode|
      level = build(:ailab, uses_lab2: 'true', mode: mode)
      refute level.valid?, "expected mode #{mode.inspect} to be invalid"
      assert_equal ['must select no more than one known dataset.'], level.errors[:mode]
    end
  end

  test 'lab2 level mode must be a JSON object' do
    ["{'datasets': ['zoo']}", '["zoo"]'].each do |mode|
      level = build(:ailab, uses_lab2: 'true', mode: mode)
      refute level.valid?, "expected mode #{mode.inspect} to be invalid"
      assert_equal ['must be a JSON object.'], level.errors[:mode]
    end
  end

  test 'lab2 level without a dataset cannot set its columns' do
    [{label: 'animal'}, {datasets: [], features: ['legs']}, {hideSelectLabel: true}, {lockFeatures: true}, {idColumn: 'name'}].each do |mode|
      level = build(:ailab, uses_lab2: 'true', mode: mode.to_json)
      refute level.valid?, "expected mode #{mode.inspect} to be invalid"
      assert_equal ['must select a dataset to choose, lock, or pretrain on its columns.'], level.errors[:mode]
    end
  end

  test 'lab2 level keeps its id column out of the label and features' do
    id_column_mode = {datasets: ['zoo'], idColumn: 'Animal Name'}
    assert build(:ailab, uses_lab2: 'true', mode: id_column_mode.merge(label: 'Class', features: ['Legs']).to_json).valid?

    [{label: 'Animal Name'}, {features: ['Legs', 'Animal Name']}].each do |change|
      level = build(:ailab, uses_lab2: 'true', mode: id_column_mode.merge(change).to_json)
      refute level.valid?, "expected #{change.inspect} with the id column to be invalid"
      assert_equal ['cannot use the id column as the label or a feature.'], level.errors[:mode]
    end
  end

  test 'lab2 level accepts a required accuracy from 0 to 100' do
    [0, 70, 99.5, 100].each do |accuracy|
      level = build(:ailab, uses_lab2: 'true', mode: {datasets: ['zoo'], requireAccuracy: accuracy}.to_json)
      assert level.valid?, "expected requireAccuracy #{accuracy.inspect} to be valid: #{level.errors.full_messages.join(', ')}"
    end
  end

  test 'lab2 level rejects a required accuracy outside 0 to 100' do
    [-5, 150, '70', true, nil].each do |accuracy|
      level = build(:ailab, uses_lab2: 'true', mode: {datasets: ['zoo'], requireAccuracy: accuracy}.to_json)
      refute level.valid?, "expected requireAccuracy #{accuracy.inspect} to be invalid"
      assert_equal ['must have a required accuracy from 0 to 100.'], level.errors[:mode]
    end
  end

  test 'lab2 level tests on a whole number of rows or a percentage of them' do
    [{count: 1}, {count: 30}, {percent: 0.5}, {percent: 25}, {percent: 99.5}].each do |test_rows|
      level = build(:ailab, uses_lab2: 'true', mode: {datasets: ['zoo'], testRows: test_rows}.to_json)
      assert level.valid?, "expected testRows #{test_rows.inspect} to be valid: #{level.errors.full_messages.join(', ')}"
    end
  end

  test 'lab2 level rejects test rows that are not one count or percentage in range' do
    [{count: 0}, {count: 2.5}, {count: '5'}, {percent: 0}, {percent: 100}, {count: 5, percent: 10}, {}, {rows: 5}, 5, nil].each do |test_rows|
      level = build(:ailab, uses_lab2: 'true', mode: {datasets: ['zoo'], testRows: test_rows}.to_json)
      refute level.valid?, "expected testRows #{test_rows.inspect} to be invalid"
      assert_equal ['must test on a whole number of rows of at least 1, or a percentage of rows above 0 and below 100.'], level.errors[:mode]
    end
  end

  test 'lab2 level pretrains only on a locked label and features, with no random rows or required accuracy' do
    pretrained = {datasets: ['zoo'], pretrained: true, hideSelectLabel: true, lockFeatures: true, reserveLastRows: true, label: 'Type', features: ['Legs']}
    assert build(:ailab, uses_lab2: 'true', mode: pretrained.to_json).valid?

    no_columns = 'must choose a label and features when pretrained.'
    no_locks = 'must lock the label and features when pretrained.'
    [
      [{label: nil}, no_columns], [{label: ''}, no_columns], [{features: nil}, no_columns], [{features: []}, no_columns], [{features: 'Legs'}, no_columns], [{features: ['Type']}, no_columns],
      [{hideSelectLabel: nil}, no_locks], [{lockFeatures: nil}, no_locks],
      [{reserveLastRows: nil}, 'must test on the last rows when pretrained.'], [{reserveLastRows: false}, 'must test on the last rows when pretrained.'],
      [{requireAccuracy: 70}, 'cannot require an accuracy when pretrained.'],
    ].each do |change, error|
      level = build(:ailab, uses_lab2: 'true', mode: pretrained.merge(change).compact.to_json)
      refute level.valid?, "expected pretraining with #{change.inspect} to be invalid"
      assert_equal [error], level.errors[:mode]
    end
  end

  test 'lab2 level hides the dataset view only when pretrained' do
    pretrained = {datasets: ['zoo'], pretrained: true, hideSelectLabel: true, lockFeatures: true, reserveLastRows: true, label: 'Type', features: ['Legs']}
    assert build(:ailab, uses_lab2: 'true', mode: pretrained.merge(hideDatasetView: true).to_json).valid?

    level = build(:ailab, uses_lab2: 'true', mode: {datasets: ['zoo'], hideDatasetView: true}.to_json)
    refute level.valid?
    assert_equal ['cannot hide the dataset view unless pretrained.'], level.errors[:mode]
  end

  test 'lab2 level hides the testing view only without pretraining or a required accuracy' do
    assert build(:ailab, uses_lab2: 'true', mode: {datasets: ['zoo'], hideTestingView: true}.to_json).valid?

    pretrained = {datasets: ['zoo'], pretrained: true, hideSelectLabel: true, lockFeatures: true, reserveLastRows: true, label: 'Type', features: ['Legs']}
    level = build(:ailab, uses_lab2: 'true', mode: pretrained.merge(hideTestingView: true).to_json)
    refute level.valid?
    assert_equal ['cannot hide the testing view when pretrained.'], level.errors[:mode]

    level = build(:ailab, uses_lab2: 'true', mode: {datasets: ['zoo'], hideTestingView: true, requireAccuracy: 70}.to_json)
    refute level.valid?
    assert_equal ['cannot require an accuracy when the testing view is hidden.'], level.errors[:mode]
  end

  test 'lab2 level derives validations from requireAccuracy' do
    level = build(:ailab, uses_lab2: 'true', mode: {datasets: ['zoo'], requireAccuracy: 70}.to_json)
    met, unmet = level.get_validations
    assert_equal [{'name' => 'ACCURACY_AT_LEAST', 'value' => 70}], met['conditions']
    assert met['next']
    assert_equal 'Train a model with at least 70% accuracy to continue.', unmet['message']
    refute unmet['next']
    assert level.validated?
  end

  test 'lab2 level without a positive requireAccuracy has no validations' do
    [{datasets: ['zoo']}, {datasets: ['zoo'], requireAccuracy: 0}].each do |mode|
      level = build(:ailab, uses_lab2: 'true', mode: mode.to_json)
      assert_nil level.get_validations
      refute level.validated?
    end
  end

  test 'legacy level has no validations' do
    level = build(:ailab, mode: {requireAccuracy: 70}.to_json)
    assert_nil level.get_validations
  end

  test 'lab2 level is channel backed' do
    level = build(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}')
    assert level.channel_backed?
  end

  test 'legacy level is not channel backed' do
    level = build(:ailab, mode: '{"hideSave": true}')
    refute level.channel_backed?
  end

  test 'legacy level does not require a dataset' do
    [nil, 'false'].each do |uses_lab2|
      level = build(:ailab, uses_lab2: uses_lab2, mode: '{"hideSave": true}')
      assert level.valid?, level.errors.full_messages.join(', ')
    end
  end

  test 'dataset_ids reads the ailab package manifest' do
    assert_includes Ailab.dataset_ids, 'zoo'
    assert_includes Ailab.dataset_ids, 'shapes_v1_toy'
  end

  test 'levels_by_dataset_id finds the lab2 and legacy levels that name each dataset in one query' do
    lab2_level = create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}')
    legacy_level = create(:ailab, mode: '{"datasets": ["zoo", "shapes_v1_toy"]}')
    students_choose_level = create(:ailab, uses_lab2: 'true', mode: '{"hideSave": true}')

    levels = nil
    assert_queries(1) {levels = Ailab.levels_by_dataset_id}
    assert_includes levels['zoo'], lab2_level
    assert_includes levels['zoo'], legacy_level
    assert_includes levels['shapes_v1_toy'], legacy_level
    refute_includes levels.values.flatten, students_choose_level
  end

  test 'levels_offering_any_dataset finds the lab2 levels that name no dataset' do
    students_choose_level = create(:ailab, uses_lab2: 'true', mode: '{"hideSave": true}')
    create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}')
    legacy_level = create(:ailab, mode: '{}')

    levels = Ailab.levels_offering_any_dataset
    assert_includes levels, students_choose_level
    refute_includes levels, legacy_level
    assert levels.all?(&:offers_any_dataset?)
  end

  test 'lab2 level can use a dataset that a levelbuilder saved' do
    with_stored_datasets('birds') do
      level = build(:ailab, uses_lab2: 'true', mode: '{"datasets": ["birds"]}')
      assert level.valid?, level.errors.full_messages.join(', ')
    end
  end

  test 'lab2 properties carry the saved dataset that the mode names' do
    with_stored_datasets('birds', 'cats') do
      level = build(:ailab, uses_lab2: 'true', mode: '{"datasets": ["birds"]}')
      assert_equal [AilabDatasets.stored('birds')], level.summarize_for_lab2_properties(nil)[:storedDatasets]
    end
  end

  test 'lab2 properties carry every saved dataset when students choose the dataset' do
    with_stored_datasets('birds', 'cats') do
      level = build(:ailab, uses_lab2: 'true', mode: '{"hideSave": true}')
      assert_equal AilabDatasets.stored_entries, level.summarize_for_lab2_properties(nil)[:storedDatasets]
    end
  end

  test 'lab2 properties leave out storedDatasets when the level needs no saved dataset' do
    with_stored_datasets do
      students_choose = build(:ailab, uses_lab2: 'true', mode: '{"hideSave": true}')
      refute students_choose.summarize_for_lab2_properties(nil).key?(:storedDatasets)
    end
    with_stored_datasets('birds') do
      bundled = build(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}')
      legacy = build(:ailab, mode: '{"hideSave": true}')
      [bundled, legacy].each do |level|
        refute level.summarize_for_lab2_properties(nil).key?(:storedDatasets), level.mode
      end
    end
  end

  test 'generated_long_instructions lists each screen, using defaults for screens left blank' do
    level = build(:ailab, uses_lab2: 'true', dynamic_instructions: '{"results": "**Do This:** Test your model!"}')
    expected = <<~MARKDOWN.chomp
      This level has dynamic instructions that change as you interact with AI Lab.

      - _The instructions for the **Dataset** screen say:_ Choose one column to predict, and one or more columns to help make the prediction.

      - _The instructions for the **Testing** screen say:_ **Do This:** Test your model!
    MARKDOWN
    assert_equal expected, level.generated_long_instructions
  end

  test 'generated_long_instructions keeps multi-line text inside its list item' do
    level = build(:ailab, uses_lab2: 'true', dynamic_instructions: JSON.dump({results: "Test your model!\n\nThen check the accuracy."}))
    assert_includes level.generated_long_instructions,
      "- _The instructions for the **Testing** screen say:_ Test your model!\n  \n  Then check the accuracy."
  end

  test 'generated_long_instructions uses translated dynamic instructions' do
    level = build(:ailab, name: 'ailab_generated_test', uses_lab2: 'true', dynamic_instructions: '{"results": "Original results"}')
    test_locale = :'te-ST'
    I18n.backend.store_translations test_locale, {
      "data" => {"dynamic_instructions" => {"ailab_generated_test" => {"results" => "Translated results"}}}
    }

    I18n.with_locale(test_locale) do
      assert_includes level.generated_long_instructions, "Translated results"
    end
  end

  test 'generated_long_instructions falls back to default text for malformed dynamic instructions' do
    defaults = build(:ailab, uses_lab2: 'true').generated_long_instructions
    ['{not json', '["results"]', '3', '{"results": 3}'].each do |dynamic_instructions|
      level = build(:ailab, uses_lab2: 'true', dynamic_instructions: dynamic_instructions)
      assert_equal defaults, level.generated_long_instructions, dynamic_instructions
    end
  end

  test 'generated_long_instructions is nil for legacy levels' do
    [nil, 'false'].each do |uses_lab2|
      level = build(:ailab, uses_lab2: uses_lab2, dynamic_instructions: '{"results": "Done."}')
      assert_nil level.generated_long_instructions
    end
  end

  test 'lesson plan summaries carry the generated long instructions for lab2 levels' do
    level = create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}', dynamic_instructions: '{"results": "Done."}')
    assert_equal level.generated_long_instructions, level.summarize_for_lesson_show(false)[:longInstructions]
    assert_equal level.generated_long_instructions, level.summary_for_lesson_plans['long_instructions']
  end

  test 'lesson plan summaries keep stored long instructions for legacy levels' do
    level = create(:ailab, long_instructions: 'Stored.')
    assert_equal 'Stored.', level.summarize_for_lesson_show(false)[:longInstructions]
    assert_equal 'Stored.', level.summary_for_lesson_plans['long_instructions']
  end

  test 'saving a lab2 level drops stored long instructions' do
    lab2_level = create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}', long_instructions: 'Stored.')
    refute lab2_level.reload.properties.key?('long_instructions')

    [nil, 'false'].each do |uses_lab2|
      legacy_level = create(:ailab, uses_lab2: uses_lab2, long_instructions: 'Stored.')
      assert_equal 'Stored.', legacy_level.reload.long_instructions
    end
  end

  private def with_stored_datasets(*ids)
    Dir.mktmpdir do |dir|
      AilabDatasets.stubs(:content_dir).returns(Pathname.new(dir))
      ids.each do |id|
        AilabDatasets.save(id: id, name: id.capitalize, is_toy: false, row_count: 2, csv: "Name,Legs\nRobin,2\nDog,4\n", metadata: {name: id})
      end
      yield
    end
  end
end
