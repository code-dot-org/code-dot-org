require 'test_helper'
require 'webmock/minitest'

# rubocop:disable CustomCops/PegasusDbUsage
class ProjectsControllerTest < ActionController::TestCase
  include Devise::Test::ControllerHelpers

  around do |test|
    DASHBOARD_DB.transaction(rollback: :always, auto_savepoint: true) {test.call}
  end

  # Sign in, and stub request.user_id to return the signed in user's id
  def sign_in_with_request(user)
    sign_in user
    ActionDispatch::TestRequest.any_instance.stubs(:user_id).returns(user.id)
  end

  def sign_out_with_request(user = @current_user)
    sign_out user
    ActionDispatch::TestRequest.any_instance.unstub(:user_id)
  end

  setup do
    @current_user = create(:user)
    sign_in_with_request @current_user
    Geocoder.stubs(:search).returns([OpenStruct.new(country_code: 'US')])
    AzureTextToSpeech.stubs(:get_voices).returns({})
  end

  setup_all do
    # Create placeholder levels for the standalone project pages.
    # Note that all this does is create blank levels with appropriate names; it
    # doesn't set them up as actual project template levels, much less give
    # them specific content.
    Policies::StandaloneProjects.all.each do |type, config|
      next if Level.exists?(name: config[:name])
      factory = FactoryBot.factories.registered?(type) ? type : :level
      create(factory, name: config[:name])
    end

    @driver = create(:user)
    @navigator = create(:user)
    @section = create(:section)
    @section.add_student @driver
    @section.add_student @navigator

    @project_owner = create(:student)
    @non_project_owner = create(:student)
    @test_project = create(:project, owner: @project_owner)
    @channel_id = @test_project.channel_id
  end

  teardown do
    AzureTextToSpeech.unstub(:get_voices)
  end

  test "index" do
    get :index
    assert_response :success
  end

  test "index/libraries" do
    get :index, params: {tab_name: 'libraries'}
    assert_response :success
  end

  test "index/public" do
    get :index, params: {tab_name: 'public'}
    assert_response :success
  end

  test "index: redirect to public tab if no user" do
    sign_out :user

    get :index
    assert_redirected_to '/projects/public'

    get :index, params: {tab_name: 'libraries'}
    assert_redirected_to '/projects/public'

    # Don't redirect if we're already on /projects/public
    get :index, params: {tab_name: 'public'}
    assert_response :success
  end

  test "index: redirect admins to root" do
    sign_in create(:admin)

    get :index
    assert_redirected_to root_path

    get :index, params: {tab_name: 'libraries'}
    assert_redirected_to root_path

    # Don't redirect if we're already on /projects/public
    get :index, params: {tab_name: 'public'}
    assert_response :success
  end

  test 'artist project level has sharing meta tags' do
    channel = 'fake-channel'
    get :show, params: {key: 'artist', channel_id: channel, share: true}

    assert_response :success
    assert_sharing_meta_tags(
      url: "http://test.host/projects/artist/#{channel}",
      image_url: "https://test-studio.code.org/v3/files/#{channel}/.metadata/thumbnail.png",
      image_width: 400,
      image_height: 400,
      small_thumbnail: true
    )
  end

  test 'spritelab project level has sharing meta tags' do
    spritelab_level = Level.where(name: Policies::StandaloneProjects.all[:spritelab][:name])
    # populate level with correct game
    spritelab_level.update(game: Game.create(app: Game::SPRITELAB))

    channel = 'fake-channel'
    get :show, params: {key: 'spritelab', channel_id: channel, share: true}

    assert_response :success
    assert_sharing_meta_tags(
      url: "http://test.host/projects/spritelab/#{channel}",
      image_url: "https://test-studio.code.org/v3/files/#{channel}/.metadata/thumbnail.png",
      image_width: 400,
      image_height: 400
    )
  end

  test 'poetry_hoc project level has sharing meta tags' do
    poetry_hoc_level = Level.where(name: Policies::StandaloneProjects.all[:poetry_hoc][:name])
    # populate level with correct game
    poetry_hoc_level.update(game: Game.create(app: Game::POETRY))

    channel = 'fake-channel'
    get :show, params: {key: 'poetry_hoc', channel_id: channel, share: true}

    assert_response :success
    assert_sharing_meta_tags(
      url: "http://test.host/projects/poetry_hoc/#{channel}",
      image_url: "https://test-studio.code.org/v3/files/#{channel}/.metadata/thumbnail.png",
      image_width: 400,
      image_height: 400
    )
  end

  test 'applab project level has sharing meta tags' do
    applab_level = Level.where(name: Policies::StandaloneProjects.all[:applab][:name])
    # populate level with correct game
    applab_level.update(game: Game.create(app: Game::APPLAB))
    channel = 'fake-channel'

    ProjectsController.view_context_class.any_instance.stubs(:meta_image_url).returns('http://test.host/assets/applab_sharing_drawing.png')

    get :show, params: {key: 'applab', channel_id: channel, share: true}

    assert_response :success

    assert_sharing_meta_tags(
      url: "http://test.host/projects/applab/#{channel}",
      image_url: 'http://test.host/assets/applab_sharing_drawing.png',
      image_width: 400,
      image_height: 400,
      apple_mobile_web_app: true
    )
  end

  test 'playlab project level has sharing meta tags' do
    playlab_level = Level.where(name: Policies::StandaloneProjects.all[:playlab][:name])
    # populate level with correct game
    playlab_level.update(game: Game.create(app: Game::PLAYLAB))

    channel = 'fake-channel'

    ProjectsController.view_context_class.any_instance.stubs(:meta_image_url).returns('http://test.host/assets/studio_sharing_drawing.png')

    get :show, params: {key: 'playlab', channel_id: channel, share: true}

    assert_response :success

    assert_sharing_meta_tags(
      url: "http://test.host/projects/playlab/#{channel}",
      image_url: 'http://test.host/assets/studio_sharing_drawing.png',
      image_width: 400,
      image_height: 400,
      apple_mobile_web_app: true
    )
  end

  test 'legacy /p/:key links redirect to /projects/:key' do
    get :redirect_legacy, params: {key: Policies::StandaloneProjects.all[:artist][:name]}
    assert_template 'projects/redirect_legacy'
  end

  test 'send to phone' do
    get :edit, params: {key: 'playlab', channel_id: 'my_channel_id'}
    assert_includes(@response.body, '"send_to_phone_url":"http://test.host/sms/send"')
  end

  test 'applab and gamelab edit gets redirected if under 13' do
    sign_in_with_request create(:young_student)

    %w(applab gamelab).each do |lab|
      get :edit, params: {key: lab, channel_id: 'my_channel_id'}

      assert_redirected_to '/'
    end
  end

  test 'applab and gamelab remix gets redirected if under 13' do
    sign_in_with_request create(:young_student)

    %w(applab gamelab).each do |lab|
      get :remix, params: {key: lab, channel_id: 'my_channel_id'}

      assert_redirected_to '/'
    end
  end

  test 'applab and gamelab project level gets redirected if under 13' do
    sign_in_with_request create(:young_student)

    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}

      assert_redirected_to '/'
    end
  end

  test 'applab and gamelab project level gets redirected to edit if over 13' do
    sign_in_with_request create(:student)

    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}

      assert @response.headers['Location'].ends_with? '/edit'
    end
  end

  test 'applab and gamelab project levels gets redirected to edit if under 13 with tos teacher' do
    sign_in_with_request create(:young_student_with_tos_teacher)

    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}

      assert @response.headers['Location'].ends_with? '/edit'
    end
  end

  test 'applab and gamelab project levels get redirected if under 13 with over 13 pair' do
    @driver.update(age: 10)
    @navigator.update(age: 18)
    sign_in_with_request @driver
    @controller.send :pairings=, {pairings: [@navigator], section_id: @section.id}

    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}

      assert_redirected_to '/'
    end
  end

  test 'applab and gamelab project levels get redirected if over 13 with under 13 pair' do
    @driver.update(age: 18)
    @navigator.update(age: 10)
    sign_in_with_request @driver
    @controller.send :pairings=, {pairings: [@navigator], section_id: @section.id}

    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}

      assert_redirected_to '/'
    end
  end

  test 'applab and gamelab project levels gets redirected to edit if over 13 with under 13 with tos teacher pair' do
    @driver.update(age: 18)
    @navigator.update(age: 10)
    create(:follower, user: (create(:terms_of_service_teacher)), student_user: @navigator)
    sign_in_with_request @driver
    @controller.send :pairings=, {pairings: [@navigator], section_id: @section.id}

    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}

      assert @response.headers['Location'].ends_with? '/edit'
    end
  end

  test 'shared applab project does not get redirected if under 13' do
    sign_in_with_request create(:young_student)

    get :show, params: {key: 'applab', share: true, channel_id: 'my_channel_id'}

    assert_response :success
  end

  test 'shared applab project does not get redirected if over 13' do
    sign_in_with_request create(:student)

    # We can't make successful requests for both applab and gamelab within the
    # same test case, or we'll get an error about view_options already being
    # frozen.

    get :show, params: {key: 'applab', share: true, channel_id: 'my_channel_id'}

    assert_response :success
  end

  test 'shared applab and gamelab project level gets redirected to edit if under 13 with tos teacher' do
    sign_in_with_request create(:young_student_with_tos_teacher)

    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}

      assert @response.headers['Location'].ends_with? '/edit'
    end
  end

  test 'applab and gamelab project level redirects to login if not signed in' do
    sign_out :user
    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}
      assert_redirected_to_sign_in
    end
  end

  test 'admins get redirected away' do
    sign_in_with_request create(:admin)

    get :index
    assert_redirected_to root_path

    %w(applab gamelab).each do |lab|
      get :load, params: {key: lab}
      assert_redirected_to root_path
    end

    %w(applab gamelab).each do |lab|
      get :show, params: {key: lab, share: true, channel_id: 'fake_channel_id'}
      assert_redirected_to root_path
    end
  end

  test 'applab project level goes to edit if teacher' do
    sign_in_with_request create(:teacher)
    get :load, params: {key: 'applab'}
    assert @response.headers['Location'].ends_with? '/edit'
  end

  test 'applab project level goes to edit if student without admin teacher' do
    sign_in_with_request create(:student)
    get :load, params: {key: 'applab'}
    assert @response.headers['Location'].ends_with? '/edit'
  end

  test 'gamelab project level redirects to login if not signed in' do
    sign_out :user
    get :load, params: {key: 'gamelab'}
    assert_redirected_to_sign_in
  end

  test 'project validators can go to /featured' do
    @project_validator = create(:teacher)
    @project_validator.permission = UserPermission::PROJECT_VALIDATOR
    sign_in @project_validator
    get :featured
    assert_response :success
  end

  test '/featured gets redirected to /public if not project validator' do
    get :featured
    assert_redirected_to '/projects/public'
  end

  test '/featured get redirected to sign in if signed out' do
    sign_out :user
    get :featured
    assert_redirected_to '/users/sign_in'
  end

  test '/applab/new creates a channel and redirects to /applab/<channel>/edit' do
    get :create_new, params: {key: 'applab'}
    assert_response :redirect
    assert @response.headers['Location'].ends_with? '/edit'
  end

  test '/applab/new with enableMaker param preserves param in redirect' do
    get :create_new, params: {key: 'applab', enableMaker: 'true'}
    assert_response :redirect
    assert @response.headers['Location'].ends_with? '/edit?enableMaker=true'
  end

  test '/applab reopens the most recent applab project' do
    get :create_new, params: {key: 'applab'}
    edit_url = @response.headers['Location']

    get :load, params: {key: 'applab'}
    assert_redirected_to edit_url
  end

  test 'get_or_create_for_level without script creates new channel if none exists' do
    level = create(:level, :blockly)
    get :get_or_create_for_level, params: {level_id: level.id}
    assert_response :success
    refute_nil @response.body['channel']
  end

  test 'get_or_create_for_level without script returns existing channel' do
    level = create(:level, :blockly)
    get :get_or_create_for_level, params: {level_id: level.id}
    assert_response :success
    channel_id = @response.body['channel']
    refute_nil channel_id

    get :get_or_create_for_level, params: {level_id: level.id}
    assert_response :success
    assert_equal channel_id, @response.body['channel']
  end

  test 'get_or_create_for_level with script creates new channel if none exists' do
    script = create(:script, :in_single_unit_course)
    level = create(:level, :blockly)
    create(:script_level, script: script, levels: [level])
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id}
    assert_response :success
    refute_nil @response.body['channel']
  end

  test 'get_or_create_for_level with script restricts usage for young students in app lab' do
    sign_in_with_request create(:young_student)
    script = create(:script, :in_single_unit_course)
    level = create(:applab)
    create(:script_level, script: script, levels: [level])
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id}
    assert_response :forbidden
  end

  test 'get_or_create_for_level with script allows usage for young students with tos teacher in app lab' do
    sign_in_with_request create(:young_student_with_tos_teacher)
    script = create(:script, :in_single_unit_course)
    level = create(:applab)
    create(:script_level, script: script, levels: [level])
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id}
    assert_response :success
    refute_nil @response.body['channel']
  end

  test 'get_or_create_for_level with user returns forbiddden if not teacher of student' do
    student = create(:user)
    script = create(:script, :in_single_unit_course)
    level = create(:level, :blockly)
    create(:script_level, script: script, levels: [level])
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id, user_id: student.id}
    assert_response :forbidden
  end

  test 'get_or_create_for_level with user returns not started if student has not started' do
    teacher = create(:teacher)
    section = create(:section, user: teacher, login_type: 'word')
    student = create(:user)
    create(:follower, section: section, student_user: student)
    sign_in teacher

    script = create(:script, :in_single_unit_course)
    level = create(:level, :blockly)
    create(:script_level, script: script, levels: [level])
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id, user_id: student.id}
    assert_response :success
    body = JSON.parse(@response.body)
    assert_equal body['started'], false
  end

  test 'get_or_create_for_level with user returns not started if non-channel-backed level has progress but no channel' do
    teacher = create(:teacher)
    section = create(:section, user: teacher, login_type: 'word')
    student = create(:user)
    create(:follower, section: section, student_user: student)
    sign_in teacher

    script = create(:script, :in_single_unit_course)
    level = create(:music, is_project_level: true)
    refute level.channel_backed?
    create(:script_level, script: script, levels: [level])
    create(:user_level, level: level, user: student, script: script)

    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id, user_id: student.id}
    assert_response :success
    body = JSON.parse(@response.body)
    assert_equal false, body['started']
  end

  test 'get_or_create_for_level with user returns channel' do
    teacher = create(:teacher)
    section = create(:section, user: teacher, login_type: 'word')
    student = create(:user)
    create(:follower, section: section, student_user: student)

    # The student should do some work.
    sign_in_with_request(student)
    script = create(:script, :in_single_unit_course)
    level = create(:level, :blockly)
    create(:script_level, script: script, levels: [level])
    create(:user_level, level: level, user: student, script: script)
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id}
    assert_response :success
    refute_nil @response.body['channel']
    sign_out student

    # Now that the channel has been created, check that the teacher can retrieve it for their student.
    sign_in teacher
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id, user_id: student.id}
    assert_response :success
    refute_nil @response.body['channel']
  end

  test 'get_or_create_for_level with user returns channel for a project validator who does not teach the student' do
    student = create(:user)
    sign_in_with_request(student)
    script = create(:script, :in_single_unit_course)
    level = create(:level, :blockly)
    create(:script_level, script: script, levels: [level])
    create(:user_level, level: level, user: student, script: script)
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id}
    assert_response :success
    student_channel = JSON.parse(@response.body)['channel']
    sign_out_with_request(student)

    sign_in create(:project_validator)
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id, user_id: student.id}
    assert_response :success
    assert_equal student_channel, JSON.parse(@response.body)['channel']
  end

  test 'get_or_create_for_level with user returns forbidden for a teacher who does not teach the student' do
    student = create(:user)
    script = create(:script, :in_single_unit_course)
    level = create(:level, :blockly)
    create(:script_level, script: script, levels: [level])
    sign_in create(:teacher)
    get :get_or_create_for_level, params: {script_id: script.id, level_id: level.id, user_id: student.id}
    assert_response :forbidden
  end

  test 'on lab2 levels navigating to /view redirects to /edit if user is project owner' do
    channel_id = '12345'
    Projects.any_instance.stubs(:get).returns({isOwner: true})

    get :show, params: {path: "/projects/music/#{channel_id}/view", key: 'music', channel_id: channel_id, readonly: true}
    assert_response :redirect
    assert_redirected_to "/projects/music/#{channel_id}/edit"
  end

  test 'on lab2 levels navigating to /edit redirects to /view if user is not project owner' do
    channel_id = '12345'
    Projects.any_instance.stubs(:get).returns({isOwner: false})

    get :edit, params: {path: "/projects/music/#{channel_id}/edit", key: 'music', channel_id: channel_id}
    assert_response :redirect
    assert_redirected_to "/projects/music/#{channel_id}/view"
  end

  test 'on lab2 levels navigating to /edit redirects to /view if project is frozen' do
    channel_id = '12345'
    Projects.any_instance.stubs(:get).returns({isFrozen: true})

    get :edit, params: {path: "/projects/music/#{channel_id}/edit", key: 'music', channel_id: channel_id}
    assert_response :redirect
    assert_redirected_to "/projects/music/#{channel_id}/view"
  end

  test 'submission status returns appropriate status' do
    sign_in_with_request @project_owner
    Project.stubs(:find_by).returns(@test_project)
    channel_id = '123456'
    @controller.stubs(:get_storage_id_and_project_id).returns([123, 456])
    SharedConstants::PROJECT_SUBMISSION_STATUS.each_value do |status|
      @test_project.stubs(:submission_status).returns(status)
      get :submission_status, params: {project_type: 'music', channel_id: channel_id}
      assert_response :success
      response_status = JSON.parse(@response.body)["status"]
      assert_equal response_status, status
    end
  end

  test 'submission status is project_type_not_allowed for a legacy project type' do
    sign_in_with_request @project_owner
    Project.stubs(:find_by).returns(@test_project)
    @controller.stubs(:get_storage_id_and_project_id).returns([123, 456])
    @test_project.stubs(:project_type).returns('artist')
    get :submission_status, params: {project_type: 'artist', channel_id: '123456'}
    assert_response :success
    assert_equal SharedConstants::PROJECT_SUBMISSION_STATUS[:PROJECT_TYPE_NOT_ALLOWED], JSON.parse(@response.body)["status"]
  end

  test 'submission status is sharing_disabled for every publishable type when owner has sharing disabled' do
    sign_in_with_request @project_owner
    Project.stubs(:find_by).returns(@test_project)
    @controller.stubs(:get_storage_id_and_project_id).returns([123, 456])
    @test_project.stubs(:owner).returns(@project_owner)
    @project_owner.stubs(:sharing_disabled?).returns(true)
    SharedConstants::ALL_PUBLISHABLE_PROJECT_TYPES.each do |project_type|
      @test_project.stubs(:project_type).returns(project_type)
      get :submission_status, params: {project_type: project_type, channel_id: '123456'}
      assert_response :success
      assert_equal SharedConstants::PROJECT_SUBMISSION_STATUS[:SHARING_DISABLED], JSON.parse(@response.body)["status"], project_type
    end
  end

  test 'submission status returns forbidden for non-project owner' do
    sign_in_with_request @non_project_owner
    Project.stubs(:find_by).returns(@test_project)
    get :submission_status, params: {project_type: 'music', channel_id: @channel_id}
    assert_response :forbidden
  end

  test 'submission_status returns forbidden for signed-out user' do
    sign_out :user
    Project.stubs(:find_by).returns(@test_project)
    post :submission_status, params: {project_type: 'music', channel_id: @channel_id}
    assert_response :forbidden
  end

  test 'submit project returns bad_request if no submission description' do
    submission_description = ''
    post :submit, params: {project_type: 'music', channel_id: @channel_id, submissionDescription: submission_description}
    assert_response :bad_request
  end

  test 'submit project returns forbidden for non-project owner' do
    submission_description = 'test description'
    sign_in_with_request @non_project_owner
    Project.stubs(:find_by).returns(@test_project)
    post :submit, params: {project_type: 'music', channel_id: @channel_id, submissionDescription: submission_description}
    assert_response :forbidden
  end

  test 'submit project returns forbidden for signed-out user' do
    submission_description = 'test description'
    sign_out :user
    post :submit, params: {project_type: 'music', channel_id: @channel_id, submissionDescription: submission_description}
    assert_response :forbidden
  end

  test 'submit project returns forbidden if project already submitted' do
    submission_description = 'this project rocks'
    sign_in_with_request @project_owner
    @test_project.stubs(:submission_status).returns(SharedConstants::PROJECT_SUBMISSION_STATUS[:ALREADY_SUBMITTED])
    Project.stubs(:find_by).returns(@test_project)
    Projects.any_instance.stubs(:publish).returns({published_at: Time.now})
    post :submit, params: {project_type: 'music', channel_id: @channel_id, submissionDescription: submission_description}
    assert_response :forbidden
    error_msg = JSON.parse(@response.body)["error"]
    assert_equal error_msg, "Once submitted, a project cannot be submitted again."
  end

  test 'submit project returns success if project passes all restrictions' do
    submission_description = 'this project rocks'
    sign_in_with_request @project_owner
    @test_project.stubs(:submission_status).returns(SharedConstants::PROJECT_SUBMISSION_STATUS[:CAN_SUBMIT])
    Project.stubs(:find_by).returns(@test_project)
    Projects.any_instance.stubs(:publish).returns({published_at: Time.now})
    post :submit, params: {project_type: 'music', channel_id: @channel_id, submissionDescription: submission_description}
    assert_response :success
  end

  test 'remix dance_music_ai project truncates subprojects to max allowed' do
    sign_in_with_request @project_owner
    channel_id = '123456'
    new_channel_id = 'new_parent_channel'
    project_type = SharedConstants::BUBBLE_CHOICE_CUSTOM_MODES[:MUSIC_DANCE_AI]
    max_subprojects = SharedConstants::BUBBLE_CHOICE_CUSTOM_MODE_MAX_SUBPROJECTS

    # Create more subprojects than the max allowed.
    subprojects = Array.new(max_subprojects + 2) {|i| {"channel_id" => "sub_#{i}", "level_id" => "level_#{i}"}}

    # Stub the Projects API layer.
    mock_projects = mock('Projects')
    mock_projects.stubs(:get).with(channel_id).returns({"subprojects" => subprojects, "projectType" => project_type})
    subprojects.first(max_subprojects).each do |entry|
      mock_projects.stubs(:get).with(entry['channel_id']).returns({"projectType" => "music"})
    end
    mock_projects.stubs(:get).with(new_channel_id).returns({"projectType" => project_type})

    # Capture the update call to verify truncation.
    updated_subprojects = nil
    mock_projects.stubs(:update).with do |ch_id, value, _ip|
      updated_subprojects = value["subprojects"] if ch_id == new_channel_id
      true
    end

    @controller.stubs(:get_storage_id).returns(123)
    Projects.stubs(:new).with(123).returns(mock_projects)
    Projects.stubs(:in_restricted_share_mode).returns(false)
    Projects.stubs(:get_abuse).returns(0)

    # Stub remix_project to return predictable channel IDs.
    @controller.stubs(:remix_project).with(channel_id, project_type).returns(new_channel_id)
    subprojects.first(max_subprojects).each_with_index do |entry, i|
      @controller.stubs(:remix_project).with(entry['channel_id'], 'music', is_subproject: true).returns("new_sub_#{i}")
    end

    get :remix, params: {key: project_type, channel_id: channel_id}
    assert_response :redirect

    refute_nil updated_subprojects, 'Expected project.update to be called with subprojects'
    assert_equal max_subprojects, updated_subprojects.length, "Expected subprojects to be truncated to #{max_subprojects}"
  end

  test 'remix non-music_dance_ai project removes subprojects' do
    sign_in_with_request @project_owner
    channel_id = '123456'
    new_channel_id = 'new_parent_channel'
    project_type = 'applab'

    subprojects = [{"channel_id" => "sub_0", "level_id" => "level_0"}]

    mock_projects = mock('Projects')
    mock_projects.stubs(:get).with(channel_id).returns({"subprojects" => subprojects, "projectType" => project_type})
    mock_projects.stubs(:get).with(new_channel_id).returns({"subprojects" => subprojects, "projectType" => project_type})

    # Capture the update call to verify subprojects are removed.
    updated_value = nil
    mock_projects.stubs(:update).with do |ch_id, value, _ip|
      updated_value = value if ch_id == new_channel_id
      true
    end

    @controller.stubs(:get_storage_id).returns(123)
    Projects.stubs(:new).with(123).returns(mock_projects)
    Projects.stubs(:in_restricted_share_mode).returns(false)
    Projects.stubs(:get_abuse).returns(0)
    @controller.stubs(:remix_project).with(channel_id, project_type).returns(new_channel_id)

    get :remix, params: {key: project_type, channel_id: channel_id}
    assert_response :redirect

    refute_nil updated_value, 'Expected project.update to be called'
    assert_nil updated_value['subprojects'], 'Expected subprojects to be removed'
  end

  test 'remix is forbidden when project abuse score meets threshold' do
    sign_in_with_request @project_owner
    channel_id = '123456'
    project_type = 'applab'

    Projects.stubs(:in_restricted_share_mode).returns(false)
    Projects.stubs(:get_abuse).with(channel_id).returns(SharedConstants::ABUSE_CONSTANTS.ABUSE_THRESHOLD)
    @controller.expects(:remix_project).never

    get :remix, params: {key: project_type, channel_id: channel_id}
    assert_response :forbidden
  end

  test 'remix is forbidden when bubble choice subproject abuse score meets threshold' do
    sign_in_with_request @project_owner
    channel_id = '123456'
    project_type = SharedConstants::BUBBLE_CHOICE_CUSTOM_MODES[:MUSIC_DANCE_AI]
    abusive_sub = 'sub_abusive'
    subprojects = [
      {"channel_id" => "sub_ok", "level_id" => "level_0"},
      {"channel_id" => abusive_sub, "level_id" => "level_1"},
    ]

    mock_projects = mock('Projects')
    mock_projects.stubs(:get).with(channel_id).returns({"subprojects" => subprojects, "projectType" => project_type})
    mock_projects.stubs(:get).with("sub_ok").returns({"projectType" => "music"})
    mock_projects.stubs(:get).with(abusive_sub).returns({"projectType" => "music"})

    @controller.stubs(:get_storage_id).returns(123)
    Projects.stubs(:new).with(123).returns(mock_projects)
    Projects.stubs(:in_restricted_share_mode).returns(false)
    Projects.stubs(:get_abuse).with(channel_id).returns(0)
    Projects.stubs(:get_abuse).with("sub_ok").returns(0)
    Projects.stubs(:get_abuse).with(abusive_sub).returns(SharedConstants::ABUSE_CONSTANTS.ABUSE_THRESHOLD)
    # Parent and subprojects must not be remixed once a subproject is blocked.
    @controller.expects(:remix_project).never

    get :remix, params: {key: project_type, channel_id: channel_id}
    assert_response :forbidden
  end

  test 'remix is forbidden when bubble choice subproject is in restricted share mode' do
    sign_in_with_request @project_owner
    channel_id = '123456'
    project_type = SharedConstants::BUBBLE_CHOICE_CUSTOM_MODES[:MUSIC_DANCE_AI]
    restricted_sub = 'sub_restricted'
    subprojects = [
      {"channel_id" => "sub_ok", "level_id" => "level_0"},
      {"channel_id" => restricted_sub, "level_id" => "level_1"},
    ]

    mock_projects = mock('Projects')
    mock_projects.stubs(:get).with(channel_id).returns({"subprojects" => subprojects, "projectType" => project_type})
    mock_projects.stubs(:get).with("sub_ok").returns({"projectType" => "music"})
    mock_projects.stubs(:get).with(restricted_sub).returns({"projectType" => "music"})

    @controller.stubs(:get_storage_id).returns(123)
    Projects.stubs(:new).with(123).returns(mock_projects)
    Projects.stubs(:get_abuse).returns(0)
    Projects.stubs(:in_restricted_share_mode).with(channel_id, project_type).returns(false)
    Projects.stubs(:in_restricted_share_mode).with("sub_ok", "music").returns(false)
    Projects.stubs(:in_restricted_share_mode).with(restricted_sub, "music").returns(true)
    @controller.expects(:remix_project).never

    get :remix, params: {key: project_type, channel_id: channel_id}
    assert_response :forbidden
  end
end
# rubocop:enable CustomCops/PegasusDbUsage
