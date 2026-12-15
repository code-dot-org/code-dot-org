require 'test_helper'
require 'cdo/activity_constants'

class AdminUsersControllerTest < ActionController::TestCase
  include Devise::Test::ControllerHelpers

  setup_all do
    @project_owner = create(:student)
    @project = create(:project, owner: @project_owner)
  end

  setup do
    # The test shared cache is a FileStore; it keeps tokens after their rows roll back.
    CDO.stubs(:shared_cache).returns(ActiveSupport::Cache::MemoryStore.new)
    @admin = create(:admin)
    @facilitator = create(:facilitator)

    @not_admin = create(:teacher, username: 'notadmin', email: 'not_admin@email.xx')
    @deleted_student = create(:student, username: 'deletedstudent', email: 'deleted_student@email.xx')
    @deleted_student.destroy
    @malformed = create(:teacher, email: 'malformed@example.com')
    @malformed.update_column(:email, '')  # Bypasses validation!

    @user = create(:user, email: 'test_user@example.com')
    @script = create(:script, :in_single_unit_course, :with_levels, levels_count: 3)
    @level = @script.script_levels.first.level  # for tests that only need a single level
    @level1 = @script.script_levels.first.level
    @level2 = @script.script_levels.second.level
    @level3 = @script.script_levels.third.level
    @manual_pass_params = {
      user_id: @user.id,
      script_id_or_name: @script.id,
      level_id: @level.id
    }
  end

  generate_admin_only_tests_for :account_repair_form

  test 'account_repair repairs account' do
    sign_in @admin
    post :account_repair, params: {email: 'malformed@example.com'}
    assert_equal 'malformed@example.com', @malformed.reload.email
  end

  generate_admin_only_tests_for :assume_identity_form

  test "should assume_identity" do
    sign_in @admin

    log_payload = {event: "assume_identity", namespace: 'admin', request_id: request.request_id, authenticated_user_id: @admin.id, affected_user_id: @not_admin.id}
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :assume_identity, params: {user_id: @not_admin.id}
    assert_redirected_to '/'

    assert_signed_in_as @not_admin
  end

  test "should assume_identity by username" do
    sign_in @admin

    log_payload = {event: "assume_identity", namespace: 'admin', request_id: request.request_id, authenticated_user_id: @admin.id, affected_user_id: @not_admin.id}
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :assume_identity, params: {user_id: "  " + @not_admin.username + "  "}
    assert_redirected_to '/'

    assert_signed_in_as @not_admin
  end

  test "should assume_identity by email" do
    sign_in @admin

    log_payload = {event: "assume_identity", namespace: 'admin', request_id: request.request_id, authenticated_user_id: @admin.id, affected_user_id: @not_admin.id}
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :assume_identity, params: {user_id: @not_admin.email}
    assert_redirected_to '/'

    assert_signed_in_as @not_admin
  end

  test "should assume_identity by email not id if email starts with a number" do
    user_with_id = create(:teacher)
    user_with_number_email = create(:teacher, email: "#{user_with_id.id}teacher@email.xx")

    sign_in @admin

    post :assume_identity, params: {user_id: user_with_number_email.email}
    assert_redirected_to '/'

    assert_signed_in_as user_with_number_email # not user_with_id
  end

  test "should assume_identity by hashed email" do
    sign_in @admin

    email = 'someone_under13@somewhere.xx'
    user = create(:user, age: 12, email: email)

    post :assume_identity, params: {user_id:  email}
    assert_redirected_to '/'

    assert_signed_in_as user
  end

  test "should assume_identity error if not found" do
    sign_in @admin

    CDO.log.expects(:warn).never
    post :assume_identity, params: {user_id:  'asdkhaskdj'}

    assert_response :success

    assert_select '.container .alert-danger', 'User not found'
  end

  test "should not assume_identity if not admin" do
    sign_in @not_admin
    CDO.log.expects(:warn).never
    post :assume_identity, params: {user_id: @admin.id}
    assert_response :forbidden
    assert_equal @not_admin.id, signed_in_user_id
  end

  test "should not assume_identity if not signed in" do
    sign_out @admin
    CDO.log.expects(:warn).never
    post :assume_identity, params: {user_id: @admin.id}

    assert_redirected_to_sign_in
  end

  test "undelete_user should undelete deleted user" do
    sign_in @admin

    log_payload = {event: "undelete_user", namespace: 'admin', request_id: request.request_id, authenticated_user_id: @admin.id, affected_user_id: @deleted_student.id}
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :undelete_user, params: {user_id: @deleted_student.id}

    @deleted_student.reload
    refute @deleted_student.deleted?
  end

  test "undelete_user should noop for normal user" do
    sign_in @admin

    CDO.log.expects(:warn).never
    assert_no_difference('@user.reload.updated_at') do
      post :undelete_user, params: {user_id: @user.id}
    end
    refute @user.deleted?
  end

  test "should not undelete_user if not admin" do
    sign_in @not_admin

    CDO.log.expects(:warn).never
    assert_no_difference('@deleted_student.reload.updated_at') do
      post :undelete_user, params: {user_id: @deleted_student.id}
    end
    assert_response :forbidden
    assert @deleted_student.deleted?
  end

  test 'should delete a user' do
    sign_in @admin
    user_to_delete = create(:student)

    log_payload =  {event: "delete_user", namespace: 'admin', request_id: request.request_id, authenticated_user_id: @admin.id, affected_user_id: user_to_delete.id}
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :delete_user, params: {user_id: user_to_delete.id}
    assert user_to_delete.reload.deleted?
  end

  test 'should not delete a user if not an admin' do
    sign_in @not_admin
    user_to_delete = create(:student)
    CDO.log.expects(:warn).never
    post :delete_user, params: {user_id: user_to_delete.id}
    assert_response :forbidden
    refute user_to_delete.reload.deleted?
  end

  test "delete_user_progress requires admin authentication" do
    sign_in @not_admin

    post :delete_user_progress, params: {
      csv_data: [{student_id: '123', unit_name: 'course1'}],
      teacher_id: '456'
    }

    assert_response :forbidden
  end

  generate_admin_only_tests_for :manual_pass_form

  test 'manual_pass adds user_level with manual pass' do
    sign_in @admin

    assert_creates(UserLevel) do
      post :manual_pass, params: @manual_pass_params
    end
    user_level = UserLevel.find_by_user_id(@user.id)
    assert_equal @script.id, user_level.script_id
    assert_equal @level.id, user_level.level_id
    assert_equal ActivityConstants::MANUAL_PASS_RESULT, user_level.best_result
  end

  test 'manual_pass adds user_level with manual pass by script name' do
    sign_in @admin

    assert_creates(UserLevel) do
      post :manual_pass,
        params: @manual_pass_params.merge(script_id_or_name: @script.name)
    end
    user_level = UserLevel.find_by_user_id(@user.id)
    assert_equal @script.id, user_level.script_id
    assert_equal @level.id, user_level.level_id
    assert_equal ActivityConstants::MANUAL_PASS_RESULT, user_level.best_result
  end

  test 'manual_pass modifies with user_level with manual pass' do
    sign_in @admin
    UserLevel.create!(
      user: @user, level: @level, script: @script, best_result: 20
    )

    assert_does_not_create(UserLevel) do
      post :manual_pass, params: @manual_pass_params
    end
    user_level = UserLevel.find_by_user_id(@user.id)
    assert_equal @script.id, user_level.script_id
    assert_equal @level.id, user_level.level_id
    assert_equal ActivityConstants::MANUAL_PASS_RESULT, user_level.best_result
  end

  test 'manual_pass does not overwrite previous perfect' do
    sign_in @admin
    UserLevel.create!(
      user: @user, level: @level, script: @script, best_result: 100
    )

    assert_does_not_create(UserLevel) do
      post :manual_pass, params: @manual_pass_params
    end
    user_level = UserLevel.find_by_user_id(@user.id)
    assert_equal @script.id, user_level.script_id
    assert_equal @level.id, user_level.level_id
    assert_equal 100, user_level.best_result
  end

  test 'manual_pass responds forbidden if not admin' do
    sign_in @not_admin

    assert_does_not_create(UserLevel) do
      post :manual_pass, params: @manual_pass_params
    end
    assert_response :forbidden
  end

  generate_admin_only_tests_for :user_progress_form

  test 'user_progress finds user by id' do
    sign_in @admin
    post :user_progress_form, params: {user_identifier: @not_admin.id.to_s}
    assert_select 'h2', 'User information'
  end

  test 'user_progress finds user by username' do
    sign_in @admin
    post :user_progress_form, params: {user_identifier: @not_admin.username}
    assert_select 'h2', 'User information'
  end

  test 'user_progress finds user by email' do
    sign_in @admin
    post :user_progress_form, params: {user_identifier: @not_admin.email}
    assert_select 'h2', 'User information'
  end

  test 'user_progress shows error for non-existent user' do
    sign_in @admin
    post :user_progress_form, params: {user_identifier: "bogus_name"}
    assert_select '.alert-danger', 'User not found'
  end

  test 'user_progress returns progress' do
    user = create(:student)
    script1 = create(:script, :in_single_unit_course, :with_levels, levels_count: 2)
    script2 = create(:script, :in_single_unit_course, :with_levels, levels_count: 1)

    UserScript.create!(user: user, script: script1)
    UserScript.create!(user: user, script: script2)

    sign_in @admin
    post :user_progress_form, params: {user_identifier: user.id.to_s}

    # page has 2 tables:
    # table 1 - user information (1 row)
    # table 2 - script progress (2 rows)
    assert_select "table", 2
    assert_select "#user-info-table tbody tr", 1
    assert_select "#user-scripts-table tbody tr", 2
  end

  test "user_progress for a teacher offers the teacher's own progress for reset" do
    teacher = create(:teacher)
    own_script = create(:script)
    UserScript.create!(user: teacher, script: own_script)

    sign_in @admin
    post :user_progress_form, params: {user_identifier: teacher.id.to_s}

    assert_select "#teacher-self-checkbox[value=?]", teacher.id.to_s
    assert_select "input[name='unit_ids[]'][value=?]", own_script.id.to_s
  end

  test "delete_progress_form returns error if not admin" do
    sign_in @not_admin
    get :delete_progress_form, params: {user_id: @user.id, script_id: @script.id}
    assert_response :forbidden
  end

  test 'delete_progress_form returns correct data' do
    sign_in @admin

    UserLevel.create!(user: @user, script: @script, level: @level1, best_result: 0)
    UserLevel.create!(user: @user, script: @script, level: @level2, best_result: 10)
    UserLevel.create!(user: @user, script: @script, level: @level3, best_result: 100)

    get :delete_progress_form, params: {user_id: @user.id, script_id: @script.id}
    assert_response :success
    assert_select "strong" do  |elements|
      assert_equal 4, elements.length
      assert_equal @user.username, elements[1].text
      assert_equal @script.name, elements[2].text
      assert_equal 3, elements[3].text.to_i   # count of user_level rows
    end
  end

  test "delete_progress returns error if not admin" do
    sign_in @not_admin
    CDO.log.expects(:warn).never
    post :delete_progress, params: {user_id: @user.id, script_id: @script.id}
    assert_response :forbidden
  end

  test "delete_progress raises error if reason is empty" do
    sign_in @admin
    CDO.log.expects(:warn).never
    assert_raises(ActionController::ParameterMissing) do
      post :delete_progress, params: {user_id: @user.id, script_id: @script.id, reason: ''}
    end
  end

  test "delete_user_progress validates CSV data structure for unit-specific deletion" do
    sign_in @admin

    @controller.stubs(:execute_delete_script).returns(true)
    File.stubs(:read).returns("Dry run output")
    File.expects(:read).returns("Script output")

    post :delete_user_progress, params: {
      csv_data: [
        {student_id: '123', unit_name: 'course1'},
        {student_id: '456', unit_name: 'course2'}
      ],
      teacher_id: '789',
      dry_run: true
    }

    assert_response :success
  end

  test "delete_user_progress validates CSV data structure for all-units deletion" do
    sign_in @admin

    # Mock the system call
    @controller.stubs(:execute_delete_script).returns(true)
    File.expects(:read).returns("Script output")

    post :delete_user_progress, params: {
      csv_data: [
        {student_id: '123'},
        {student_id: '456'}
      ],
      teacher_id: '789',
      dry_run: true
    }

    assert_response :success
  end

  test "delete_user_progress handles dry_run parameter" do
    sign_in @admin

    # Test dry run (empty commit flag)
    @controller.stubs(:execute_delete_script).returns(true)
    File.stubs(:read).returns("Dry run output")

    post :delete_user_progress, params: {
      csv_data: [{student_id: '123', unit_name: 'course1'}],
      teacher_id: '456',
      dry_run: true
    }

    assert_response :success
    response_json = JSON.parse(response.body)
    assert_equal true, response_json['dry_run']
    assert_equal "Dry run completed successfully", response_json['message']
  end

  test "delete_user_progress handles dry_run with string 'true'" do
    sign_in @admin

    @controller.stubs(:execute_delete_script).returns(true)
    File.stubs(:read).returns("Dry run output")

    post :delete_user_progress, params: {
      csv_data: [{student_id: '123', unit_name: 'course1'}],
      teacher_id: '456',
      dry_run: 'true'
    }

    assert_response :success
    response_json = JSON.parse(response.body)
    assert_equal true, response_json['dry_run']
    assert_equal "Dry run completed successfully", response_json['message']
  end

  test "delete_user_progress handles actual deletion" do
    sign_in @admin

    # Test actual deletion (for-real commit flag)
    @controller.stubs(:execute_delete_script).returns(true)
    File.stubs(:read).returns("Deletion output")

    post :delete_user_progress, params: {
      csv_data: [{student_id: '123', unit_name: 'course1'}],
      teacher_id: '456',
      dry_run: false
    }

    assert_response :success
    response_json = JSON.parse(response.body)
    assert_equal false, response_json['dry_run']
    assert_equal "Progress deletion completed successfully", response_json['message']
  end

  test "delete_user_progress handles actual deletion with string 'false'" do
    sign_in @admin

    @controller.stubs(:execute_delete_script).returns(true)
    File.stubs(:read).returns("Deletion output")

    post :delete_user_progress, params: {
      csv_data: [{student_id: '123', unit_name: 'course1'}],
      teacher_id: '456',
      dry_run: 'false'
    }

    assert_response :success
    response_json = JSON.parse(response.body)
    assert_equal false, response_json['dry_run']
    assert_equal "Progress deletion completed successfully", response_json['message']
  end

  test "delete_user_progress cleans up temporary files on success" do
    sign_in @admin

    temp_file_mock = mock('tempfile')
    output_file_mock = mock('output_file')

    Tempfile.expects(:new).with(['delete_progress', '.csv']).returns(temp_file_mock)
    Tempfile.expects(:new).with('script_output').returns(output_file_mock)

    temp_file_mock.expects(:path).returns('/tmp/test.csv').at_least_once
    output_file_mock.expects(:path).returns('/tmp/output').at_least_once

    CSV.expects(:open).yields(mock('csv').tap {|csv| csv.expects(:<<).twice})

    @controller.stubs(:execute_delete_script).returns(true)
    File.expects(:read).returns("Success")

    # Verify cleanup calls
    temp_file_mock.expects(:unlink)
    output_file_mock.expects(:unlink)

    post :delete_user_progress, params: {
      csv_data: [{student_id: '123', unit_name: 'course1'}],
      teacher_id: '456'
    }

    assert_response :success
  end

  test "delete_user_progress cleans up temporary files on exception" do
    sign_in @admin

    temp_file_mock = mock('tempfile')
    output_file_mock = mock('output_file')

    Tempfile.expects(:new).with(['delete_progress', '.csv']).returns(temp_file_mock)
    Tempfile.expects(:new).with('script_output').returns(output_file_mock)

    temp_file_mock.expects(:path).returns('/tmp/test.csv')

    # Cause an exception during CSV writing
    CSV.expects(:open).raises(StandardError.new("Test exception"))

    # Verify cleanup still happens
    temp_file_mock.expects(:unlink)
    output_file_mock.expects(:unlink)

    post :delete_user_progress, params: {
      csv_data: [{student_id: '123', unit_name: 'course1'}],
      teacher_id: '456'
    }

    assert_response :internal_server_error
    response_json = JSON.parse(response.body)
    assert_equal 'Internal server error', response_json['error']
  end

  test "delete_progress deletes script progress" do
    sign_in @admin
    reason = 'Testing'

    UserScript.create!(user: @user, script: @script)
    assert_equal 1, @user.user_scripts.count

    log_payload = {event: "delete_progress", namespace: 'admin', request_id: request.request_id,
                    authenticated_user_id: @admin.id, affected_user_id: @user.id, script_id: @script.id.to_s, reason: reason}
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :delete_progress, params: {user_id: @user.id, script_id: @script.id, reason: reason}
    @user.reload
    assert_equal 0, @user.user_scripts.count
  end

  test "delete_progress deletes level progress" do
    sign_in @admin

    UserLevel.create!(user: @user, script: @script, level: @level1, best_result: 100)
    UserLevel.create!(user: @user, script: @script, level: @level2, best_result: 50)
    assert_equal 2, @user.user_levels_by_level(@script).count

    post :delete_progress, params: {user_id: @user.id, script_id: @script.id, reason: 'Testing'}
    assert_equal 0, @user.user_levels_by_level(@script).count
  end

  test "delete_progress deletes channel tokens" do
    # TODO: Write this test after the work to add script_ids to channel tokens is completed.
  end

  test "delete_progress deletes teacher feedback" do
    sign_in @admin

    teacher = create(:teacher)
    student = create(:student)
    section = create(:section, teacher: teacher)
    section.add_student(student)

    TeacherFeedback.create!(teacher: teacher, student: student, script: @script, level: @level1)
    TeacherFeedback.create!(teacher: teacher, student: student, script: @script, level: @level1)
    TeacherFeedback.create!(teacher: teacher, student: student, script: @script, level: @level2)
    TeacherFeedback.create!(teacher: teacher, student: student, script: @script, level: @level3)
    assert_equal 3, TeacherFeedback.get_latest_feedbacks_received(student.id, nil, @script.id).count

    post :delete_progress, params: {user_id: student.id, script_id: @script.id, reason: 'Testing'}
    assert_equal 0, TeacherFeedback.get_latest_feedbacks_received(student.id, nil, @script.id).count
  end

  test "delete_progress for driver leaves pairing record" do
    driver = create(:student)
    navigator = create(:student)

    driver_user_level = UserLevel.create!(user: driver, script: @script, level: @level, best_result: 100)
    navigator_user_level = UserLevel.create!(user: navigator, script: @script, level: @level, best_result: 100)
    PairedUserLevel.create!(driver_user_level_id: driver_user_level.id, navigator_user_level_id: navigator_user_level.id)

    # check that we've correctly setup the pairing relationship
    assert navigator_user_level.navigator?
    assert_equal 1, PairedUserLevel.pairs(navigator_user_level).count

    # delete the driver's progress
    post :delete_progress, params: {user_id: driver.id, script_id: @script.id, reason: 'Testing'}

    # navigator should still be able to see that they were paired on this level
    # (but can no longer tell who they were paired with)
    navigator_user_level.reload
    assert navigator_user_level.navigator?
    assert_equal 1, PairedUserLevel.pairs(navigator_user_level).count
  end

  test "delete_progress for navigator leaves pairing record" do
    driver = create(:student)
    navigator = create(:student)

    driver_user_level = UserLevel.create!(user: driver, script: @script, level: @level, best_result: 100)
    navigator_user_level = UserLevel.create!(user: navigator, script: @script, level: @level, best_result: 100)
    PairedUserLevel.create!(driver_user_level_id: driver_user_level.id, navigator_user_level_id: navigator_user_level.id)

    # check that we've correctly setup the pairing relationship
    assert driver_user_level.driver?
    assert_equal 1, PairedUserLevel.pairs(driver_user_level).count

    # delete the navigator's progress
    post :delete_progress, params: {user_id: navigator.id, script_id: @script.id, reason: 'Testing'}

    # driver should still be able to see that they were paired on this level
    # (but can no longer tell who they were paired with)
    driver_user_level.reload
    assert driver_user_level.driver?
    assert_equal 1, PairedUserLevel.pairs(driver_user_level).count
  end

  test "delete_progress deletes code reviews" do
    sign_in @admin

    review1 = create(:code_review, user_id: @project_owner.id, script_id: @script.id, level_id: @level1.id, project_id: @project.id)
    create(:code_review_comment, code_review_id: review1.id)

    post :delete_progress, params: {user_id: @project_owner.id, script_id: @script.id, reason: 'Testing'}
    assert_equal 0, CodeReview.where(user_id: @project_owner.id, script_id: @script.id).count
    assert_equal 0, CodeReviewComment.where(code_review_id: review1.id).count
  end

  test "mass_progress_reset returns error if not admin" do
    sign_in @not_admin
    CDO.log.expects(:warn).never
    post :mass_progress_reset, params: {unit_ids: [@script.id], student_ids: [@user.id]}
    assert_response :forbidden
  end

  test "mass_progress_reset deletes progress for every student/unit pair" do
    sign_in @admin

    other_script = create(:script, :in_single_unit_course, :with_levels, levels_count: 1)
    other_student = create(:student)

    UserLevel.create!(user: @user, script: @script, level: @level1, best_result: 100)
    UserLevel.create!(user: other_student, script: @script, level: @level1, best_result: 100)
    UserLevel.create!(user: @user, script: other_script, level: other_script.script_levels.first.level, best_result: 100)

    log_payload = {
      event: 'mass_progress_reset', namespace: 'admin', request_id: request.request_id,
      authenticated_user_id: @admin.id, affected_user_id: 0,
      unit_ids: [@script.id, other_script.id], student_ids: [@user.id, other_student.id]
    }
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :mass_progress_reset, params: {unit_ids: [@script.id, other_script.id], student_ids: [@user.id, other_student.id]}

    assert_response :success
    assert_equal({success: true}, JSON.parse(response.body).symbolize_keys)
    assert_equal 0, UserLevel.where(user_id: [@user.id, other_student.id], script_id: [@script.id, other_script.id]).count
  end

  test "mass_progress_reset requires non-empty unit_ids and student_ids" do
    sign_in @admin

    post :mass_progress_reset, params: {unit_ids: [], student_ids: [@user.id]}
    assert_response :bad_request

    post :mass_progress_reset, params: {unit_ids: [@script.id], student_ids: ['not-a-number']}
    assert_response :bad_request
  end

  generate_admin_only_tests_for :user_projects_form

  test 'user_projects finds user by id' do
    sign_in @admin
    post :user_projects_form, params: {user_identifier: @not_admin.id.to_s}
    assert_select 'h2', 'User information'
  end

  test 'user_projects finds user by username' do
    sign_in @admin
    post :user_projects_form, params: {user_identifier: @not_admin.username}
    assert_select 'h2', 'User information'
  end

  test 'user_projects finds user by email' do
    sign_in @admin
    post :user_projects_form, params: {user_identifier: @not_admin.email}
    assert_select 'h2', 'User information'
  end

  test 'user_projects shows error for non-existent user' do
    sign_in @admin
    post :user_projects_form, params: {user_identifier: "bogus_name"}
    assert_select '.alert-danger', 'User not found'
  end

  test 'user_projects returns projects' do
    ProjectsList.stubs(:fetch_personal_projects_for_admin).returns(
      [
        {
          "channel" => "CcBZUYYB_u4BP3kXOpfWow",
          "name" => "My artist project",
          "studentName" => nil,
          "thumbnailUrl" => "/v3/files/CcBZUYYB_u4BP3kXOpfWow/.metadata/thumbnail.png",
          "type" => "artist",
          "updatedAt" => "2022-01-14T15:06:14.990-08:00",
          "publishedAt" => nil,
          "libraryName" => nil,
          "libraryDescription" => nil,
          "libraryPublishedAt" => nil,
          "sharedWith" => []
        }
      ]
    )

    sign_in @admin
    post :user_projects_form, params: {user_identifier: @not_admin.id.to_s}

    # page has 3 tables:
    # table 1 - user information (1 row)
    # table 2 - Projects (1 row)
    # table 3 - Deleted projects (1 rows)
    assert_select "table", 3
    assert_select "table:nth-of-type(1) tbody tr", 1
    assert_select "table:nth-of-type(2) tbody tr", 1
    assert_select "table:nth-of-type(3) tbody tr", 1

    # Both project tables link each row to the project, built from its type and channel.
    assert_select "table:nth-of-type(2) tbody tr a[href$=?]", "/projects/artist/CcBZUYYB_u4BP3kXOpfWow/", 1
    assert_select "table:nth-of-type(3) tbody tr a[href$=?]", "/projects/artist/CcBZUYYB_u4BP3kXOpfWow/", 1
  end

  generate_admin_only_tests_for :user_sections_form

  test 'user_sections finds user by id' do
    sign_in @admin
    get :user_sections_form, params: {user_identifier: @not_admin.id.to_s}
    assert_select 'h2', 'User information'
  end

  test 'user_sections finds user by username' do
    sign_in @admin
    get :user_sections_form, params: {user_identifier: @not_admin.username}
    assert_select 'h2', 'User information'
  end

  test 'user_sections finds user by email' do
    sign_in @admin
    get :user_sections_form, params: {user_identifier: @not_admin.email}
    assert_select 'h2', 'User information'
  end

  test 'user_sections shows error for non-existent user' do
    sign_in @admin
    get :user_sections_form, params: {user_identifier: "bogus_name"}
    assert_select '.alert-danger', 'User not found'
  end

  test 'user_sections returns visible sections sorted by created_at with owner email' do
    student = create(:student)
    owner_one = create(:teacher, email: 'owner_one@example.com')
    owner_two = create(:teacher, email: 'owner_two@example.com')
    co_teacher = create(:teacher, email: 'co_teacher@example.com')

    older_section = create(
      :section,
      user: owner_one,
      name: 'Older Section',
      login_type: Section::LOGIN_TYPE_WORD,
      created_at: 3.days.ago,
      updated_at: 2.days.ago
    )
    newer_section = create(
      :section,
      user: owner_two,
      name: 'Newer Section',
      login_type: Section::LOGIN_TYPE_EMAIL,
      created_at: 1.day.ago,
      updated_at: 12.hours.ago
    )
    hidden_section = create(:section, user: owner_one, hidden: true, name: 'Hidden Section')

    create(:section_instructor, section: older_section, instructor: co_teacher)
    create(:follower, section: newer_section, student_user: student)
    create(:follower, section: older_section, student_user: student)
    create(:follower, section: hidden_section, student_user: student)

    sign_in @admin
    get :user_sections_form, params: {user_identifier: student.id.to_s}

    assert_equal [older_section.id, newer_section.id], assigns(:sections_list).map(&:id)
    assert_select "table", 2
    assert_select "table:nth-of-type(2) tbody tr", 2
    assert_select "table:nth-of-type(2) tbody tr td", text: 'Older Section'
    assert_select "table:nth-of-type(2) tbody tr td", text: 'Newer Section'
    assert_select "table:nth-of-type(2) tbody tr td", text: 'owner_one@example.com'
    assert_select "table:nth-of-type(2) tbody tr td", text: 'owner_two@example.com'
    assert_select "table:nth-of-type(2) tbody tr td", text: 'co_teacher@example.com', count: 0
    assert_select "table:nth-of-type(2) tbody tr td", text: 'Hidden Section', count: 0
  end

  generate_admin_only_tests_for :cap_actions_form

  [:update_cap_state, :grant_cap_permission, :force_cap_permission].each do |action|
    test_user_gets_response_for(
      action,
      name: "non-admin cannot submit #{action}",
      method: :post,
      user: :user,
      params: {user_id: -1, us_state: 'CO'},
      response: :forbidden
    )
    test_user_gets_response_for(
      action,
      name: "signed-out user cannot submit #{action}",
      method: :post,
      params: {user_id: -1, us_state: 'CO'},
      response: :redirect
    )
  end

  test 'cap_actions finds a student by id' do
    student = create(:student)
    sign_in @admin

    get :cap_actions_form, params: {user_identifier: student.id.to_s}

    assert_equal student, assigns(:target_user)
    assert_select 'h2', 'Student information'
  end

  test 'cap_actions finds a student by email' do
    email = 'cap_lookup_student@email.xx'
    student = create(:student, email: email)
    sign_in @admin

    get :cap_actions_form, params: {user_identifier: email}

    assert_equal student, assigns(:target_user)
  end

  test 'cap_actions finds a student by username' do
    student = create(:student)
    sign_in @admin

    get :cap_actions_form, params: {user_identifier: student.username}

    assert_equal student, assigns(:target_user)
  end

  test 'cap_actions does not find a missing user' do
    sign_in @admin

    get :cap_actions_form, params: {user_identifier: 'missing-student'}

    assert_nil assigns(:target_user)
    assert_select '.alert-danger', 'Student not found'
    assert_select 'h2', text: 'Student information', count: 0
  end

  test 'cap_actions does not find a teacher' do
    sign_in @admin

    get :cap_actions_form, params: {user_identifier: @not_admin.id.to_s}

    assert_nil assigns(:target_user)
    assert_select '.alert-danger', 'Student not found'
    assert_select 'h2', text: 'Student information', count: 0
  end

  test 'cap_actions shows student CAP context and admin navigation' do
    student = create(
      :locked_out_child,
      email: 'cap_student@email.xx',
      username: 'cap_student'
    )
    permission_request = create(:parental_permission_request, user: student)
    sign_in @admin

    get :cap_actions_form, params: {user_identifier: student.id.to_s}

    assert_equal permission_request, assigns(:permission_request)
    assert_equal Policies::ChildAccount::StatePolicies.state_policies['CO'], assigns(:cap_state_policy)
    assert_select 'th', text: 'Email'
    assert_select 'td', text: student.id.to_s
    assert_select 'td', text: student.username
    assert_select 'td', text: student.us_state
    assert_select 'td', text: student.cap_status
    assert_select 'td', text: 'Yes'
    assert_select "a[href='#{cap_actions_form_path}']", text: 'CAP Actions'
  end

  test 'update_cap_state changes state and removes compliance' do
    student = create(:locked_out_child)
    sign_in @admin
    log_payload = {
      event: 'update_cap_us_state',
      namespace: 'admin',
      request_id: request.request_id,
      authenticated_user_id: @admin.id,
      affected_user_id: student.id,
      previous_us_state: 'CO',
      new_us_state: 'WA'
    }
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :update_cap_state, params: {user_id: student.id, us_state: 'WA'}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
    assert_equal 'WA', student.reload.us_state
    assert_nil student.cap_status
    assert_equal 'US state updated and CAP compliance removed', flash[:notice]
  end

  test 'update_cap_state bypasses user validation' do
    student = create(:student, us_state: 'WA', country_code: 'US')
    sign_in @admin
    User.any_instance.expects(:save!).with(validate: false).once
    Services::ChildAccount.expects(:remove_compliance).once
    CDO.log.expects(:warn).once

    post :update_cap_state, params: {user_id: student.id, us_state: 'OR'}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
  end

  test 'update_cap_state rejects an invalid state' do
    student = create(:locked_out_child)
    sign_in @admin
    CDO.log.expects(:warn).never

    post :update_cap_state, params: {user_id: student.id, us_state: 'invalid'}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
    assert_equal 'CO', student.reload.us_state
    assert_equal Policies::ChildAccount::ComplianceState::LOCKED_OUT, student.cap_status
    assert_equal 'Invalid US state', flash[:alert]
  end

  test 'update_cap_state rejects a teacher' do
    sign_in @admin
    CDO.log.expects(:warn).never

    post :update_cap_state, params: {user_id: @not_admin.id, us_state: 'CO'}

    assert_redirected_to cap_actions_form_path(user_identifier: @not_admin.id)
    assert_nil @not_admin.reload.us_state
    assert_equal 'Student not found', flash[:alert]
  end

  test 'grant_cap_permission grants the latest request' do
    student = create(:cpa_non_compliant_student)
    older_request = create(
      :parental_permission_request,
      user: student,
      parent_email: 'older_parent@email.xx'
    )
    older_request.update_column(:updated_at, 1.day.ago)
    latest_request = create(
      :parental_permission_request,
      user: student,
      parent_email: 'latest_parent@email.xx'
    )
    sign_in @admin
    Services::ChildAccount.expects(:grant_permission_request!).with(latest_request).once
    log_payload = {
      event: 'grant_cap_permission',
      namespace: 'admin',
      request_id: request.request_id,
      authenticated_user_id: @admin.id,
      affected_user_id: student.id,
      permission_request_id: latest_request.id
    }
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :grant_cap_permission, params: {user_id: student.id}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
    assert_equal 'Parental permission request granted', flash[:notice]
  end

  test 'grant_cap_permission rejects a missing request' do
    student = create(:locked_out_child)
    sign_in @admin
    Services::ChildAccount.expects(:grant_permission_request!).never
    CDO.log.expects(:warn).never

    post :grant_cap_permission, params: {user_id: student.id}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
    assert_equal Policies::ChildAccount::ComplianceState::LOCKED_OUT, student.reload.cap_status
    assert_equal 'No parental permission request exists', flash[:alert]
  end

  test 'grant_cap_permission rejects a stale request submission' do
    student = create(:locked_out_child)
    permission_request = create(:parental_permission_request, user: student)
    permission_request.destroy!
    sign_in @admin
    Services::ChildAccount.expects(:grant_permission_request!).never
    CDO.log.expects(:warn).never

    post :grant_cap_permission, params: {user_id: student.id}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
    assert_equal Policies::ChildAccount::ComplianceState::LOCKED_OUT, student.reload.cap_status
    assert_equal 'No parental permission request exists', flash[:alert]
  end

  test 'force_cap_permission grants permission for an eligible student' do
    student = create(:cpa_non_compliant_student)
    sign_in @admin
    log_payload = {
      event: 'force_cap_permission',
      namespace: 'admin',
      request_id: request.request_id,
      authenticated_user_id: @admin.id,
      affected_user_id: student.id
    }
    CDO.log.expects(:warn).with(log_payload.to_json)

    post :force_cap_permission, params: {user_id: student.id}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
    assert_equal Policies::ChildAccount::ComplianceState::PERMISSION_GRANTED, student.reload.cap_status
    assert_equal 'CAP permission granted', flash[:notice]
  end

  test 'force_cap_permission rejects a student outside a CAP state' do
    student = create(:student, us_state: 'WA', country_code: 'US')
    sign_in @admin
    Services::ChildAccount.expects(:update_compliance).never
    CDO.log.expects(:warn).never

    post :force_cap_permission, params: {user_id: student.id}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
    assert_nil student.reload.cap_status
    assert_equal 'No CAP policy applies to this student', flash[:alert]
  end

  test 'force_cap_permission rejects a student with a permission request' do
    student = create(:locked_out_child)
    create(:parental_permission_request, user: student)
    sign_in @admin
    Services::ChildAccount.expects(:update_compliance).never
    CDO.log.expects(:warn).never

    post :force_cap_permission, params: {user_id: student.id}

    assert_redirected_to cap_actions_form_path(user_identifier: student.id)
    assert_equal Policies::ChildAccount::ComplianceState::LOCKED_OUT, student.reload.cap_status
    assert_equal 'Grant the existing parental permission request instead', flash[:alert]
  end

  test 'force_cap_permission rejects a teacher' do
    sign_in @admin
    Services::ChildAccount.expects(:update_compliance).never
    CDO.log.expects(:warn).never

    post :force_cap_permission, params: {user_id: @not_admin.id}

    assert_redirected_to cap_actions_form_path(user_identifier: @not_admin.id)
    assert_nil @not_admin.reload.cap_status
    assert_equal 'Student not found', flash[:alert]
  end

  generate_admin_only_tests_for :permissions_form

  test 'find user for non-existent email displays no user error' do
    sign_in @admin
    post :permissions_form, params: {search_term: 'nonexistent@example.net'}
    assert_select '.alert-success', 'User Not Found'
  end

  test 'find user for non-existent id displays no user error' do
    sign_in @admin
    post :permissions_form, params: {search_term: -999}
    assert_select '.alert-success', 'User Not Found'
  end

  test 'find user warns when multiple users have same email address' do
    duplicate_user1 = create(:user, email: 'test_duplicate_user1@example.com')
    duplicate_user2 = create(:user, email: 'test_duplicate_user2@example.com')
    duplicate_user2.update_column(:email, 'test_duplicate_user1@example.com')
    duplicate_user2.update_column(:hashed_email, User.hash_email('test_duplicate_user1@example.com'))
    sign_in @admin
    post :permissions_form, params: {search_term: 'test_duplicate_user1@example.com'}
    assert_select 'td', text: duplicate_user1.id.to_s
    assert_select(
      '.alert-success',
      /Matching User IDs - #{duplicate_user1.id},#{duplicate_user2.id}$/
    )
  end

  test 'grant_permission grants user_permission' do
    sign_in @admin

    log_payload = {event: "grant_permission", namespace: 'admin', request_id: request.request_id,
                    authenticated_user_id: @admin.id, affected_user_id: @not_admin.id, permission: UserPermission::LEVELBUILDER}
    CDO.log.expects(:warn).with(log_payload.to_json)

    assert_creates UserPermission do
      post :grant_permission, params: {user_id: @not_admin.id, permission: UserPermission::LEVELBUILDER}
    end
    assert_redirected_to permissions_form_path(search_term: @not_admin.id)
    assert @not_admin.reload.permission?(UserPermission::LEVELBUILDER), 'Permission not granted to user'
  end

  test 'grant_permission noops for student user' do
    sign_in @admin
    CDO.log.expects(:warn).never
    post(
      :grant_permission,
      params: {user_id: @user.id, permission: UserPermission::LEVELBUILDER}
    )
    assert [], @user.reload.permissions
    assert_redirected_to permissions_form_path(search_term: @user.id)
    assert_equal(
      "FAILED: user #{@user.id} could not be found or is not a teacher",
      flash[:alert]
    )
  end

  test 'revoke_permission revokes user_permission' do
    sign_in @admin

    log_payload = {event: "revoke_permission", namespace: 'admin', request_id: request.request_id,
                    authenticated_user_id: @admin.id, affected_user_id: @facilitator.id, permission: UserPermission::FACILITATOR}
    CDO.log.expects(:warn).with(log_payload.to_json)

    assert_destroys(UserPermission) do
      get :revoke_permission, params: {user_id: @facilitator.id, permission: UserPermission::FACILITATOR}
    end
    refute @facilitator.reload.permission?(UserPermission::FACILITATOR)
  end

  test 'find users with permission finds users' do
    sign_in @admin
    get :permissions_form, params: {permission: UserPermission::FACILITATOR}
    assert_select 'td', text: @facilitator.id.to_s
  end

  test 'bulk_grant_permission grants multiple user_permissions' do
    sign_in @admin
    teacher = create(:teacher)

    log_payload1 =  {event: "bulk_grant_permission", namespace: 'admin', request_id: request.request_id,
                    authenticated_user_id: @admin.id, affected_user_id: @not_admin.id, permission: UserPermission::LEVELBUILDER}
    CDO.log.expects(:warn).with(log_payload1.to_json)

    log_payload2 = {event: "bulk_grant_permission", namespace: 'admin', request_id: request.request_id,
                     authenticated_user_id: @admin.id, affected_user_id: teacher.id, permission: UserPermission::LEVELBUILDER}
    CDO.log.expects(:warn).with(log_payload2.to_json)

    assert_difference 'UserPermission.count', 2 do
      post :bulk_grant_permission, params: {emails: "#{@not_admin.email}\r\n#{teacher.email}", bulk_permission: UserPermission::LEVELBUILDER}
    end
    assert_redirected_to permissions_form_path
    assert @not_admin.reload.permission?(UserPermission::LEVELBUILDER), 'Permission not granted to user'
    assert teacher.reload.permission?(UserPermission::LEVELBUILDER), 'Permission not granted to user'
    assert_equal(
      "#{UserPermission::LEVELBUILDER.titleize} Permission added for 2 Users",
      flash[:notice]
    )
    assert_nil flash[:alert]
  end

  test 'bulk_grant_permission does not grant user_permissions for student user' do
    sign_in @admin
    student_email = 'student@email.xx'
    student = create(:student, email: student_email)
    CDO.log.expects(:warn).never
    assert_does_not_create UserPermission do
      post :bulk_grant_permission, params: {emails: student_email, bulk_permission: UserPermission::LEVELBUILDER}
    end
    assert_redirected_to permissions_form_path
    refute student.reload.permission?(UserPermission::LEVELBUILDER), 'Permission granted to student'
    assert_equal(
      "FAILED: These Users could not be found or are not teachers: #{student_email}",
      flash[:alert]
    )
    assert_nil flash[:notice]
  end

  test 'bulk_grant_permission only grants user_permission for teachers in mixed list' do
    sign_in @admin
    student_email = 'student@email.xx'
    student = create(:student, email: student_email)
    CDO.log.expects(:warn).once
    assert_difference 'UserPermission.count' do
      post :bulk_grant_permission, params: {emails: "#{@not_admin.email}\r\n#{student_email}", bulk_permission: UserPermission::LEVELBUILDER}
    end
    assert_redirected_to permissions_form_path
    assert @not_admin.reload.permission?(UserPermission::LEVELBUILDER), 'Permission not granted to user'
    refute student.reload.permission?(UserPermission::LEVELBUILDER), 'Permission granted to student'
    assert_equal(
      "#{UserPermission::LEVELBUILDER.titleize} Permission added for 1 User",
      flash[:notice]
    )
    assert_equal(
      "FAILED: These Users could not be found or are not teachers: #{student_email}",
      flash[:alert]
    )
  end

  test 'bulk_grant_permission does not create duplicate permission or error if user already has user_permission' do
    sign_in @admin
    levelbuilder = create(:levelbuilder)
    assert_does_not_create UserPermission do
      post :bulk_grant_permission, params: {emails: levelbuilder.email, bulk_permission: UserPermission::LEVELBUILDER}
    end
    assert_redirected_to permissions_form_path
    assert levelbuilder.reload.permission?(UserPermission::LEVELBUILDER), 'Permission not granted to user'
    assert_equal(
      "#{UserPermission::LEVELBUILDER.titleize} Permission added for 1 User",
      flash[:notice]
    )
    assert_nil flash[:alert]
  end

  generate_admin_only_tests_for :studio_person_form

  generate_admin_only_tests_for :log_token_form

  test_user_gets_response_for(
    :resolve_log_token,
    method: :post,
    user: :user,
    params: {log_token: SecureRandom.uuid, reason: 'authorization check'},
    response: :forbidden
  )
  test_redirect_to_sign_in_for :resolve_log_token, method: :post

  test 'log_token_form renders without tokens when no user_id param given' do
    sign_in @admin
    get :log_token_form
    assert_response :success
    assert_select 'code', 0
  end

  test 'log_token_form lists the tokens a user already has' do
    sign_in @admin
    token = @not_admin.log_token(destination: User::LogToken::SENTRY)

    get :log_token_form, params: {user_id: @not_admin.id}
    assert_response :success
    assert_select 'tbody tr', 1
    assert_select 'code', text: token
  end

  test 'log_token_form lists a token from an earlier school year' do
    sign_in @admin
    superseded = User::LogToken.create!(
      user_id: @not_admin.id,
      destination: User::LogToken::SENTRY,
      period: Policies::SchoolYear.starting_year - 1,
      uuid: SecureRandom.uuid,
    )

    get :log_token_form, params: {user_id: @not_admin.id}
    assert_response :success
    assert_select 'code', text: superseded.uuid
  end

  test 'log_token_form mints nothing for a user with no tokens' do
    sign_in @admin

    assert_no_difference -> {User::LogToken.where(user_id: @not_admin.id).count} do
      get :log_token_form, params: {user_id: @not_admin.id}
    end
    assert_response :success
    assert_select 'code', 0
  end

  test 'log_token_form does not render the raw user id as a token' do
    sign_in @admin
    get :log_token_form, params: {user_id: @not_admin.id}
    assert_response :success
    assert_select 'code', text: @not_admin.id.to_s, count: 0
  end

  test 'log_token_form rejects a non-numeric user id' do
    sign_in @admin
    get :log_token_form, params: {user_id: 'not-an-id'}
    assert_response :success
    assert_select 'code', 0
    assert_select 'p.text-danger', text: /Enter a numeric user id/
  end

  test 'log_token_form rejects a user id outside the users.id range' do
    sign_in @admin
    get :log_token_form, params: {user_id: '99999999999'}
    assert_response :success
    assert_select 'code', 0
  end

  test 'log_token_form logs the lookup' do
    sign_in @admin

    log_payload = {event: 'log_token_lookup', namespace: 'admin', request_id: request.request_id, authenticated_user_id: @admin.id, affected_user_id: @not_admin.id}
    CDO.log.expects(:warn).with(log_payload.to_json)

    get :log_token_form, params: {user_id: @not_admin.id}
  end

  test 'resolve_log_token identifies the user behind a token' do
    sign_in @admin
    token = @not_admin.log_token(destination: User::LogToken::SENTRY)

    post :resolve_log_token, params: {log_token: token, reason: 'zendesk 4821'}
    assert_response :success
    assert_select 'td', text: @not_admin.id.to_s
  end

  test 'resolve_log_token refuses without a reason' do
    sign_in @admin
    token = @not_admin.log_token(destination: User::LogToken::SENTRY)

    post :resolve_log_token, params: {log_token: token, reason: ''}
    assert_response :success
    assert_select 'td', text: @not_admin.id.to_s, count: 0
  end

  test 'resolve_log_token reports an unreadable token without raising' do
    sign_in @admin

    post :resolve_log_token, params: {log_token: 'not-a-uuid', reason: 'fishing'}
    assert_response :success
  end

  test 'resolve_log_token audits through the primitive with the acting admin and reason' do
    sign_in @admin
    token = @not_admin.log_token(destination: User::LogToken::SENTRY)
    User::LogToken.expects(:resolve).with do |passed_token, options|
      passed_token == token &&
        options[:actor_id] == @admin.id &&
        options[:reason] == 'zendesk 4821'
    end.returns({user_id: @not_admin.id, destination: User::LogToken::SENTRY, period: Policies::SchoolYear.starting_year})

    post :resolve_log_token, params: {log_token: token, reason: 'zendesk 4821'}
  end

  test 'resolve_log_token filters the submitted token from request logs' do
    sign_in @admin
    token = @not_admin.log_token(destination: User::LogToken::SENTRY)

    post :resolve_log_token, params: {log_token: token, reason: 'zendesk 4821'}
    assert_equal '[FILTERED]', @request.filtered_parameters['log_token']
  end

  generate_admin_only_tests_for :lookup_by_email_form

  test 'lookup_by_email_form renders without results when no email param given' do
    sign_in @admin
    get :lookup_by_email_form
    assert_response :success
    assert_select 'table', 0
  end

  test 'lookup_by_email_form shows no results message for unknown email' do
    sign_in @admin
    get :lookup_by_email_form, params: {email: 'nobody@example.com'}
    assert_response :success
    assert_select 'table', 0
    assert_select 'p', text: /No user accounts found/
  end

  test 'lookup_by_email_form finds user by email' do
    sign_in @admin
    get :lookup_by_email_form, params: {email: @not_admin.email}
    assert_response :success
    assert_select 'tbody tr', 1
    assert_select 'td', text: @not_admin.id.to_s
  end

  test 'lookup_by_email_form shows credential_type for found user' do
    sign_in @admin
    get :lookup_by_email_form, params: {email: @not_admin.email}
    assert_response :success
    assert_select 'td', text: AuthenticationOption::EMAIL
  end

  test 'lookup_by_email_form finds multiple users sharing the same hashed email' do
    email = 'shared@example.com'
    user1 = create(:teacher, email: email)
    # Create a second user with a Clever auth option for the same email.
    # Clever is an UNTRUSTED_EMAIL_CREDENTIAL_TYPE so uniqueness validation is skipped,
    # allowing two users to share the same hashed_email in authentication_options.
    user2 = create(:teacher)
    create(:authentication_option,
      user: user2,
      email: email,
      credential_type: AuthenticationOption::CLEVER,
      authentication_id: "clever_#{user2.id}"
    )

    sign_in @admin
    get :lookup_by_email_form, params: {email: email}
    assert_response :success
    assert_select 'tbody tr', 2
    assert_select 'td', text: user1.id.to_s
    assert_select 'td', text: user2.id.to_s
  end

  test 'lookup_by_email_form finds user by hashed email' do
    sign_in @admin
    hashed_email = AuthenticationOption.hash_email(@not_admin.email)
    get :lookup_by_email_form, params: {email: hashed_email}
    assert_response :success
    assert_select 'tbody tr', 1
    assert_select 'td', text: @not_admin.id.to_s
  end

  test 'lookup_by_email_form shows all credential_types for a user with multiple auth options' do
    email = 'multi_auth@example.com'
    user = create(:teacher, email: email)
    create(:authentication_option,
      user: user,
      email: email,
      credential_type: AuthenticationOption::CLEVER,
      authentication_id: "clever_#{user.id}"
    )

    sign_in @admin
    get :lookup_by_email_form, params: {email: email}
    assert_response :success
    assert_select 'tbody tr', 1
    assert_select 'td', text: /email/
    assert_select 'td', text: /clever/
  end
end
