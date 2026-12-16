require 'test_helper'
require_relative '../omniauth/utils'

module RegistrationsControllerTests
  #
  # Tests full integration of email signup
  #
  class EmailTest < ActionDispatch::IntegrationTest
    include OmniauthCallbacksControllerTests::Utils
    include Minitest::RSpecMocks

    setup do
      stub_firehose
    end

    test "student in new sign-up" do
      email = Faker::Internet.unique.email

      post '/users/begin_sign_up', params: {
        user: {
          email: email,
          password: 'mypassword',
          password_confirmation: 'mypassword',
          user_type: User::TYPE_STUDENT,
        }
      }
      assert PartialRegistration.in_progress? session

      assert_creates(User) {finish_email_sign_up(User::TYPE_STUDENT, email)}
      refute PartialRegistration.in_progress? session

      created_user = User.find signed_in_user_id
      assert_equal User.hash_email(email), created_user.hashed_email
    ensure
      created_user&.destroy!
    end

    test "student sign-up carries signed-out level progress into the new account" do
      script_level = create(:script_level)
      post_signed_out_milestone(script_level)

      email = Faker::Internet.unique.email
      post '/users/begin_sign_up', params: begin_sign_up_params(email, 'mypassword')
      assert_creates(User) {finish_email_sign_up(User::TYPE_STUDENT, email)}

      created_user = User.find signed_in_user_id
      user_level = UserLevel.find_by(user: created_user, script: script_level.script, level: script_level.level)
      assert_equal ActivityConstants::BEST_PASS_RESULT, user_level&.best_result
    ensure
      created_user&.destroy!
    end

    test "student sign-up leaves out signed-out level progress from before a unit reset" do
      script = create(:unit)
      lesson = create(:lesson, script: script, lesson_group: create(:lesson_group, script: script))
      earlier_script_level = create(:script_level, script: script, lesson: lesson)
      later_script_level = create(:script_level, script: script, lesson: lesson)

      post_signed_out_milestone(earlier_script_level)
      travel 1.minute
      get "/s/#{script.name}/reset"
      assert_response :success
      post_signed_out_milestone(later_script_level)

      email = Faker::Internet.unique.email
      post '/users/begin_sign_up', params: begin_sign_up_params(email, 'mypassword')
      assert_creates(User) {finish_email_sign_up(User::TYPE_STUDENT, email)}

      created_user = User.find signed_in_user_id
      assert_equal [later_script_level.level_id], UserLevel.where(user: created_user).pluck(:level_id)
    ensure
      created_user&.destroy!
    end

    test "teacher in new sign-up" do
      email = Faker::Internet.unique.email

      post '/users/begin_sign_up', params: {
        user: {
          email: email,
          password: 'mypassword',
          password_confirmation: 'mypassword',
          user_type: User::TYPE_TEACHER
        }
      }
      assert PartialRegistration.in_progress? session

      assert_creates(User) {finish_email_sign_up(User::TYPE_TEACHER, email)}
      refute PartialRegistration.in_progress? session

      created_user = User.find signed_in_user_id
      assert_equal email, created_user.email
    ensure
      created_user&.destroy!
    end

    context "when two browsers begin sign-up with the same email" do
      let(:email) {Faker::Internet.unique.email}
      let(:other_browser) {open_second_browser}

      before do
        post '/users/begin_sign_up', params: begin_sign_up_params(email, 'firstpassword')
        other_browser.post '/users/begin_sign_up', params: begin_sign_up_params(email, 'otherpassword')
      end

      it "keeps each sign-up separate" do
        _(other_browser.response).must_be :successful?

        finish_email_sign_up(User::TYPE_STUDENT, email)

        created_user = User.find signed_in_user_id
        _(created_user.valid_password?('firstpassword')).must_equal true
        _(created_user.valid_password?('otherpassword')).must_equal false
      ensure
        created_user&.destroy!
      end

      it "stays in progress when the other browser cancels" do
        other_browser.get '/users/cancel'

        _(PartialRegistration.in_progress?(session)).must_equal true
      end
    end

    describe "disallowed email domain" do
      let(:domain) {'testdomain.com'}
      let(:disallowed_domains) {{domain => {provider_exceptions: []}}}
      let(:email) {"user@#{domain}"}

      before do
        stub_const('Policies::Devise::EmailDomains::DISALLOWED_DOMAINS', disallowed_domains)

        post '/users/begin_sign_up', params: {
          user: {
            email: email,
            password: 'mypassword',
            password_confirmation: 'mypassword',
            user_type: User::TYPE_STUDENT
          }
        }
      end

      it "forbids sign up" do
        _(response.status).must_equal 403
        _(response.body).must_match(
          /Emails from #{Regexp.escape(domain)} are not allowed to sign up with email and password\. Please use your LMS to sign in\./
        )
      end
    end

    # open_session does not inherit the host that the test setup gives the default session.
    private def open_second_browser
      open_session.tap do |browser|
        browser.host! host
        browser.https! if https?
      end
    end

    private def post_signed_out_milestone(script_level)
      post "/milestone/0/#{script_level.id}/#{script_level.level_id}", params: {
        attempt: '1',
        result: 'true',
        testResult: ActivityConstants::BEST_PASS_RESULT.to_s,
        timeSinceLastMilestone: '20000',
        app: 'test',
        program: '<hey>',
      }
      assert_response :success
    end

    private def begin_sign_up_params(email, password)
      {
        user: {
          email: email,
          password: password,
          password_confirmation: password,
          user_type: User::TYPE_STUDENT,
        }
      }
    end

    private def finish_email_sign_up(user_type, email)
      params = finish_sign_up_params({user_type: user_type, email: email})
      post '/users', params: params
    end
  end
end
