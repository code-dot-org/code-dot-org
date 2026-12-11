require 'test_helper'

class ProjectCommitsControllerTest < ActionController::TestCase
  test "can create project commit" do
    student = create(:student)
    sign_in student

    @controller.expects(:get_storage_id_and_project_id).with("abcdef").returns([123, 654])
    @controller.expects(:user_id_for_storage_id).with(123).returns(student.id)
    assert_creates(ProjectCommit) do
      post :create, params: {storage_id: 'abcdef', version_id: 'fghj', comment: 'This is a comment'}
    end
    project_commit = ProjectCommit.find_by(project_id: 654, object_version_id: 'fghj')
    refute_nil project_commit
    assert_equal 'This is a comment', project_commit.comment
  end

  test "cannot create project commit on another user's project" do
    owner = create(:student)
    viewer = create(:student)
    sign_in viewer

    @controller.expects(:get_storage_id_and_project_id).with("abcdef").returns([123, 654])
    @controller.expects(:user_id_for_storage_id).with(123).returns(owner.id)
    assert_does_not_create(ProjectCommit) do
      post :create, params: {storage_id: 'abcdef', version_id: 'fghj', comment: 'Not my project'}
    end
    assert_response :forbidden
  end

  test "duplicate project commit submission preserves original comment" do
    student = create(:student)
    sign_in student

    # Create the first commit.
    @controller.expects(:get_storage_id_and_project_id).with("abcdef").returns([123, 654]).twice
    @controller.expects(:user_id_for_storage_id).with(123).returns(student.id).twice
    post :create, params: {storage_id: 'abcdef', version_id: 'version123', comment: 'Original comment'}

    # Verify it was created.
    project_commit = ProjectCommit.find_by(project_id: 654, object_version_id: 'version123')
    assert_equal 'Original comment', project_commit.comment

    # Attempt to create a duplicate with a different comment.
    assert_does_not_create(ProjectCommit) do
      post :create, params: {storage_id: 'abcdef', version_id: 'version123', comment: 'Duplicate comment'}
    end

    # Verify the original comment is preserved
    project_commit.reload
    assert_equal 'Original comment', project_commit.comment
    assert_response :conflict
    response_json = JSON.parse(@response.body)
    assert_equal 'A comment already exists for this project version.', response_json['error']
  end

  test "duplicate project commit submission notifies Honeybadger" do
    student = create(:student)
    sign_in student

    # Create the first commit.
    @controller.expects(:get_storage_id_and_project_id).with("abcdef").returns([123, 654]).twice
    @controller.expects(:user_id_for_storage_id).with(123).returns(student.id).twice
    post :create, params: {storage_id: 'abcdef', version_id: 'version456', comment: 'First comment'}

    # Attempt to create a duplicate - expect Honeybadger notification
    Honeybadger.expects(:notify).with(
      'Duplicate project commit submission detected.',
      context: {
        project_id: 654,
        object_version_id: 'version456',
        existing_comment: 'First comment',
        attempted_comment: 'Second comment',
        user_id: student.id
      }
    )

    post :create, params: {storage_id: 'abcdef', version_id: 'version456', comment: 'Second comment'}
    assert_response :conflict
    response_json = JSON.parse(@response.body)
    assert_equal 'A comment already exists for this project version.', response_json['error']
  end

  test "can fetch project commits of own project" do
    student = create(:student)
    sign_in student

    fake_storage_id = 123
    fake_project_id = 654
    fake_channel_id = 'abcdef'
    @controller.expects(:user_id_for_storage_id).with(fake_storage_id).returns(student.id)
    @controller.expects(:get_storage_id_and_project_id).with(fake_channel_id).returns([fake_storage_id, fake_project_id])

    create(:project_commit, project_id: fake_project_id, comment: "First comment", created_at: 2.days.ago)
    create(:project_commit, project_id: fake_project_id, comment: "Second comment", created_at: 1.day.ago)
    create(:project_commit, project_id: fake_project_id, comment: "Third comment")

    get :project_commits, params: {channel_id: fake_channel_id}
    assert_response :ok

    returned_commits = JSON.parse(@response.body)
    assert_equal 3, returned_commits.length
    assert_equal(['First comment', 'Second comment', 'Third comment'], returned_commits.map {|c| c['comment']})
  end

  test "can fetch project commits and blank comments are filtered out" do
    student = create(:student)
    sign_in student

    fake_storage_id = 123
    fake_project_id = 654
    fake_channel_id = 'abcdef'
    @controller.expects(:user_id_for_storage_id).with(fake_storage_id).returns(student.id)
    @controller.expects(:get_storage_id_and_project_id).with(fake_channel_id).returns([fake_storage_id, fake_project_id])

    create(:project_commit, project_id: fake_project_id, comment: "First comment", created_at: 2.days.ago)
    create(:project_commit, project_id: fake_project_id, comment: "", created_at: 1.day.ago)
    create(:project_commit, project_id: fake_project_id, comment: "Third comment")

    get :project_commits, params: {channel_id: fake_channel_id}
    assert_response :ok

    returned_commits = JSON.parse(@response.body)
    assert_equal 2, returned_commits.length
    assert_equal(['First comment', 'Third comment'], returned_commits.map {|c| c['comment']})
  end

  test "can fetch project commits of students project if their teacher" do
    teacher = create(:teacher)
    section = create(:section, user: teacher)
    student = create(:follower, section: section).student_user
    sign_in teacher

    fake_storage_id = 123
    fake_project_id = 654
    fake_channel_id = 'abcdef'
    @controller.expects(:user_id_for_storage_id).with(fake_storage_id).returns(student.id)
    @controller.expects(:get_storage_id_and_project_id).with(fake_channel_id).returns([fake_storage_id, fake_project_id])

    create(:project_commit, project_id: fake_project_id, comment: "Third comment")

    get :project_commits, params: {channel_id: fake_channel_id}
    assert_response :ok
  end

  test "can fetch project commits of another students project if in the same code review group" do
    section = create(:section, code_review_expires_at: 1.year.from_now)
    group = create(:code_review_group, section: section)

    project_owner_student = create(:student)
    follower1 = create(:follower, section: section, student_user: project_owner_student)
    create(:code_review_group_member, code_review_group: group, follower: follower1)

    student_reviewer = create(:student)
    follower2 = create(:follower, section: section, student_user: student_reviewer)
    create(:code_review_group_member, code_review_group: group, follower: follower2)
    sign_in student_reviewer

    fake_storage_id = 123
    fake_project_id = 654
    fake_channel_id = 'abcdef'
    @controller.expects(:user_id_for_storage_id).with(fake_storage_id).returns(project_owner_student.id)
    @controller.expects(:get_storage_id_and_project_id).with(fake_channel_id).returns([fake_storage_id, fake_project_id])
    create(:code_review, user_id: project_owner_student.id, project_id: fake_project_id)

    create(:project_commit, project_id: fake_project_id, comment: "Third comment")

    get :project_commits, params: {channel_id: fake_channel_id}
    assert_response :ok
  end

  test "cannot fetch project commits of a user who isnt in the same code review group" do
    section = create(:section, code_review_expires_at: 1.year.from_now)
    project_owner_student = create(:student)
    group1 = create(:code_review_group, section: section)
    follower1 = create(:follower, section: section, student_user: project_owner_student)
    create(:code_review_group_member, code_review_group: group1, follower: follower1)

    student_reviewer = create(:student)
    group2 = create(:code_review_group, section: section)
    follower2 = create(:follower, section: section, student_user: student_reviewer)
    create(:code_review_group_member, code_review_group: group2, follower: follower2)
    sign_in student_reviewer

    fake_storage_id = 123
    fake_project_id = 654
    fake_channel_id = 'abcdef'
    @controller.expects(:user_id_for_storage_id).with(fake_storage_id).returns(project_owner_student.id)
    @controller.expects(:get_storage_id_and_project_id).with(fake_channel_id).returns([fake_storage_id, fake_project_id])
    create(:code_review, user_id: project_owner_student.id, project_id: fake_project_id)

    create(:project_commit, project_id: fake_project_id, comment: "Third comment")

    get :project_commits, params: {channel_id: fake_channel_id}
    assert_response :not_found
  end
end
