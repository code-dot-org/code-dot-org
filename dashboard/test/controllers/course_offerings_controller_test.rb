require 'test_helper'

class CourseOfferingsControllerTest < ActionController::TestCase
  include Devise::Test::ControllerHelpers

  setup do
    Rails.application.config.stubs(:levelbuilder_mode).returns true

    # stub writes so that we dont actually make updates to filesystem
    File.stubs(:write)

    @levelbuilder = create(:levelbuilder)

    @course_offering = create(:course_offering, display_name: 'Course Offering Name', marketing_initiative: 'HOC', is_featured: false)

    @update_params = {
      key: @course_offering.key,
      display_name: 'New Display Name',
      marketing_initiative: 'CSF',
      is_featured: false
    }
  end

  # only levelbuilders can edit or update course offerings
  test_user_gets_response_for :edit, params: -> {{key: @course_offering.key}}, user: nil, response: :redirect
  test_user_gets_response_for :edit, params: -> {{key: @course_offering.key}}, user: :student, response: :forbidden
  test_user_gets_response_for :edit, params: -> {{key: @course_offering.key}}, user: :teacher, response: :forbidden
  test_user_gets_response_for :edit, params: -> {{key: @course_offering.key}}, user: :levelbuilder, response: :success

  # only levelbuilders can update
  test_user_gets_response_for :update, params: -> {{key: @course_offering.key}}, user: nil, response: :redirect, redirected_to: '/users/sign_in'
  test_user_gets_response_for :update, params: -> {@update_params}, user: :student, response: :forbidden
  test_user_gets_response_for :update, params: -> {@update_params}, user: :teacher, response: :forbidden
  test_user_gets_response_for :update, params: -> {@update_params}, user: :levelbuilder, response: :success

  test 'update course offering updates fields' do
    sign_in @levelbuilder

    course_offering = create(:course_offering, display_name: 'Course Offering Name', marketing_initiative: 'HOC', is_featured: true)

    put :update, params: {
      key: course_offering.key,
      display_name: 'New Display Name',
      marketing_initiative: 'CSD',
      is_featured: false,
      facilitator_course_permissions: ["CS Fundamentals", "CS Principles", "CS Discoveries"]
    }

    course_offering.reload

    assert_equal 'New Display Name', course_offering.display_name
    assert_equal 'CSD', course_offering.marketing_initiative
    assert_equal false, course_offering.is_featured
    assert_equal ["CS Fundamentals", "CS Principles", "CS Discoveries"], course_offering.facilitator_course_permissions
  end

  test 'update course offering updates fields with nested strong parameters' do
    sign_in @levelbuilder

    course_offering = create(:course_offering, display_name: 'Course Offering Name', marketing_initiative: 'HOC', is_featured: true)

    put :update, params: {
      key: course_offering.key,
      course_offering: {
        display_name: 'New Display Name',
        marketing_initiative: 'CSD',
        is_featured: false,
        facilitator_course_permissions: ["CS Fundamentals", "CS Principles", "CS Discoveries"]
      }
    }

    course_offering.reload

    assert_equal 'New Display Name', course_offering.display_name
    assert_equal 'CSD', course_offering.marketing_initiative
    assert_equal false, course_offering.is_featured
    assert_equal ["CS Fundamentals", "CS Principles", "CS Discoveries"], course_offering.facilitator_course_permissions
  end

  test_user_gets_response_for :recommended_course_offerings, user: nil, response: :redirect
  test_user_gets_response_for :recommended_course_offerings, user: :student, response: :forbidden

  test 'recommended_course_offerings returns catalog summaries in the order of the DCDO flag' do
    CourseOffering.destroy_all
    first = create_catalog_course_offering('rec-first')
    second = create_catalog_course_offering('rec-second')
    DCDO.set('curriculum-quick-assign-recs-keys', [second.key, first.key])
    sign_in create(:teacher)

    get :recommended_course_offerings

    assert_response :success
    summaries = JSON.parse(response.body)
    assert_equal [second.key, first.key], summaries.pluck('key')
    assert_equal second.summarize_for_catalog.keys.map(&:to_s).sort, summaries.first.keys.sort
  end

  test 'recommended_course_offerings defaults to QUICK_ASSIGN_RECOMMENDED_KEYS' do
    CourseOffering.destroy_all
    CourseOffering::QUICK_ASSIGN_RECOMMENDED_KEYS.each {|key| create_catalog_course_offering(key)}
    sign_in create(:teacher)

    get :recommended_course_offerings

    assert_response :success
    assert_equal CourseOffering::QUICK_ASSIGN_RECOMMENDED_KEYS, JSON.parse(response.body).pluck('key')
  end

  test 'recommended_course_offerings omits unknown and unpublished keys' do
    CourseOffering.destroy_all
    published = create_catalog_course_offering('rec-published')
    unpublished = create_catalog_course_offering('rec-unpublished', published_state: 'in_development')
    DCDO.set('curriculum-quick-assign-recs-keys', ['no-such-key', unpublished.key, published.key])
    sign_in create(:teacher)

    get :recommended_course_offerings

    assert_response :success
    assert_equal [published.key], JSON.parse(response.body).pluck('key')
  end

  # Builds an offering that CourseOffering.assignable_published_for_students_course_offerings
  # returns when published_state is 'stable'. See the helper of the same name in
  # curriculum_catalog_controller_test.rb for why it goes through add_course_offering.
  private def create_catalog_course_offering(key, published_state: 'stable')
    content_root = create(
      :single_unit_course,
      family_name: key,
      version_year: '1991',
      published_state: published_state,
      instructor_audience: 'universal_instructor',
      participant_audience: 'student'
    )
    CourseOffering.add_course_offering(content_root)
  end
end
