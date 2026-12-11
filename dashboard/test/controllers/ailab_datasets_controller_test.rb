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

  test "index lists bundled and saved datasets in ID order with their sources, files and levels" do
    save_dataset('Birds', name: 'Backyard Birds', is_toy: true)
    save_dataset('ants', name: 'Ant Farm')
    save_dataset('zoo', name: 'New Zoo')
    lab2_level = create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["ants"]}')
    legacy_level = create(:ailab, mode: '{"datasets": ["ants"]}')
    only_level = create(:ailab, mode: '{"datasets": ["zoo"]}')
    sign_in create(:levelbuilder)
    get '/ailab_datasets'
    assert_response :success

    assert_select 'h1', 'AI Lab Datasets'
    rows = css_select('tbody tr').map {|row| row.css('td').first(5).map(&:text)}
    assert_equal(
      [
        ['ants', 'Ant Farm', 'Saved', '2', 'Shown'],
        ['Birds', 'Backyard Birds', 'Saved', '2', 'Hidden'],
        ['pets_toy', 'Pets', 'Bundled', '8', 'Hidden'],
        ['zoo', 'New Zoo', 'Saved, replaces bundled', '2', 'Shown'],
      ],
      rows
    )
    assert_select 'a[href=?]', AilabDatasets.stored('ants')['path'], 'CSV'
    assert_select 'a[href=?]', AilabDatasets.stored('ants')['metadataPath'], 'Metadata'
    assert_select 'a[href=?]', '/blockly/media/skins/ailab/datasets/pets_toy.csv', 'CSV'
    assert_select 'a[href=?]', '/ailab_datasets/ants/edit', 'Edit'
    assert_select 'a[href=?]', '/ailab_datasets/pets_toy/edit', 'Edit'
    assert_select 'details', count: 1
    assert_select 'details summary', '2 levels'
    assert_select 'details a[href=?]', edit_level_path(lab2_level), lab2_level.name
    assert_select 'details a[href=?]', edit_level_path(legacy_level), "#{legacy_level.name} (legacy)"
    assert_select 'td > a[href=?]', edit_level_path(only_level), "#{only_level.name} (legacy)"
  end

  test "index gives bundled datasets no Delete and saved copies their own, even while levels name them" do
    save_dataset('birds')
    save_dataset('zoo', name: 'New Zoo')
    create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}')
    sign_in create(:levelbuilder)
    get '/ailab_datasets'

    assert_select 'form[action=?]', '/ailab_datasets/pets_toy', count: 0
    assert_select 'form[action=?] button', '/ailab_datasets/birds', 'Delete'
    assert_select 'form[action=?] button:not([disabled])[data-confirm=?]', '/ailab_datasets/zoo',
      'Delete the saved copy of New Zoo? Levels go back to the bundled dataset.', 'Delete saved copy'
  end

  test "index disables Delete for a dataset that a level uses" do
    save_dataset('birds')
    save_dataset('ants')
    create(:ailab, mode: '{"datasets": ["ants"]}')
    sign_in create(:levelbuilder)
    get '/ailab_datasets'
    assert_select 'form[action=?] button[disabled][title=?]', '/ailab_datasets/ants', 'A level names this dataset. Remove it from that level first.', 'Delete'
    assert_select 'form[action=?] button:not([disabled])[data-confirm^=?]', '/ailab_datasets/birds', 'Delete Birds?', 'Delete'
  end

  test "index searches dataset IDs, dataset names and the names of the levels that use them" do
    save_dataset('birds', name: 'Backyard Birds')
    save_dataset('ants', name: 'Ant Farm')
    level = create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["ants"]}')
    sign_in create(:levelbuilder)

    {'BACKYARD' => %w[birds], ' ants ' => %w[ants], level.name => %w[ants], 'whales' => []}.each do |query, ids|
      get '/ailab_datasets', params: {q: query}
      assert_equal ids, listed_ids, query
    end
    assert_select 'p', 'No datasets match this search.'
    assert_select 'form[method=get] input[name=q][value=?]', 'whales'
  end

  test "index filters on the source, the dataset picker and use by levels" do
    save_dataset('birds')
    save_dataset('ants', is_toy: true)
    save_dataset('zoo')
    create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["ants"]}')
    create(:ailab, mode: '{"datasets": ["birds"]}')
    sign_in create(:levelbuilder)

    {
      {} => %w[ants birds pets_toy zoo],
      {source: 'bundled'} => %w[pets_toy],
      {source: 'saved'} => %w[ants birds zoo],
      {picker: 'shown'} => %w[birds zoo],
      {picker: 'hidden'} => %w[ants pets_toy],
      {usage: 'used'} => %w[ants birds],
      {usage: 'lab2'} => %w[ants],
      {usage: 'legacy'} => %w[birds],
      {usage: 'unused'} => %w[pets_toy zoo],
      {source: 'saved', picker: 'hidden', usage: 'used'} => %w[ants],
      {picker: 'shown', usage: 'lab2'} => [],
    }.each do |filters, ids|
      get '/ailab_datasets', params: filters
      assert_equal ids, listed_ids, filters.to_s
    end
  end

  test "destroy deletes a dataset that no level uses" do
    save_dataset('birds')
    sign_in create(:levelbuilder)
    delete '/ailab_datasets/birds'
    assert_redirected_to '/ailab_datasets'
    assert_equal 'Birds was deleted.', flash[:notice]
    assert_nil AilabDatasets.stored('birds')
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

  test "destroy deletes a saved copy that levels name, leaving the bundled dataset" do
    save_dataset('zoo', name: 'New Zoo')
    create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["zoo"]}')
    sign_in create(:levelbuilder)
    delete '/ailab_datasets/zoo'
    assert_redirected_to '/ailab_datasets'
    assert_equal 'New Zoo was deleted.', flash[:notice]
    assert_nil AilabDatasets.stored('zoo')
    assert_equal 'Zoo', AilabDatasets.find('zoo')['name']
  end

  test "Delete warns about student projects for a dataset the picker shows" do
    save_dataset('birds')
    save_dataset('ants', is_toy: true)
    sign_in create(:levelbuilder)
    get '/ailab_datasets'

    warning = 'Student projects that chose it in the dataset picker may be lost.'
    assert_select 'form[action=?] button[data-confirm$=?]', '/ailab_datasets/birds', warning
    assert_select 'form[action=?] button[data-confirm$=?]', '/ailab_datasets/ants', 'This removes its CSV and metadata files.'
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

  private def listed_ids
    css_select('tbody tr td:first-child').map(&:text)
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
