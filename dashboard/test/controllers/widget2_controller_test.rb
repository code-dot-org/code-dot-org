require 'test_helper'

class Widget2ControllerTest < ActionController::TestCase
  include Devise::Test::ControllerHelpers

  setup do
    Rails.application.config.stubs(:levelbuilder_mode).returns true
    @levelbuilder = create(:levelbuilder)
    @widget2_directory = "#{Widget2Helper::WIDGET2_BASE_DIRECTORY}/mywidget"
  end

  # Being on levelbuilder is not the same as being a levelbuilder.
  test_user_gets_response_for :index, user: nil, response: :redirect
  test_user_gets_response_for :index, user: :student, response: :forbidden
  test_user_gets_response_for :index, user: :teacher, response: :forbidden

  test_user_gets_response_for :new, method: :post, params: -> {{id: 'mywidget'}}, user: nil, response: :redirect
  test_user_gets_response_for :new, method: :post, params: -> {{id: 'mywidget'}}, user: :student, response: :forbidden
  test_user_gets_response_for :new, method: :post, params: -> {{id: 'mywidget'}}, user: :teacher, response: :forbidden

  test_user_gets_response_for :edit, params: -> {{widget2_id: 'mywidget'}}, user: nil, response: :redirect
  test_user_gets_response_for :edit, params: -> {{widget2_id: 'mywidget'}}, user: :student, response: :forbidden
  test_user_gets_response_for :edit, params: -> {{widget2_id: 'mywidget'}}, user: :teacher, response: :forbidden

  test_user_gets_response_for :update_code, method: :post, params: -> {{widget2_id: 'mywidget'}}, user: nil, response: :redirect
  test_user_gets_response_for :update_code, method: :post, params: -> {{widget2_id: 'mywidget'}}, user: :student, response: :forbidden
  test_user_gets_response_for :update_code, method: :post, params: -> {{widget2_id: 'mywidget'}}, user: :teacher, response: :forbidden

  test 'levelbuilder can list widget2s' do
    sign_in @levelbuilder

    get :index
    assert_response :success
  end

  test 'levelbuilder can save widget2 sources' do
    sign_in @levelbuilder
    FileUtils.stubs(:mkdir_p)
    File.expects(:write).with("#{@widget2_directory}/index.html", '<p>hello</p>').once
    File.expects(:write).with("#{@widget2_directory}/style.css", 'p {color: red;}').once

    post :update_code, params: {
      widget2_id: 'mywidget',
      start_sources: {
        files: {
          '1' => {name: 'index.html', contents: '<p>hello</p>'},
          '2' => {name: 'style.css', contents: 'p {color: red;}'},
        },
      },
    }
    assert_response :success
  end

  test 'a widget2 id that is not a single path segment is rejected' do
    sign_in @levelbuilder
    FileUtils.stubs(:mkdir_p)
    File.expects(:write).never

    post :update_code, params: {
      widget2_id: '../../app/controllers',
      start_sources: {files: {'1' => {name: 'index.html', contents: 'nope'}}},
    }
    assert_response :bad_request
  end

  test 'a source file name that is not a single path segment is rejected' do
    sign_in @levelbuilder
    FileUtils.stubs(:mkdir_p)
    File.expects(:write).never

    post :update_code, params: {
      widget2_id: 'mywidget',
      start_sources: {files: {'1' => {name: '../../../app/controllers/pwned.rb', contents: 'nope'}}},
    }
    assert_response :bad_request
  end

  test 'a source file name with an unsupported extension is rejected' do
    sign_in @levelbuilder
    File.expects(:write).never

    post :update_code, params: {
      widget2_id: 'mywidget',
      start_sources: {files: {'1' => {name: 'initializer.rb', contents: 'nope'}}},
    }
    assert_response :bad_request
  end

  test 'no file is written when one name in the save is rejected' do
    sign_in @levelbuilder
    File.expects(:write).never

    post :update_code, params: {
      widget2_id: 'mywidget',
      start_sources: {
        files: {
          '1' => {name: 'index.html', contents: '<p>hello</p>'},
          '2' => {name: '../../../app/controllers/pwned.rb', contents: 'nope'},
        },
      },
    }
    assert_response :bad_request
  end

  test 'levelbuilder is sent to the editor for a new widget2' do
    sign_in @levelbuilder

    post :new, params: {id: 'mywidget'}
    assert_redirected_to '/widget2/mywidget/edit'
  end

  test 'the editor opens Web Lab 2 on the widget2' do
    sign_in @levelbuilder
    # Seeded by seed:standalone_project_levels.
    level = Level.find_by_name!(Widget2Helper::WIDGET2_HOST_LEVEL_NAME)
    assert Level.standalone_partition_name?(level.name)
    refute Policies::StandaloneProjects.project_level_name?(level.name)

    get :edit, params: {widget2_id: 'mywidget'}
    assert_response :success
    app_options = JSON.parse(css_select('script[data-appoptions]').first['data-appoptions'])
    assert_equal level.id, app_options['levelId']
    assert_equal 'widget2_sources', app_options['editBlocks']
    assert_equal 'mywidget', app_options['widget2Id']
    assert_select '#page-small-footer', 1
    assert_select 'footer', 0
  end

  test 'the editor opens on levelbuilder, where the host level itself is locked' do
    sign_in @levelbuilder
    CDO.stubs(:rack_env).returns(:levelbuilder)
    CDO.stubs(:running_web_application?).returns(true)

    get :edit, params: {widget2_id: 'mywidget'}
    assert_response :success
  end

  test 'an invalid widget2 id returns to the widget2 list instead of the editor' do
    sign_in @levelbuilder

    get :edit, params: {widget2_id: '../../app/controllers'}
    assert_redirected_to '/widget2'
    assert_match 'Invalid widget2 id', flash[:alert]
  end

  test 'a new widget2 with an invalid id returns to the widget2 list' do
    sign_in @levelbuilder

    post :new, params: {id: '../../app/controllers'}
    assert_redirected_to '/widget2'
    assert_match 'Invalid widget2 id', flash[:alert]
  end
end
