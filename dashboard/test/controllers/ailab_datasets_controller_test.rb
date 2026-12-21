require 'test_helper'

class AilabDatasetsControllerTest < ActionDispatch::IntegrationTest
  CSV = "Name,Legs\nRex,4\nTweety,2\n".freeze
  METADATA = {name: 'birds', card: {source: 'A test'}, fields: [{id: 'Name'}, {id: 'Legs', type: 'numerical'}]}.freeze

  setup do
    @dir = Pathname.new(Dir.mktmpdir)
    AilabDatasets.stubs(:content_dir).returns(@dir.join('stored'))
    bundled_manifest = @dir.join('bundled-manifest.json')
    bundled_manifest.write(
      {
        datasets: [
          {id: 'zoo', name: 'Zoo', path: 'datasets/zoo.csv', metadataPath: 'datasets/zoo.json', imagePath: 'datasets/zoo.jpg', rowCount: 101},
          {id: 'pets_toy', name: 'Pets', path: 'datasets/pets_toy.csv', metadataPath: 'datasets/pets_toy.json', isToy: true, rowCount: 8},
        ]
      }.to_json
    )
    AilabDatasets.stubs(:bundled_manifest_file).returns(bundled_manifest)
    AilabDatasets.reset_cache!
    Rails.application.config.stubs(:levelbuilder_mode).returns(true)
    @upload = @dir.join('upload.csv')
    @upload.write(CSV)
  end

  teardown do
    AilabDatasets.reset_cache!
    FileUtils.remove_entry(@dir)
  end

  test "create requires a signed-in user" do
    post '/ailab_datasets', params: dataset_params
    assert_response :redirect
    assert_nil AilabDatasets.stored('birds')
  end

  test "create requires a levelbuilder" do
    sign_in create(:teacher)
    post '/ailab_datasets', params: dataset_params
    assert_response :forbidden
    assert_nil AilabDatasets.stored('birds')
  end

  test "create is refused outside levelbuilder mode" do
    sign_in create(:levelbuilder)
    Rails.application.config.stubs(:levelbuilder_mode).returns(false)
    post '/ailab_datasets', params: dataset_params
    assert_response :forbidden
    assert_nil AilabDatasets.stored('birds')
  end

  test "create saves the dataset and returns its manifest entry" do
    sign_in create(:levelbuilder)
    post '/ailab_datasets', params: dataset_params(name: ' Birds ', is_toy: 'true')
    assert_response :success

    entry = AilabDatasets.stored('birds')
    assert_equal entry, response.parsed_body
    assert_equal({'id' => 'birds', 'name' => 'Birds', 'isToy' => true, 'rowCount' => 2}, entry.except('path', 'metadataPath'))
    assert_equal CSV, AilabDatasets.csv_file('birds').read
    assert_equal METADATA.deep_stringify_keys, JSON.parse(AilabDatasets.metadata_file('birds').read)
  end

  test "create rejects parameters that are not a dataset" do
    sign_in create(:levelbuilder)
    {
      {id: 'my birds', metadata: '{"name": "my birds", "card": {}}'} => 'ID: use only letters, numbers, hyphens and underscores, other than "manifest"',
      {id: 'Manifest', metadata: '{"name": "Manifest", "card": {}}'} => 'ID: use only letters, numbers, hyphens and underscores, other than "manifest"',
      {name: ' '} => 'Name: must not be blank',
      {row_count: '1'} => 'Row count: must be 2 or more',
      {csv: 'Name,Legs'} => 'CSV: must be a file',
      {csv: oversized_upload} => 'CSV: must be 5 MB or less',
      {csv: upload("\"Name,Legs\nRex,4\n")} => 'CSV: is not valid CSV',
      {metadata: '{"name": "birds"'} => 'Metadata: is not valid JSON',
      {metadata: '["birds"]'} => 'Metadata: must be a JSON object',
      {metadata: '{"name": "ants"}'} => 'Metadata: the name "ants" is not the dataset ID',
      {metadata: '{"name": "birds", "card": {}, "fields": [{"id": "Name"}, {"id": "Wings"}]}'} => 'Metadata: the CSV has no column "Wings"',
      {metadata: '{"name": "birds", "fields": [null]}'} => 'Metadata: fields must be a list of objects',
      {metadata: '{"name": "birds", "fields": "Name"}'} => 'Metadata: fields must be a list of objects',
      {metadata: '{"name": "birds"}'} => 'Metadata: card must be an object',
      {metadata: '{"name": "birds", "card": "A test"}'} => 'Metadata: card must be an object',
    }.each do |changes, error|
      post '/ailab_datasets', params: dataset_params(**changes)
      assert_response :unprocessable_entity, changes.to_s
      assert_equal [error], response.parsed_body['errors']
    end
    refute @dir.join('stored').exist?
  end

  test "create matches columns in a CSV that starts with a byte order mark" do
    sign_in create(:levelbuilder)
    post '/ailab_datasets', params: dataset_params(csv: upload("\uFEFF#{CSV}"))
    assert_response :success
  end

  test "create accepts metadata with null fields" do
    sign_in create(:levelbuilder)
    post '/ailab_datasets', params: dataset_params(metadata: '{"name": "birds", "card": {}, "fields": null}')
    assert_response :success
  end

  test "csv and metadata give the files of a stored dataset to all users" do
    AilabDatasets.save(id: 'birds', name: 'Birds', is_toy: false, row_count: 2, csv: CSV, metadata: METADATA)

    get '/ailab_datasets/birds/csv'
    assert_response :success
    assert_equal 'text/csv', response.media_type
    assert_equal CSV, response.body

    get '/ailab_datasets/birds/metadata'
    assert_response :success
    assert_equal 'application/json', response.media_type
    assert_equal METADATA.deep_stringify_keys, response.parsed_body
  end

  test "csv and metadata 404 for a dataset that is not stored" do
    get '/ailab_datasets/zoo/csv'
    assert_response :not_found
    get '/ailab_datasets/zoo/metadata'
    assert_response :not_found
  end

  test "new gives the wizard the ID and name of every dataset and the CSV size limit" do
    AilabDatasets.save(id: 'birds', name: 'Birds', is_toy: false, row_count: 2, csv: CSV, metadata: METADATA)
    sign_in create(:levelbuilder)
    get '/ailab_datasets/new'
    assert_response :success

    script = css_select('script[data-datasets]').first
    datasets = JSON.parse(script['data-datasets'])
    assert_includes datasets, {'id' => 'birds', 'name' => 'Birds'}
    assert_equal AilabDatasets.all.length, datasets.length
    assert(datasets.all? {|dataset| dataset.keys == %w[id name]})
    assert_equal AilabDatasetsController::MAX_CSV_BYTES, JSON.parse(script['data-maxcsvbytes'])
  end

  test "new requires a levelbuilder in levelbuilder mode" do
    get '/ailab_datasets/new'
    assert_redirected_to '/users/sign_in'

    sign_in create(:teacher)
    get '/ailab_datasets/new'
    assert_response :forbidden

    sign_in create(:levelbuilder)
    Rails.application.config.stubs(:levelbuilder_mode).returns(false)
    get '/ailab_datasets/new'
    assert_response :forbidden
  end

  test "edit opens the wizard on a stored dataset" do
    AilabDatasets.save(id: 'birds', name: 'Birds', is_toy: false, row_count: 2, csv: CSV, metadata: METADATA)
    sign_in create(:levelbuilder)
    get '/ailab_datasets/birds/edit'
    assert_response :success

    script = css_select('script[data-saveddataset]').first
    assert_equal AilabDatasets.stored('birds'), JSON.parse(script['data-saveddataset'])
    assert_equal false, JSON.parse(script['data-isbundled'])
    assert_nil JSON.parse(script['data-legacylevelnames'])
    assert_includes JSON.parse(script['data-datasets']), {'id' => 'birds', 'name' => 'Birds'}
  end

  test "edit opens the wizard on a bundled dataset and names the legacy levels that keep it" do
    create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}')
    legacy_level = create(:ailab, mode: '{"datasets": ["zoo"]}')
    sign_in create(:levelbuilder)
    get '/ailab_datasets/zoo/edit'
    assert_response :success

    script = css_select('script[data-saveddataset]').first
    assert_equal '/blockly/media/skins/ailab/datasets/zoo.csv', JSON.parse(script['data-saveddataset'])['path']
    assert_equal true, JSON.parse(script['data-isbundled'])
    assert_equal [legacy_level.name], JSON.parse(script['data-legacylevelnames'])

    save_dataset('zoo')
    get '/ailab_datasets/zoo/edit'
    script = css_select('script[data-saveddataset]').first
    assert_equal AilabDatasets.stored('zoo'), JSON.parse(script['data-saveddataset'])
    assert_equal false, JSON.parse(script['data-isbundled'])
    assert_equal [legacy_level.name], JSON.parse(script['data-legacylevelnames'])
  end

  test "new gives the wizard no stored dataset" do
    sign_in create(:levelbuilder)
    get '/ailab_datasets/new'
    assert_nil JSON.parse(css_select('script[data-saveddataset]').first['data-saveddataset'])
  end

  test "edit 404s for an unknown dataset" do
    sign_in create(:levelbuilder)
    get '/ailab_datasets/whales/edit'
    assert_response :not_found
  end

  test "edit requires a levelbuilder in levelbuilder mode" do
    AilabDatasets.save(id: 'birds', name: 'Birds', is_toy: false, row_count: 2, csv: CSV, metadata: METADATA)
    get '/ailab_datasets/birds/edit'
    assert_redirected_to '/users/sign_in'

    sign_in create(:teacher)
    get '/ailab_datasets/birds/edit'
    assert_response :forbidden

    sign_in create(:levelbuilder)
    Rails.application.config.stubs(:levelbuilder_mode).returns(false)
    get '/ailab_datasets/birds/edit'
    assert_response :forbidden
  end

  test "index lists bundled and saved datasets in ID order with their sources, their levels and why they cannot be deleted" do
    save_dataset('Birds', name: 'Backyard Birds', is_toy: true)
    save_dataset('ants', name: 'Ant Farm')
    save_dataset('zoo', name: 'New Zoo')
    lab2_level = create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["ants"]}')
    legacy_level = create(:ailab, mode: '{"datasets": ["ants"]}')
    only_level = create(:ailab, mode: '{"datasets": ["zoo"]}')
    sign_in create(:levelbuilder)
    get '/ailab_datasets'
    assert_response :success

    datasets = listed_datasets
    assert_equal(
      [
        ['ants', 'Ant Farm', 'saved', 2],
        ['Birds', 'Backyard Birds', 'saved', 2],
        ['pets_toy', 'Pets', 'bundled', 8],
        ['zoo', 'New Zoo', 'saved_copy', 2],
      ],
      datasets.map {|dataset| dataset.values_at('id', 'name', 'source', 'rowCount')}
    )
    ants, birds, pets, zoo = datasets
    refute ants['isToy']
    assert birds['isToy']
    assert_equal AilabDatasets.stored('ants').slice('path', 'metadataPath'), ants.slice('path', 'metadataPath')
    assert_equal '/blockly/media/skins/ailab/datasets/pets_toy.csv', pets['path']
    levels = {lab2_level => false, legacy_level => true}.map do |level, is_legacy|
      {'name' => level.name, 'editPath' => edit_level_path(level), 'isLegacy' => is_legacy}
    end
    assert_equal levels.to_set, ants['levels'].to_set
    assert_equal [{'name' => only_level.name, 'editPath' => edit_level_path(only_level), 'isLegacy' => true}], zoo['levels']
    assert_equal 'A level names this dataset. Remove it from that level first.', ants['deletionBlocker']
    assert_empty birds['levels']
    assert_nil birds['deletionBlocker']
  end

  test "destroy deletes a dataset that no level uses" do
    save_dataset('birds')
    sign_in create(:levelbuilder)
    delete '/ailab_datasets/birds'
    assert_redirected_to '/ailab_datasets'
    assert_equal 'Birds was deleted.', flash[:notice]
    assert_nil AilabDatasets.stored('birds')

    follow_redirect!
    assert_select '.alert-success', 'Birds was deleted.'
  end

  test "destroy refuses a dataset that a level uses" do
    save_dataset('birds')
    create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["birds"]}')
    sign_in create(:levelbuilder)
    delete '/ailab_datasets/birds'
    assert_redirected_to '/ailab_datasets'
    assert_equal 'Birds was not deleted. A level names this dataset. Remove it from that level first.', flash[:alert]
    refute_nil AilabDatasets.stored('birds')
  end

  test "destroy refuses a saved copy that a legacy level names" do
    save_dataset('zoo', name: 'New Zoo')
    create(:ailab, mode: '{"datasets": ["zoo"]}')
    sign_in create(:levelbuilder)
    delete '/ailab_datasets/zoo'
    assert_redirected_to '/ailab_datasets'
    assert_equal 'New Zoo was not deleted. A level names this dataset. Remove it from that level first.', flash[:alert]
    refute_nil AilabDatasets.stored('zoo')
  end

  test "destroy 404s for a bundled or unknown dataset" do
    sign_in create(:levelbuilder)
    %w[zoo whales].each do |id|
      delete "/ailab_datasets/#{id}"
      assert_response :not_found, id
    end
  end

  test "index and destroy require a levelbuilder in levelbuilder mode" do
    save_dataset('birds')
    get '/ailab_datasets'
    assert_redirected_to '/users/sign_in'
    delete '/ailab_datasets/birds'
    assert_redirected_to '/users/sign_in'

    sign_in create(:teacher)
    get '/ailab_datasets'
    assert_response :forbidden
    delete '/ailab_datasets/birds'
    assert_response :forbidden

    sign_in create(:levelbuilder)
    Rails.application.config.stubs(:levelbuilder_mode).returns(false)
    get '/ailab_datasets'
    assert_response :forbidden
    delete '/ailab_datasets/birds'
    assert_response :forbidden
    refute_nil AilabDatasets.stored('birds')
  end

  private def save_dataset(id, name: 'Birds', is_toy: false)
    AilabDatasets.save(id: id, name: name, is_toy: is_toy, row_count: 2, csv: CSV, metadata: METADATA.merge(name: id))
  end

  private def listed_datasets
    JSON.parse(css_select('script[data-datasets]').first['data-datasets'])
  end

  private def upload(text)
    file = @dir.join("upload-#{SecureRandom.hex(4)}.csv")
    file.write(text)
    Rack::Test::UploadedFile.new(file.to_s, 'text/csv')
  end

  private def oversized_upload
    upload('a' * (AilabDatasetsController::MAX_CSV_BYTES + 1))
  end

  private def dataset_params(**changes)
    {
      id: 'birds',
      name: 'Birds',
      is_toy: 'false',
      row_count: '2',
      csv: Rack::Test::UploadedFile.new(@upload.to_s, 'text/csv'),
      metadata: METADATA.to_json,
    }.merge(changes)
  end
end
