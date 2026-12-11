require 'test_helper'

class AilabDatasetsControllerTest < ActionDispatch::IntegrationTest
  CSV = "Name,Legs\nRex,4\nTweety,2\n".freeze
  METADATA = {name: 'birds', card: {source: 'A test'}, fields: [{id: 'Name'}, {id: 'Legs', type: 'numerical'}]}.freeze

  setup do
    @dir = Pathname.new(Dir.mktmpdir)
    AilabDatasets.stubs(:content_dir).returns(@dir.join('stored'))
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
    assert_includes JSON.parse(script['data-datasets']), {'id' => 'birds', 'name' => 'Birds'}
  end

  test "new gives the wizard no stored dataset" do
    sign_in create(:levelbuilder)
    get '/ailab_datasets/new'
    assert_nil JSON.parse(css_select('script[data-saveddataset]').first['data-saveddataset'])
  end

  test "edit 404s for a dataset that is not stored" do
    bundled_id = AilabDatasets.all.first['id']
    sign_in create(:levelbuilder)
    [bundled_id, 'zoo'].each do |id|
      get "/ailab_datasets/#{id}/edit"
      assert_response :not_found, id
    end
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

  test "index lists the stored datasets with their files and the levels that use them" do
    save_dataset('birds', name: 'Backyard Birds', is_toy: true)
    save_dataset('ants', name: 'Ant Farm')
    lab2_level = create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["ants"]}')
    legacy_level = create(:ailab, mode: '{"datasets": ["ants"]}')
    sign_in create(:levelbuilder)
    get '/ailab_datasets'
    assert_response :success

    rows = css_select('tbody tr').map {|row| row.css('td').first(4).map(&:text)}
    assert_equal [['ants', 'Ant Farm', '2', 'Shown'], ['birds', 'Backyard Birds', '2', 'Hidden']], rows
    assert_select 'a[href=?]', AilabDatasets.stored('ants')['path'], 'CSV'
    assert_select 'a[href=?]', AilabDatasets.stored('ants')['metadataPath'], 'Metadata'
    assert_select 'a[href=?]', '/ailab_datasets/ants/edit', 'Edit'
    assert_select 'a[href=?]', edit_level_path(lab2_level), lab2_level.name
    assert_select 'a[href=?]', edit_level_path(legacy_level), legacy_level.name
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

  test "index filters on the dataset picker and on use by levels" do
    save_dataset('birds')
    save_dataset('ants', is_toy: true)
    save_dataset('cats', is_toy: true)
    create(:ailab, uses_lab2: 'true', mode: '{"datasets": ["ants"]}')
    create(:ailab, mode: '{"datasets": ["birds"]}')
    sign_in create(:levelbuilder)

    {
      {} => %w[ants birds cats],
      {picker: 'shown'} => %w[birds],
      {picker: 'hidden'} => %w[ants cats],
      {usage: 'used'} => %w[ants birds],
      {usage: 'unused'} => %w[cats],
      {picker: 'hidden', usage: 'used'} => %w[ants],
      {picker: 'shown', usage: 'unused'} => [],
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

  test "a lab2 level that names no dataset keeps shown datasets from being deleted without listing itself" do
    save_dataset('birds')
    save_dataset('ants', is_toy: true)
    level = create(:ailab, uses_lab2: 'true', mode: '{}')
    sign_in create(:levelbuilder)
    choose_reason = 'Levels that name no dataset let students choose this one. Hide it from the dataset picker first.'

    get '/ailab_datasets'
    assert_select 'a[href=?]', edit_level_path(level), false
    assert_select 'form[action=?] button[disabled][title=?]', '/ailab_datasets/birds', choose_reason, 'Delete'
    assert_select 'form[action=?] button:not([disabled]):not([title])', '/ailab_datasets/ants', 'Delete'

    get '/ailab_datasets', params: {usage: 'used'}
    assert_equal [], listed_ids

    delete '/ailab_datasets/birds'
    assert_equal "Birds was not deleted. #{choose_reason}", flash[:alert]
    refute_nil AilabDatasets.stored('birds')
  end

  test "destroy 404s for a dataset that is not stored" do
    sign_in create(:levelbuilder)
    delete '/ailab_datasets/zoo'
    assert_response :not_found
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
