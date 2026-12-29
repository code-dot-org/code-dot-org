require 'cdo/activity_constants'
require 'policies/child_account'

FactoryBot.define do
  trait :skip_validation do
    to_create {|instance| instance.save(validate: false)}
  end

  factory :course_offering do
    sequence(:key, 'a') {|c| "bogus-course-offering-#{c}"}
    sequence(:display_name, 'a') {|c| "bogus-course-offering-#{c}"}
    assignable {true}

    trait :with_unit_groups do
      after(:create) do |course_offering|
        create(:course_version, :with_unit_group, course_offering: course_offering)
        create(:course_version, :with_unit_group, course_offering: course_offering)
        create(:course_version, :with_unit_group, course_offering: course_offering)
        create(:course_version, :with_unit_group, course_offering: course_offering)
      end
    end

    factory :csp_course_offering do
      sequence(:key, 'a') {|c| "csp-course-offering-#{c}"}
      sequence(:display_name, 'a') {|c| "csp-course-offering-#{c}"}
      assignable {true}
      grade_levels {"9,10,11,12"}

      trait :with_unit_group do
        after(:create) do |csp_course_offering|
          create(:course_version, :with_csp_unit_group, course_offering: csp_course_offering)
        end
      end
    end
  end

  factory :course_version do
    sequence(:key) {|n| "202#{n - 1}"}
    sequence(:display_name) {|n| "2#{n - 1}-2#{n}"}
    association :course_offering
    with_unit_group

    trait :with_unit_group do
      association(:content_root, factory: :unit_group)
    end

    trait :with_single_unit_course do
      association(:content_root, factory: :single_unit_course)
    end

    trait :with_csp_unit_group do
      association(:content_root, factory: :csp_course)
    end
  end

  factory :unit_group_unit do
    after(:create) do |unit_group_unit|
      unit_group_unit.script.update!(original_unit_group: unit_group_unit.unit_group) if unit_group_unit.script.original_unit_group_id.nil?
    end
  end

  factory :unit_group do
    sequence(:name) {|n| "bogus-course-#{n}"}
    sequence(:family_name) {|n| "bogus-course-#{n}"}
    version_year {"1991"}
    published_state {"beta"}
    instruction_type {"teacher_led"}
    participant_audience {"student"}
    instructor_audience {"teacher"}

    trait :stable do
      published_state {Curriculum::SharedCourseConstants::PUBLISHED_STATE.stable}
    end

    trait :pl_course do
      participant_audience {"teacher"}
      instructor_audience {"facilitator"}
    end

    factory :single_unit_course do
      sequence(:name) {|n| "bogus-single-unit-course-#{n}"}
      sequence(:family_name) {|n| "bogus-single-unit-course-#{n}"}
      transient do
        unit {nil}
      end

      after(:create) do |unit_group, evaluator|
        unit = evaluator.unit || create(:unit)
        create(:unit_group_unit, unit_group: unit_group, script: unit, position: 1)
        unit.reload
      end

      factory :csp_course do
        after(:create) do |csp_course|
          unit = csp_course.first_unit
          if unit
            unit.curriculum_umbrella = Curriculum::SharedCourseConstants::CURRICULUM_UMBRELLA.CSP
            unit.save!
          end
        end
      end

      factory :hoc_course do
        sequence(:name) {|n| "bogus-hoc-name-#{n}"}
        sequence(:version_year) {|n| "bogus-hoc-version-year-#{n}"}
        sequence(:family_name) {|n| "bogus-hoc-family-name-#{n}"}

        after(:create) do |hoc_course|
          unit = hoc_course.first_unit
          if unit
            unit.curriculum_umbrella = Curriculum::SharedCourseConstants::CURRICULUM_UMBRELLA.HOC
            unit.save!
          end

          course_offering = CourseOffering.add_course_offering(hoc_course)
          course_offering.update!(marketing_initiative: 'HOC')
        end
      end
    end

    trait :with_unit do
      transient do
        unit {nil}
      end

      after(:create) do |unit_group, evaluator|
        unit = evaluator.unit || create(:unit)
        create(:unit_group_unit, unit_group: unit_group, script: unit, position: 1)
        unit_group.reload
      end
    end

    trait :with_units do
      transient do
        units {create_list(:unit, 2)}
      end
      after(:create) do |unit_group, evaluator|
        evaluator.units.each_with_index do |unit, index|
          create(:unit_group_unit, unit_group: unit_group, script: unit, position: index + 1)
        end
        unit_group.reload
      end
    end

    trait :with_course_offering do
      after(:create) do |unit_group|
        CourseOffering.add_course_offering(unit_group)
      end
    end
  end

  factory :experiment do
    sequence(:name) {|n| "fancyFeature#{n}"}

    factory :user_based_experiment, class: 'UserBasedExperiment' do
      percentage {50}
    end
    factory :teacher_based_experiment, class: 'TeacherBasedExperiment' do
      min_user_id {0}
      max_user_id {0}
      overflow_max_user_id {0}
      script
    end
    factory :single_section_experiment, class: 'SingleSectionExperiment' do
      section
      script
    end
    factory :single_user_experiment, class: 'SingleUserExperiment' do
    end
  end

  factory :pilot do
    sequence(:name) {|n| "test-pilot-#{n}"}
    sequence(:display_name) {|n| "Test Pilot #{n}"}
    allow_joining_via_url {0}
  end

  factory :section_hidden_lesson do
    section
    lesson
  end

  factory :section_hidden_script do
    section
    script
  end

  factory :paired_user_level do
    driver_user_level {user_level}
    navigator_user_level {user_level}
  end

  factory :studio_person do
  end

  factory :user, class: Student do
    birthday {Time.zone.today - 21.years}
    email {"#{user_type}_#{SecureRandom.uuid}@code.org"}
    password {"00secret"}
    locale {'en-US'}
    sequence(:name) {|n| "User#{n} Codeberg"}
    user_type {User::TYPE_STUDENT}

    # Used to test specific interactions for older (unmigrated) users. This
    # trait and associated tests can be removed when the work to migrate all
    # users has been completed.
    # TODO elijah
    trait :demigrated do
      after(:create, &:demigrate_from_multi_auth)
    end

    transient do
      auth_option_version {nil}
    end

    factory :teacher, class: Teacher do
      user_type {User::TYPE_TEACHER}
      birthday {Date.new(1980, 3, 14)}
      factory :admin do
        google_sso_provider
        password {nil}
        after(:create) {|user| user.update(admin: true)}
      end
      trait :with_educator_role do
        educator_role {SharedConstants::EDUCATOR_ROLES.first[:value]}
      end
      trait :with_school_info do
        school_info
      end
      trait :with_terms_of_service do
        terms_of_service_version {1}
      end
      trait :not_first_sign_in do
        sign_in_count {2}
      end
      factory :terms_of_service_teacher do
        with_terms_of_service
      end
      factory :levelbuilder do
        after(:create) do |levelbuilder|
          levelbuilder.permission = UserPermission::LEVELBUILDER
          levelbuilder.save
        end
      end
      factory :project_validator do
        after(:create) do |project_validator|
          project_validator.permission = UserPermission::PROJECT_VALIDATOR
          project_validator.save
        end
      end
      factory :authorized_teacher do
        after(:create) do |authorized_teacher|
          authorized_teacher.permission = UserPermission::AUTHORIZED_TEACHER
          authorized_teacher.save
        end
      end
      factory :ai_iteration_tools_user do
        after(:create) do |ai_iteration_tools_user|
          ai_iteration_tools_user.permission = UserPermission::LEVELBUILDER
          ai_iteration_tools_user.save
        end
      end
      factory :student_work_dataset_maker do
        after(:create) do |student_work_dataset_maker|
          student_work_dataset_maker.permission = UserPermission::STUDENT_WORK_ACCESS
          student_work_dataset_maker.save
        end
      end
      factory :facilitator do
        transient do
          course {nil}
        end

        sequence(:name) {|n| "Facilitator Person #{n}"}
        email {"Facilitator_#{SecureRandom.uuid}@code.org"}

        after(:create) do |facilitator, evaluator|
          facilitator.permission = UserPermission::FACILITATOR

          if evaluator.course
            create :pd_course_facilitator, facilitator: facilitator, course: evaluator.course
          end
        end
      end
      factory :workshop_admin do
        name {'Workshop Admin'}
        after(:create) do |user|
          user.permission = UserPermission::WORKSHOP_ADMIN
        end
      end
      factory :workshop_organizer do
        sequence(:name) {|n| "Workshop Organizer Person #{n}"}
        email {"WorkshopOrganizer_#{SecureRandom.uuid}@code.org"}
        after(:create) do |workshop_organizer|
          workshop_organizer.permission = UserPermission::WORKSHOP_ORGANIZER
        end

        trait :as_regional_partner_program_manager do
          after(:create) do |workshop_organizer|
            create(:regional_partner_program_manager, program_manager: workshop_organizer)
          end
        end
      end

      factory :program_manager do
        transient do
          regional_partner {build(:regional_partner)}
        end
        after(:create) do |user, evaluator|
          create(:regional_partner_program_manager, program_manager: user, regional_partner: evaluator.regional_partner)
        end
      end

      factory :plc_reviewer do
        sequence(:name) {|n| "Plc Reviewer #{n}"}
        sequence(:email) {|n| "test_plc_reviewer_#{n}@example.com.xx"}
        after(:create) do |plc_reviewer|
          plc_reviewer.permission = UserPermission::PLC_REVIEWER
        end
      end

      factory :universal_instructor do
        sequence(:name) {|n| "Universal Instructor #{n}"}
        sequence(:email) {|n| "test_universal_instructor_#{n}@example.com.xx"}
        after(:create) do |universal_instructor|
          universal_instructor.permission = UserPermission::UNIVERSAL_INSTRUCTOR
        end
      end

      factory :district_contact do
        name {'District Contact Person'}
        ops_first_name {'District'}
        ops_last_name {'Person'}
      end

      transient {pilot_experiment {nil}}
      after(:create) do |teacher, evaluator|
        if evaluator.pilot_experiment
          create :single_user_experiment, min_user_id: teacher.id, name: evaluator.pilot_experiment
        end
      end
      transient {editor_experiment {nil}}
      after(:create) do |teacher, evaluator|
        if evaluator.editor_experiment
          create :single_user_experiment, min_user_id: teacher.id, name: evaluator.editor_experiment
        end
      end
      factory :platformization_partner do
        editor_experiment {'platformization-partners'}
      end

      # We have some teacher records in our system that do not pass validation because they have
      # no email address.  Sometimes we want to test against this case because we still want features
      # to work for these teachers.
      trait :without_email do
        after(:create) do |user|
          user.update_primary_contact_info new_email: '', new_hashed_email: ''
          user.save validate: false
        end
      end

      # We added validation to user accounts and some time which required
      # teacher accounts to have emails. However, there were already existing
      # teacher accounts which didn't have an email. Some of these have not yet
      # been updated, so we need to make sure our system can handle them
      # gracefully.
      # FND-1130: This trait will no longer be required
      trait :before_email_validation do
        after(:create) do |user|
          # Account created one day before the requirements were added.
          user.created_at = User::DATE_TEACHER_EMAIL_REQUIREMENT_ADDED - 1
          user.save validate: false
        end
      end
    end

    factory :student, class: Student do
      user_type {User::TYPE_STUDENT}
      birthday {Time.zone.today - 17.years}

      trait :sponsored do
        encrypted_password {nil}
        provider {User::PROVIDER_SPONSORED}
      end

      factory :young_student do
        birthday {Time.zone.today - 10.years}

        factory :young_student_with_tos_teacher do
          after(:create) do |user|
            section = create(:section, user: create(:terms_of_service_teacher))
            create(:follower, section: section, student_user: user)
          end
        end

        factory :young_student_with_teacher do
          after(:create) do |user|
            section = create(:section, user: create(:teacher))
            create(:follower, section: section, student_user: user)
          end
        end

        factory :parent_managed_student do
          sequence(:parent_email) {|n| "testparent#{n}@example.com.xx"}
          email {nil}
          hashed_email {nil}
          provider {nil}
        end
      end

      factory :manual_username_password_student do
        email {nil}
        hashed_email {nil}
        provider {User::PROVIDER_MANUAL}
      end

      factory :student_in_word_section do
        encrypted_password {nil}
        provider {'sponsored'}

        after(:create) do |user|
          word_section = create(:section, login_type: Section::LOGIN_TYPE_WORD)
          create(:follower, student_user: user, section: word_section)
          user.reload
        end
      end

      factory :student_in_picture_section do
        encrypted_password {nil}
        provider {'sponsored'}
        in_picture_section
      end

      factory :old_student do
        birthday {Time.zone.today - 30.years}
      end

      trait :in_picture_section do
        after(:create) do |user|
          picture_section = create(:section, login_type: Section::LOGIN_TYPE_PICTURE)
          create(:follower, student_user: user, section: picture_section)
          user.reload
        end
      end

      trait :in_email_section do
        after(:create) do |user|
          section = create(:section, login_type: Section::LOGIN_TYPE_EMAIL)
          create(:follower, student_user: user, section: section)
          user.reload
        end
      end

      trait :in_google_section do
        after(:create) do |user|
          section = create(:section, login_type: Section::LOGIN_TYPE_GOOGLE_CLASSROOM)
          section.add_student user
        end
      end

      trait :migrated_imported_from_google_classroom do
        google_sso_provider
        without_email
        after(:create) do |user|
          section = create(:section, login_type: Section::LOGIN_TYPE_GOOGLE_CLASSROOM)
          create(:follower, student_user: user, section: section)
          user.reload
        end
      end

      trait :migrated_imported_from_clever do
        clever_sso_provider
        without_email
        after(:create) do |user|
          section = create(:section, login_type: Section::LOGIN_TYPE_CLEVER)
          create(:follower, student_user: user, section: section)
          user.reload
        end
      end

      trait :without_email do
        email {''}
        hashed_email {nil}
      end

      trait :in_colorado do
        us_state {'CO'}
        country_code {'US'}
      end

      trait :unknown_us_region do
        us_state {'??'}
        country_code {'US'}
      end

      trait :U13 do
        birthday {Time.zone.today - 12.years}
      end

      trait :not_U13 do
        birthday {Time.zone.today - 13.years}
      end

      trait :with_interpolated_co do
        us_state {'CO'}
        country_code {nil}
      end

      trait :with_interpolated_wa do
        us_state {'wa'}
        country_code {nil}
      end

      trait :with_interpolated_colorado do
        us_state {'Colorado'}
        country_code {nil}
      end

      trait :with_parent_permission do
        cap_status {Policies::ChildAccount::ComplianceState::PERMISSION_GRANTED}
        cap_status_date {DateTime.now}
      end

      trait :without_parent_permission do
        cap_status {nil}
        cap_status_date {DateTime.now}
      end

      factory :cpa_non_compliant_student, traits: [:U13, :in_colorado], aliases: %i[non_compliant_child] do
        trait :predates_policy do
          created_at {Policies::ChildAccount::StatePolicies.state_policies.dig('CO', :lockout_date).ago(1.second)}
        end

        trait :in_grace_period do
          cap_status {Policies::ChildAccount::ComplianceState::GRACE_PERIOD}
          cap_status_date {DateTime.now}
        end

        factory :locked_out_child do
          cap_status {Policies::ChildAccount::ComplianceState::LOCKED_OUT}
          cap_status_date {DateTime.now}
          trait :expired do
            cap_status_date {7.days.ago}
          end
        end
      end
    end

    # We have some tests which want to create student accounts which don't have any authentication setup.
    # Using this will put the user into an invalid state unless they have another authentication option.
    trait :without_encrypted_password do
      after(:create) do |user|
        user.encrypted_password = nil
        user.password = nil
        user.save validate: false
      end
    end

    # The user factory creates an email authentication option by default. This trait will remove that option.
    # For testing SSO users who have an email address but not an email authentication option.
    trait :without_email_auth_option do
      after(:create) do |user|
        ao = user.authentication_options.find_by(credential_type: AuthenticationOption::EMAIL)
        ao&.destroy
        user.save
        # Reload to ensure that further uses of the pre-loaded user don't see the now-destroyed auth option
        user.reload
      end
    end

    trait :with_lti_auth do
      after(:create) do |user|
        user.lms_landing_opted_out = true
        user.authentication_options.destroy_all
        user.reload
        lti_user_id = create(:lti_user_identity, user: user)
        user.lti_user_identities << lti_user_id
        auth_id = lti_user_id.lti_integration.issuer + "|" + lti_user_id.lti_integration.client_id + "|" + lti_user_id.subject
        lti_auth = create(:lti_authentication_option, user: user, authentication_id: auth_id)
        user.authentication_options << lti_auth
        user.lti_roster_sync_enabled = true
        user.save!
      end
    end

    trait :sso_provider do
      encrypted_password {nil}
      provider {%w(facebook clever).sample}
      sequence(:uid) {|n| n}
    end

    trait :sso_provider_with_token do
      sso_provider
      oauth_token {'fake-oauth-token'}
      oauth_token_expiration {'fake-oauth-token-expiration'}
    end

    trait :untrusted_email_sso_provider do
      sso_provider_with_token
      after(:create) do |user|
        if user.student?
          user.hashed_email = nil
          user.save!
        end
      end
    end

    trait :classlink_sso_provider do
      sso_provider_with_token
      provider {'classlink'}
    end

    trait :clever_sso_provider do
      untrusted_email_sso_provider
      provider {'clever'}
    end

    trait :facebook_sso_provider do
      sso_provider_with_token
      provider {'facebook'}
    end

    trait :google_sso_provider do
      sso_provider_with_token
      provider {'google_oauth2'}
      oauth_refresh_token {'fake-oauth-refresh-token'}
    end

    trait :microsoft_v2_sso_provider do
      sso_provider_with_token
      provider {'microsoft_v2_auth'}
    end

    trait :twitter_sso_provider do
      sso_provider
      provider {'twitter'}
    end

    trait :qwiklabs_sso_provider do
      sso_provider
      provider {'lti_lti_prod_kids.qwikcamps.com'}
    end

    trait :with_facebook_authentication_option do
      after(:create) do |user|
        create(
          :authentication_option,
          user: user,
          email: user.email,
          hashed_email: user.hashed_email,
          credential_type: AuthenticationOption::FACEBOOK,
          authentication_id: SecureRandom.uuid,
          data: {
            oauth_token: 'some-facebook-token',
            oauth_refresh_token: 'some-facebook-refresh-token',
            oauth_token_expiration: '999999'
          }.to_json
        )
      end
    end

    trait :with_google_authentication_option do
      after(:create) do |user|
        create(
          :authentication_option,
          user: user,
          email: user.email,
          hashed_email: user.hashed_email,
          credential_type: AuthenticationOption::GOOGLE,
          authentication_id: SecureRandom.uuid,
          data: {
            oauth_token: 'some-google-token',
            oauth_refresh_token: 'some-google-refresh-token',
            oauth_token_expiration: '999999'
          }.to_json
        )
        user.reload
      end
    end

    trait :with_microsoft_authentication_option do
      after(:create) do |user|
        create(
          :authentication_option,
          user: user,
          email: user.email,
          hashed_email: user.hashed_email,
          credential_type: AuthenticationOption::MICROSOFT,
          authentication_id: SecureRandom.uuid,
          data: {
            oauth_token: 'some-microsoft-token',
            oauth_refresh_token: 'some-microsoft-refresh-token',
            oauth_token_expiration: '999999'
          }.to_json
        )
        user.reload
      end
    end

    trait :with_clever_authentication_option do
      after(:create) do |user, evaluator|
        create(
          :authentication_option,
          user: user,
          email: user.email,
          hashed_email: user.hashed_email,
          credential_type: AuthenticationOption::CLEVER,
          authentication_id: SecureRandom.uuid,
          version: evaluator.auth_option_version,
          data: {
            oauth_token: 'some-clever-token'
          }.to_json
        )
        user.reload
      end
    end

    trait :with_classlink_authentication_option do
      after(:create) do |user, evaluator|
        create(
          :authentication_option,
          user: user,
          email: user.email,
          hashed_email: user.hashed_email,
          credential_type: AuthenticationOption::CLASSLINK,
          # v1 id: ClassLink's internal UserId, a plain integer string. Still
          # issued to districts without OneRoster, so this is a current format.
          authentication_id: rand(10_000_000..99_999_999).to_s,
          version: evaluator.auth_option_version,
          data: {
            oauth_token: 'some-classlink-token'
          }.to_json
        )
        user.reload
      end
    end

    trait :with_lti_authentication_option do
      after(:create) do |user|
        create(:lti_authentication_option, user: user)
      end
    end

    trait :with_puzzles do
      transient do
        num_puzzles {1}
        puzzle_result {ActivityConstants::MINIMUM_PASS_RESULT}
      end
      after(:create) do |user, evaluator|
        evaluator.num_puzzles.times do
          create(:user_level, user: user, best_result: evaluator.puzzle_result)
        end
      end
    end

    trait :deleted do
      after(:create) do |user|
        user.destroy!
        user.reload
      end
    end

    trait :within_united_states do
      after(:create) do |user|
        create(:user_geo, :seattle, user: user)
      end
    end

    trait :outside_united_states do
      after(:create) do |user|
        create(:user_geo, :sydney, user: user)
      end
    end
  end

  factory :user_facilitator_info, class: User::FacilitatorInfo do
    association :user, factory: :facilitator
    bio {Faker::Lorem.paragraph(sentence_count: 5).truncate(User::FacilitatorInfo::BIO_MAX_LENGTH)}
  end

  factory :authentication_option do
    association :user
    sequence(:email) {|n| "testuser#{n}@example.com.xx"}
    credential_type {AuthenticationOption::EMAIL}
    authentication_id {SecureRandom.uuid}

    after(:create) do |auth_option|
      # Ensure that the original user model reloads the auth options list
      auth_option.user&.reload
    end

    factory :google_authentication_option do
      credential_type {AuthenticationOption::GOOGLE}
    end

    factory :facebook_authentication_option do
      credential_type {AuthenticationOption::FACEBOOK}
    end

    factory :lti_authentication_option do
      sequence(:email) {|n| "lti_user#{n}@lms.com"}
      credential_type {AuthenticationOption::LTI_V1}
      authentication_id {"#{SecureRandom.alphanumeric}|#{SecureRandom.alphanumeric}|#{SecureRandom.alphanumeric}"}
    end
  end

  factory :districts_users do
    district
    user
  end

  factory :section do
    sequence(:name) {|n| "Section #{n}"}
    user {create(:teacher)}
    login_type {'email'}
    participant_type {'student'}

    initialize_with {Section.new(attributes)}

    after(:build) do |section|
      if section.script_id && section.course_id.nil?
        section.course_id = section.script.original_unit_group_id
      end
    end

    trait :hidden do
      hidden {true}
    end

    trait :archived do
      hidden
    end

    trait :from_clever do
      login_type {Section::LOGIN_TYPE_CLEVER}
      code {"#{CleverSection::CODE_PREFIX}#{Faker::Alphanumeric.unique.alphanumeric(number: 24)}"}
    end

    trait :teacher_participants do
      participant_type {'teacher'}
      login_type {'email'}
      grades {['pl']}
    end

    trait :facilitator_participants do
      participant_type {'facilitator'}
      login_type {'email'}
      grades {['pl']}
    end

    trait :picture_password do
      login_type {Section::LOGIN_TYPE_PICTURE}
    end
  end

  factory :section_instructor do
    instructor {create(:teacher)}
    section {create(:section)}
    status {:active}
  end

  factory :game do
    sequence(:name) {|n| "game#{n}.com"}
    app {"maze"}
  end

  factory :level, class: Blockly do
    sequence(:name) {|n| "Level_#{n}"}
    level_num {'custom'}

    game

    trait :with_autoplay_video do
      video_key {create(:video).key}
    end

    trait :never_autoplay_video_true do
      with_autoplay_video
      after(:create) do |level|
        level.never_autoplay_video = 'true'
        level.save!
      end
    end

    trait :never_autoplay_video_false do
      with_autoplay_video
      after(:create) do |level|
        level.never_autoplay_video = 'false'
        level.save!
      end
    end

    trait :with_example_solutions do
      after(:create) do |level|
        level.examples = ['example-1', 'example-2']
        level.save!
      end
    end

    trait :spelling_bee do
      game {create(:game, app: "maze", name: "Maze")}
      skin {'letters'}
    end

    trait :blockly do
      game {create(:game, app: "maze", name: "Maze")}
    end

    trait :unplugged do
      game {create(:game, app: "unplug")}
    end

    trait :with_ideal_level_source do
      after :create do |level, _|
        level.ideal_level_source = create(:level_source, level: level)
        level.save!
      end
    end

    trait :with_script do
      after :create do |level|
        script_level = create(:script_level, levels: [level])
        create(:lesson_group, lessons: [script_level.lesson], script: script_level.script)
      end
    end

    trait :with_instructions do
      after(:create) do |level|
        level.properties['long_instructions'] = 'Write a loop.'
        level.save!
      end
    end

    trait :with_starter_code do
      after(:create) do |level|
        level.properties['start_blocks'] = 'const isCode = true;'
        level.save!
      end
    end

    factory :sublevel do
      sequence(:name) {|n| "sub_level_#{n}"}
    end
  end

  factory :deprecated_blockly_level, parent: :level do
    sequence(:level_num) {|n| "1_2_#{n}"}
  end

  factory :unplugged, parent: :level, class: Unplugged do
    game {create(:game, app: "unplug")}
  end

  factory :match, parent: :level, class: Match do
    game {create(:game, app: "match")}
    properties {{title: 'title', answers: [{text: 'test', correct: true}], questions: [{text: 'test'}], options: {hide_submit: false}}}
  end

  factory :text_match, parent: :level, class: TextMatch do
    game {create(:game, app: "textmatch")}
    properties {{title: 'title', questions: [{text: 'test'}], options: {hide_submit: false}}}
  end

  factory :bounce, parent: :level, class: Bounce do
    game {Game.bounce}
  end

  factory :odometer, parent: :level, class: Odometer do
    game {Game.odometer}
    level_num {'custom'}
  end

  factory :artist, parent: :level, class: Artist do
    game {Game.custom_artist}
  end

  factory :maze, parent: :level, class: :Maze do
    skin {'birds'}
  end

  factory :applab, parent: :level, class: Applab do
    game {Game.applab}
    level_num {'custom'}

    trait :with_autoplay_video do
      video_key {create(:video).key}
    end

    trait :with_map_reference do
      map_reference {'/test/alpha.html'}
    end

    trait :with_reference_links do
      reference_links {['/test/abc.html', '/test/def.html']}
    end
  end

  factory :ailab, parent: :level, class: Ailab do
    game {Game.ailab}
    level_num {'custom'}
  end

  factory :free_response, parent: :level, class: FreeResponse do
    game {Game.free_response}
    level_num {'custom'}
  end

  factory :playlab, parent: :level, class: Studio do
    game {create(:game, app: Game::PLAYLAB)}
    level_num {'custom'}
  end

  factory :gamelab, parent: :level, class: Gamelab do
    game {Game.gamelab}
    level_num {'custom'}
  end

  factory :weblab, parent: :level, class: Weblab do
    game {Game.weblab}
    level_num {'custom'}
  end

  factory :multi, parent: :level, class: Multi do
    game {create(:game, app: "multi")}
    transient do
      submittable {false}
    end
    properties do
      {
        question: 'question text',
        answers: [
          {text: 'answer1', correct: true},
          {text: 'answer2', correct: false},
          {text: 'answer3', correct: false},
          {text: 'answer4', correct: false}
        ],
        questions: [{text: 'question text'}],
        options: {hide_submit: false},
        submittable: submittable
      }
    end
  end

  factory :evaluation_multi, parent: :level, class: EvaluationMulti do
    game {create(:game, app: 'evaluation_multi')}
  end

  factory :external, parent: :level, class: External do
    after(:create) do |level|
      level.properties['markdown'] = 'lorem ipsum'
      level.save!
    end
  end

  factory :external_link, parent: :level, class: ExternalLink do
    game {Game.external_link}
    url {nil}
    link_title {'title'}
  end

  factory :curriculum_reference, parent: :level, class: CurriculumReference do
    game {Game.curriculum_reference}
  end

  factory :javalab, parent: :level, class: Javalab do
    game {Game.javalab}
    level_num {'custom'}

    trait :with_example_solutions do
      after(:create) do |level|
        level.examples = ['https://studio.code.org/courses/csa-examples/units/1/lessons/1/levels/1/']
        level.save!
      end
    end
  end

  factory :spritelab, parent: :level, class: GamelabJr do
    game {Game.spritelab}
    level_num {'custom'}
  end

  factory :dance, parent: :level, class: Dancelab do
    game {Game.dance}
    level_num {'custom'}
  end

  factory :music, parent: :level, class: Music do
    game {Game.music}
    level_num {'custom'}
  end

  factory :panels, parent: :level, class: Panels do
    game {Game.panels}
    level_num {'custom'}
  end

  factory :pythonlab, parent: :level, class: Pythonlab do
    game {Game.pythonlab}
    level_num {'custom'}
  end

  factory :aichat, parent: :level, class: Aichat do
    game {Game.aichat}
    level_num {'custom'}
  end

  factory :weblab2, parent: :level, class: Weblab2 do
    game {Game.weblab2}
    level_num {'custom'}
  end

  factory :quiz, parent: :level, class: Quiz do
    game {Game.quiz}
    level_num {'custom'}
  end

  factory :adaptive, parent: :level, class: Adaptive do
    game {Game.adaptive}
    level_num {'custom'}
    adaptive_id {'sample'}
  end

  factory :adaptive_pathway_level do
    adaptive_level {create(:adaptive)}
    level {create(:weblab2)}
    kind {'adaptive_step'}
    sequence(:step_id) {|n| "step-#{n}"}
    position {0}
  end

  factory :music_dance_ai, parent: :bubble_choice_level do
    sequence(:name) {|n| "Music_Dance_AI_Level_#{n}"}
    # Ensure sublevels fall on the parent's side of the standalone project partition.
    sublevels do
      suffix = Level.standalone_partition_name?(name) ? ' Subproject' : ''
      [
        create(:dance, name: "#{name} Dancer#{suffix}"),
        create(:music, name: "#{name} Music#{suffix}"),
        create(:dance, name: "#{name} Dance#{suffix}")
      ]
    end
  end

  factory :block do
    transient do
      sequence(:index)
    end
    name {"gamelab_block#{index}"}
    category {'custom'}
    pool {'fakeLevelType'}
    config do
      {
        func: "block#{index}",
        args: [{name: 'ARG'}],
      }.to_json
    end
    helper_code {"function block#{index}() {}"}
  end

  factory :shared_blockly_function do
    transient do
      sequence(:index)
    end
    name {"doing_something#{index}"}
    level_type {'fakeLevelType'}
    block_type {'function'}
    description {'This does >>something<< interesting!'}
    arguments {'{"this sprite": "Sprite"}'}
    stack {'<block type="implementationBlock"></block>'}
  end

  factory :level_source do
    level
    data {'<xml/>'}
    trait :with_image do
      level {create(:level, game: Game.find_by_app(Game::ARTIST))}
      after :create do |level_source, _|
        create(:level_source_image, level_source: level_source)
      end
    end
  end

  factory :level_source_image do
    level_source
  end

  factory :assessment_activity do
    user
    script
    level
    level_source {create(:level_source, level: level)}
  end

  factory :unit, aliases: [:script] do
    sequence(:name) {|n| "bogus-script-#{n}"}
    is_migrated {true}
    published_state {nil}

    trait :in_single_unit_course do
      transient do
        published_state {nil}
        instruction_type {nil}
        participant_audience {nil}
        instructor_audience {nil}
        pilot_experiment {nil}
      end
      after(:create) do |unit, evaluator|
        attributes = {
          published_state: evaluator.published_state,
          instruction_type: evaluator.instruction_type,
          participant_audience: evaluator.participant_audience,
          instructor_audience: evaluator.instructor_audience,
          pilot_experiment: evaluator.pilot_experiment
        }.compact
        create(:single_unit_course, unit: unit, **attributes)
      end
    end

    trait :with_lessons do
      transient do
        lessons_count {2}
      end

      after(:create) do |script, evaluator|
        lesson_group = create(:lesson_group, script: script)
        evaluator.lessons_count.times do
          create(:lesson, :with_activity_section, lesson_group: lesson_group, script: script, has_lesson_plan: true)
        end
      end
    end

    trait :with_levels do
      transient do
        lessons_count {1}
        levels_count {2}
      end

      after(:create) do |script, evaluator|
        lesson_group = create(:lesson_group, script: script)
        evaluator.lessons_count.times do
          lesson = create(:lesson, :with_activity_section, lesson_group: lesson_group)
          evaluator.levels_count.times do
            level = create(:level)
            create(:script_level, levels: [level], activity_section: lesson.activity_sections.first)
          end
        end
      end
    end

    factory :csf_script do
      after(:create) do |csf_script|
        csf_script.curriculum_umbrella = Curriculum::SharedCourseConstants::CURRICULUM_UMBRELLA.CSF
        csf_script.save!
      end
    end

    factory :csd_script do
      after(:create) do |csd_script|
        csd_script.curriculum_umbrella = Curriculum::SharedCourseConstants::CURRICULUM_UMBRELLA.CSD
        csd_script.save!
      end
    end

    factory :csp_script do
      after(:create) do |csp_script|
        csp_script.curriculum_umbrella = Curriculum::SharedCourseConstants::CURRICULUM_UMBRELLA.CSP
        csp_script.save!
      end
    end

    factory :csa_script do
      after(:create) do |csa_script|
        csa_script.curriculum_umbrella = Curriculum::SharedCourseConstants::CURRICULUM_UMBRELLA.CSA
        csa_script.save!
      end
    end

    factory :foundations_of_cs_script do
      after(:create) do |foundations_of_cs_script|
        foundations_of_cs_script.curriculum_umbrella = Curriculum::SharedCourseConstants::CURRICULUM_UMBRELLA.foundations_of_cs
        foundations_of_cs_script.save!
      end
    end

    factory :foundations_of_programming_script do
      after(:create) do |foundations_of_programming_script|
        foundations_of_programming_script.curriculum_umbrella = Curriculum::SharedCourseConstants::CURRICULUM_UMBRELLA.foundations_of_programming
        foundations_of_programming_script.save!
      end
    end
  end

  factory :project_storage do
  end

  factory :project_storage_geo, class: 'ProjectStorage::Geo' do
    association :project_storage

    country {Faker::Address.unique.country}
    state {Faker::Address.unique.state}
    city {Faker::Address.unique.city}
    postal_code {Faker::Address.unique.postcode}
  end

  # WARNING: using this factory in new tests may cause other tests, including
  # ProjectsController tests, to fail with: `Mysql2::Error::TimeoutError`
  # See: https://codedotorg.atlassian.net/browse/TEACH-230
  factory :project do
    association :owner, factory: :user

    updated_ip {Faker::Internet.unique.public_ip_v4_address}
  end

  factory :featured_project do
    factory :active_featured_project do
      featured_at {DateTime.now}
    end

    factory :archived_featured_project do
      featured_at {DateTime.now}
      unfeatured_at {DateTime.now}
    end
  end

  factory :user_ml_model do
    user
    model_id {SecureRandom.alphanumeric(12)}
    name {"Model name #{Random.rand(111..999)}"}
    metadata {'{ "description": "Model details" }'}
  end

  factory :script_level do
    script do |script_level|
      script_level.activity_section&.lesson&.script || script_level.lesson&.script || create(:script, :in_single_unit_course)
    end

    trait :assessment do
      assessment {true}
    end

    lesson do |script_level|
      script_level.activity_section&.lesson || create(:lesson)
    end

    trait :with_autoplay_video do
      levels {[create(:level, :with_autoplay_video)]}
    end

    levels {[create(:level)]}

    trait :never_autoplay_video_true do
      levels {[create(:level, :never_autoplay_video_true)]}
    end

    trait :never_autoplay_video_false do
      levels {[create(:level, :never_autoplay_video_false)]}
    end

    trait :playlab do
      levels {[create(:playlab)]}
    end

    chapter do |script_level|
      (script_level.script.script_levels.maximum(:chapter) || 0) + 1
    end

    position do |script_level|
      (script_level.lesson.script_levels.maximum(:position) || 0) + 1 if script_level.lesson
    end

    activity_section_position do |script_level|
      section = script_level.activity_section
      next nil unless section
      (section.script_levels.maximum(:activity_section_position) || 0) + 1
    end

    properties do |script_level|
      props = {}
      # If multiple levels are specified, mark all but the first as inactive
      if script_level.levels.length > 1
        script_level.levels[1..].each do |level|
          props[level.name] = {active: false}
        end
      end
      props
    end

    factory :csf_script_level do
      after(:create) do |csf_script_level|
        csf_script_level.script.curriculum_umbrella = 'CSF'
        csf_script_level.save
      end
    end

    factory :csp_script_level do
      after(:create) do |csp_script_level|
        csp_script_level.script.curriculum_umbrella = 'CSP'
        csp_script_level.save
      end
    end

    factory :csa_script_level do
      after(:create) do |csa_script_level|
        csa_script_level.script.curriculum_umbrella = 'CSA'
        csa_script_level.save
      end
    end
  end

  factory :lesson_group do
    sequence(:key) {|n| "Bogus Lesson Group #{n}"}
    display_name(&:key)
    script

    position do |lesson_group|
      (lesson_group.script.lesson_groups.maximum(:position) || 0) + 1
    end
  end

  factory :lesson do
    sequence(:name) {|n| "Bogus Lesson #{n}"}
    sequence(:key) {|n| "Bogus-Lesson-#{n}"}
    has_lesson_plan {false}
    script do |lesson|
      lesson.lesson_group&.script || create(:script, :in_single_unit_course)
    end

    absolute_position do |lesson|
      (lesson.script.lessons.maximum(:absolute_position) || 0) + 1
    end

    # relative_position is actually the same as absolute_position in our factory
    # i.e. it doesn't try to count lockable lessons without lesson plans separately
    # from all other lessons, which is what we normally do for relative position.
    relative_position do |lesson|
      ((lesson.script.lessons.maximum(:absolute_position) || 0) + 1).to_s
    end

    trait :with_activity_section do
      after(:create) do |lesson|
        activity = create(:lesson_activity, lesson: lesson)
        create(:activity_section, lesson_activity: activity)
      end
    end

    trait :with_lesson_group do
      after(:create) do |lesson|
        create(:lesson_group, script: lesson.script, lessons: [lesson]) unless lesson.lesson_group
      end
    end
  end

  factory :resource do
    association :course_version
    url {'fake.url'}
    name {'fake name'}
  end

  factory :objective do
    sequence(:key) {|n| "objective-#{n}"}
    description {'fake description'}
  end

  factory :json_video do
    sequence(:key) {|n| "json-video-#{n}"}
    description {'fake description'}
    s3_uri {'s3://fake-bucket/fake-path/video.json'}
    json_schema_version {1}
    audience {'Student'}
  end

  factory :practice_problem do
    sequence(:key) {|n| "practice_problem-#{n}"}
    active {false}
    problem_text {'fake problem text'}
    problem_type {'multiple_choice_single_select'}
    solution {[{option: 'a', correct: true}, {option: 'b', correct: false}]}
  end

  factory :user_practice_problem_attempt do
    association :user
    association :practice_problem
    attempt {{answer: 'a'}}
    correct {false}
    delivery_context_type {SharedConstants::PRACTICE_PROBLEM_DELIVERY_CONTEXT[:AI_TUTOR_LESSON_DEEP_DIVE]}
  end

  factory :challenge do
    association :lesson
    sequence(:key) {|n| "challenge-#{n}"}
    question {'What is 2 + 2?'}
    default_modality {'whiteboard'}
    rubric do
      [
        {'level' => 0, 'description' => 'No answer is present'},
        {'level' => 1, 'description' => 'Answer is partially correct'},
        {'level' => 2, 'description' => 'Answer is correct'},
        {'level' => 3, 'description' => 'Answer is correct and the reasoning is clearly explained'},
      ]
    end
  end

  factory :challenge_response do
    association :challenge
    association :user, factory: :student

    trait :evaluated do
      evaluation_status {:success}
    end
  end

  factory :challenge_response_asset do
    association :challenge_response
    asset_type {'whiteboard_image'}
  end

  factory :challenge_response_reaction do
    association :challenge_response
    association :user, factory: :student
    emoji {'heart'}
  end

  factory :user_lesson_objective_reflection do
    association(:student, factory: :student)
    objective
    reflection {"confident"}
  end

  factory :vocabulary do
    association :course_version
    sequence(:key, 'a') {|char| "vocab_#{char}"}
    word {'word'}
    definition {'definition'}
  end

  factory :programming_environment do
    sequence(:name) {|n| "programming-environment-#{n}"}
    published {true}
  end

  factory :programming_environment_category do
    sequence(:key, 'a') {|n| "programming_environment_category_#{n}"}
    sequence(:name, 'b') {|n| "programming-environment-category-#{n}"}
    color {'#000000'}
  end

  factory :programming_expression do
    association :programming_environment
    sequence(:name) {|n| "programming expression #{n}"}
    sequence(:key) {|n| "programming-expression-#{n}"}
  end

  factory :programming_class do
    association :programming_environment
    sequence(:name) {|n| "programming class #{n}"}
    sequence(:key) {|n| "programming-class-#{n}"}
  end

  factory :programming_method do
    association :programming_class
    sequence(:name) {|n| "programming method #{n}"}
    sequence(:key) {|n| "programming-method-#{n}"}
  end

  factory :callout do
    sequence(:element_id) {|n| "#pageElement#{n}"}
    localization_key {'drag_blocks'}
    script_level
  end

  factory :lesson_activity do
    sequence(:key) {|n| "lesson-activity-#{n}"}
    sequence(:position)
    lesson
  end

  factory :user_lesson_reflection do
    association(:student, factory: :student)
    lesson
    success {"It went well"}
    struggle {"This was hard"}
  end

  factory :lesson_feedback do
    association(:teacher, factory: :teacher)
    association(:student, factory: :student)
    lesson
    saved_feedback {"Generic saved feedback"}
    submitted_feedback {nil}
    submitted_at {nil}
    resources {nil}
  end

  factory :lesson_insight do
    lesson
    association(:student, factory: :student)
    section
    teacher_id {nil}
    insight_response {'{"progress":"test","misconceptions":"none","assessment":"good","next_steps":"continue"}'}
  end

  factory :activity_section do
    sequence(:key) {|n| "activity-section-#{n}"}
    sequence(:position)
    lesson_activity
  end

  factory :activity do
    level
    user
    level_source {create(:level_source, level: level)}
  end

  factory :framework do
    sequence(:shortcode) {|n| "framework-#{n}"}
    sequence(:name) {|n| "Framework #{n}"}
  end

  factory :standard_category do
    sequence(:shortcode) {|n| "category-#{n}"}
    sequence(:description) {|n| "fake category description #{n}"}
    category_type {'fake category type'}
  end

  factory :standard do
    framework
    sequence(:shortcode) {|n| "standard-#{n}"}
    sequence(:description) {|n| "fake description #{n}"}

    trait :with_category do
      after(:create) do |s|
        s.category = create :standard_category, framework: s.framework
      end
    end
  end

  factory :concept do
    sequence(:name) {|n| "Algorithm #{n}"}
    trait :with_video do
      after(:create) do |concept|
        video = create(:video)
        concept.video_key = video.key
        concept.save!
      end
    end
  end

  factory :video do
    sequence(:key) {|n| "concept_#{n}"}
    youtube_code {'Bogus text'}
    download {'https://videos.code.org/test-video.mp4'}
  end

  factory :follower do
    association :student_user, factory: %i[student sponsored]

    transient do
      section {nil}
      user {nil}
    end

    after(:build) do |follower, evaluator|
      follower.user = evaluator.user ||
        evaluator.section.try(:user) ||
        build(:teacher)
      follower.section = evaluator.section || build(:section, user: follower.user)
    end
  end

  factory :user_level do
    user {create(:student)}
    level {create(:applab)}
  end

  factory :anonymous_level_progress, class: 'AnonymousLevel::Progress' do
    association :script
    association :level, factory: :applab

    anon_user_id {Cdo::AnonUserId.generate}
  end

  factory :anonymous_level_geo, class: 'AnonymousLevel::Geo' do
    anon_user_id {Cdo::AnonUserId.generate}
    country {Faker::Address.unique.country}
    state {Faker::Address.unique.state}
    city {Faker::Address.unique.city}
    postal_code {Faker::Address.unique.postcode}
  end

  factory :anonymous_level_client, class: 'AnonymousLevel::Client' do
    anon_user_id {Cdo::AnonUserId.generate}
    name {Faker::Lorem.word.capitalize}

    trait :amazon_mobile_app do
      name {SharedConstants::MOBILE_APP_NAME}
      install_source {'com.amazon.venezia'}
    end
  end

  factory :user_script do
    user {create(:student)}
    script {create(:single_unit_course, published_state: Curriculum::SharedCourseConstants::PUBLISHED_STATE.stable).first_unit}

    after(:build) do |user_script|
      unit_group = user_script.script.original_unit_group
      if unit_group
        user_script.unit_group = unit_group
      end
    end
  end

  factory :user_school_info do
    user {create(:teacher)}
    start_date {DateTime.now}
    last_confirmation_date {DateTime.now}
    association :school_info
  end

  factory :peer_review do
    submitter {create(:teacher)}
    from_instructor {false}
    script {create(:script)}
    level {create(:level)}
    level_source {create(:level_source)}
    data {"MyText"}
    before :create do |peer_review|
      create(:user_level, user: peer_review.submitter, level: peer_review.level)
    end

    trait :reviewed do
      reviewer {create(:teacher)}
    end
  end

  factory :level_group, class: LevelGroup do
    game {create(:game, app: "level_group")}
    sequence(:name) {|n| "Level_Group_Level_#{n}"}
    transient do
      title {'title'}
      submittable {false}
    end
    properties do
      {
        title: title,
        anonymous: false,
        submittable: submittable,
        pages: [{levels: ['level1', 'level2']}, {levels: ['level3']}]
      }
    end

    # create real sublevels, and update pages to match.
    trait :with_sublevels do
      after(:create) do |lg|
        levels_and_texts_by_page = [create_list(:sublevel, 2), [create(:sublevel)]]
        lg.update_levels_and_texts_by_page(levels_and_texts_by_page)
      end
    end
  end

  factory :bubble_choice_level, class: BubbleChoice do
    game {create(:game, app: "bubble_choice")}
    sequence(:name) {|n| "Bubble_Choice_Level_#{n}"}
    display_name {'display_name'}
    properties do
      {
        display_name: display_name,
      }
    end

    # Allow passing a list of levels in the create method to automatically set
    # up sublevels
    transient do
      sublevels {[]}
    end

    after(:create) do |bubble_choice, evaluator|
      bubble_choice.setup_sublevels(evaluator.sublevels.pluck(:name)) if evaluator.sublevels.present?
    end

    # Also allow specifying a trait to automatically create sublevels
    trait :with_sublevels do
      sublevels {create_list(:level, 3)}
    end
  end

  factory :survey_result do
    user {create(:teacher)}
    kind {'Diversity2016'}
    properties {{diversity_asian: "1", diversity_farm: "3"}}
  end

  factory :hint_view_request do
    user {create(:student)}
    script {create(:script)}
    level {create(:level)}
  end

  factory :authored_hint_view_request do
    user {create(:student)}
    script {create(:script)}
    level {create(:level)}
    prev_level_source_id {create(:level_source).id}
    next_level_source_id {create(:level_source).id}
    final_level_source_id {create(:level_source).id}
  end

  factory :level_concept_difficulty do
    level {create(:level)}
    repeat_loops {2}
  end

  factory :user_proficiency do
    user {create(:student)}
    sequencing_d1_count {1}
    repeat_loops_d2_count {2}
    repeat_loops_d4_count {3}
    conditionals_d5_count {4}
  end

  # school info: default to public with district and school
  # Other variations have factories below
  factory :school_info, parent: :school_info_us_public do
    with_school
  end

  # this is the only factory used for testing the deprecated data formats (without country).
  factory :school_info_without_country, class: SchoolInfo do
    school_type {SchoolInfo::SCHOOL_TYPE_PUBLIC}
    state {'WA'}
    association :school_district
  end

  factory :school_info_non_us, class: SchoolInfo do
    country {'GB'}
    school_name {'Grazebrook'}
  end

  factory :school_info_us_non_nces, class: SchoolInfo do
    country {'US'}
    school_name {'Non NCES School'}
    zip {'12345'}
  end

  factory :school_info_us_non_school_setting, class: SchoolInfo do
    country {'US'}
    school_type {SchoolInfo::SCHOOL_TYPE_NO_SCHOOL_SETTING}
    zip {'12345'}
  end

  factory :school_info_us, class: SchoolInfo do
    country {'US'}

    trait :with_district do
      association :school_district
    end

    trait :with_school do
      # Use state and school_type from the parent school_info. Also make sure
      # that we create rather than just building the school, to accommodate the
      # custom School#id logic
      school {create(:public_school, state: state, school_type: school_type)}
    end
  end

  # although some US school types behave identically, we keep their factories separate here
  # because the behavior of each school type may diverge over time.
  factory :school_info_us_private, parent: :school_info_us do
    school_type {SchoolInfo::SCHOOL_TYPE_PRIVATE}
    state {'NJ'}
    zip {'08534'}
    school_name {'Princeton Day School'}
  end

  factory :school_info_us_other, parent: :school_info_us do
    school_type {SchoolInfo::SCHOOL_TYPE_OTHER}
    state {'NJ'}
    zip {'08534'}
    school_name {'Princeton Day School'}
  end

  factory :school_info_with_public_school_only, class: SchoolInfo do
    association :school, factory: :public_school
  end

  factory :school_info_with_private_school_only, class: SchoolInfo do
    association :school, factory: :private_school
  end

  factory :school_info_with_charter_school_only, class: SchoolInfo do
    association :school, factory: :charter_school
  end

  factory :school_info_us_public, parent: :school_info_us do
    school_type {SchoolInfo::SCHOOL_TYPE_PUBLIC}
    state {'WA'}
  end

  factory :school_info_us_charter, parent: :school_info_us do
    school_type {SchoolInfo::SCHOOL_TYPE_CHARTER}
    state {'WA'}
  end

  factory :school_info_us_homeschool, parent: :school_info_us do
    school_type {SchoolInfo::SCHOOL_TYPE_HOMESCHOOL}
    state {'NJ'}
    zip {'08534'}
  end

  factory :school_info_us_after_school, parent: :school_info_us do
    school_type {SchoolInfo::SCHOOL_TYPE_AFTER_SCHOOL}
    state {'NJ'}
    zip {'08534'}
    school_name {'Princeton Day School'}
  end

  factory :school_info_non_us_homeschool, parent: :school_info_non_us do
    school_type {SchoolInfo::SCHOOL_TYPE_HOMESCHOOL}
    school_name {nil}
  end

  factory :school_info_non_us_after_school, parent: :school_info_non_us do
    school_type {SchoolInfo::SCHOOL_TYPE_AFTER_SCHOOL}
  end

  # end school info

  factory :school_district do
    # School district ids are provided
    id {(SchoolDistrict.maximum(:id) || 0) + 1}

    name {"A school district"}
    city {"Seattle"}
    state {"WA"}
    zip {"98101"}
  end

  factory :school_stats_by_year do
    grade_10_offered {true}
    school_year {"2016-2017"}
    school {build(:school)}

    trait :is_high_school do
      grade_09_offered {true}
      grade_10_offered {true}
      grade_11_offered {true}
      grade_12_offered {true}
      grade_13_offered {true}
    end

    trait :is_k8_school do
      grade_09_offered {false}
      grade_10_offered {false}
      grade_11_offered {false}
      grade_12_offered {false}
      grade_13_offered {false}

      grade_kg_offered {true}
      grade_01_offered {true}
      grade_02_offered {true}
      grade_03_offered {true}
      grade_04_offered {true}
      grade_05_offered {true}
      grade_06_offered {true}
      grade_07_offered {true}
      grade_08_offered {true}
    end
  end

  # Default school to public school. More specific factories below
  factory :school, parent: :public_school

  factory :school_common, class: School do
    # school ids are not auto-assigned, so we have to assign one here
    id {(School.maximum(:id) || 0).next.to_s}
    address_line1 {"123 Sample St"}
    address_line2 {"attn: Main Office"}
    city {"Seattle"}
    state {"WA"}
    zip {"98122"}

    trait :with_district do
      association :school_district
    end

    trait :is_high_school do
      after(:create) do |school|
        create(:school_stats_by_year, :is_high_school, school: school)
      end
    end

    trait :is_k8_school do
      after(:create) do |school|
        build(:school_stats_by_year, :is_k8_school, school: school)
      end
    end
  end

  factory :public_school, parent: :school_common do
    school_type {SchoolInfo::SCHOOL_TYPE_PUBLIC}
    name {"A seattle public school"}
    with_district
  end

  factory :private_school, parent: :school_common do
    school_type {SchoolInfo::SCHOOL_TYPE_PRIVATE}
    name {"A seattle private school"}
  end

  factory :charter_school, parent: :school_common do
    school_type {SchoolInfo::SCHOOL_TYPE_CHARTER}
    name {"A seattle charter school"}
    with_district
  end

  factory :regional_partner do
    sequence(:name) {|n| "Partner#{n}"}
    group {1}
    pl_programs_offered {['CSD', 'CSP']}
    applications_principal_approval {RegionalPartner::ALL_REQUIRE_APPROVAL}
    is_active {true}
  end

  factory :regional_partner_with_mappings, parent: :regional_partner do
    sequence(:name) {|n| "Partner#{n}"}
    group {1}
    mappings do
      [
        create(
          :pd_regional_partner_mapping,
          zip_code: 98143,
          state: nil
        )
      ]
    end
  end

  factory :regional_partner_with_summer_workshops, parent: :regional_partner do
    sequence(:name) {|n| "Partner#{n}"}
    contact_name {"Contact Name"}
    contact_email {"contact@code.org"}
    group {1}
    apps_open_date_teacher {(Time.zone.today - 2.days).strftime("%Y-%m-%d")}
    apps_close_date_teacher {(Time.zone.today + 3.days).strftime("%Y-%m-%d")}
    csd_cost {10}
    csp_cost {12}
    cost_scholarship_information {"Additional scholarship information will be here."}
    additional_program_information {"Additional program information will be here."}
    pd_workshops do
      [
        create(
          :summer_workshop,
          location_name: "Training building",
          location_address: "3 Smith Street",
          sessions_from: (Time.zone.today + 3.months)
        )
      ]
    end

    trait :with_apps_priority_deadline_date do
      apps_priority_deadline_date {(Time.zone.today + 5.days).strftime("%Y-%m-%d")}
    end
  end

  factory :regional_partner_program_manager do
    regional_partner {create(:regional_partner)}
    program_manager {create(:teacher)}
  end

  factory :regional_partners_school_district do
    association :school_district
    association :regional_partner
  end

  factory :channel_token do
    transient {storage_user {nil}}
    # Note: This creates channel_tokens where the channel is NOT an accurately
    # encrypted version of storage_app_id/app_id
    storage_app_id {1}
    association :level
    storage_id {storage_user.try(:id) || 2}
  end

  factory :seeded_s3_object do
    bucket {"Bucket containing object"}
    key {"Object Key"}
    etag {"Object etag"}
  end

  factory :email_preference do
    email {'test@example.net'}
    opt_in {false}
    ip_address {'10.0.0.1'}
    source {:ACCOUNT_SIGN_UP}
  end

  factory :user_geo do
    ip_address {'10.0.0.1'}

    # Space Needle
    trait :seattle do
      city {'Seattle'}
      state {'Washington'}
      country {'United States'}
      postal_code {'98109'}
      latitude {47.620470}
      longitude {-122.349181}
    end

    # Sydney Opera House
    trait :sydney do
      city {'Sydney'}
      state {'New South Wales'}
      country {'Australia'}
      postal_code {'2000'}
      latitude {-33.859100}
      longitude {151.200200}
    end
  end

  factory :teacher_feedback do
    association :student
    association :teacher
    association :level
    association :script

    trait :with_script_level do
      after(:build) do |tf|
        create(:script_level, script: tf.script, levels: [tf.level])
      end
    end
  end

  factory :code_review do
    user_id {1}
    project_id {1}
    script_id {1}
    level_id {1}
    project_level_id {1}
    project_version {"1"}
    storage_id {1}
  end

  factory :code_review_comment do
    association :commenter, factory: :student
    association :code_review

    is_resolved {false}
    comment {'a note about the project'}
  end

  factory :code_review_group do
    sequence(:name) {|n| "group_name_#{n}"}
    association :section
  end

  factory :code_review_group_member do
    association :follower
    association :code_review_group
  end

  factory :project_commit do
    sequence(:project_id)
    sequence(:object_version_id)
    comment {'a commit comment'}
  end

  factory :teacher_score do
    association :user_level
    association :teacher
  end

  factory :contact_rollups_raw do
    sequence(:email) {|n| "contact_#{n}@example.domain"}
    sequence(:sources) {|n| "dashboard.table_#{n}"}
    data {{opt_in: true}}
    data_updated_at {Time.now.utc}
  end

  factory :contact_rollups_processed do
    transient do
      data_updated_at {Time.now.utc}
    end

    sequence(:email) {|n| "contact_#{n}@example.domain"}
    data {{'opt_in' => true}}

    after(:build) do |contact, evaluator|
      contact.data[:updated_at] = evaluator.data_updated_at
    end
  end

  factory :contact_rollups_pardot_memory do
    sequence(:email) {|n| "contact_#{n}@example.domain"}
    sequence(:pardot_id) {|n| n}
    pardot_id_updated_at {Time.now.utc - 1.hour}
    data_synced {{db_Opt_In: 'No'}}
    data_synced_at {Time.now.utc}
  end

  factory :lti_integration do
    issuer {SecureRandom.alphanumeric}
    client_id {SecureRandom.alphanumeric}
    platform_name {"canvas_cloud"}
    auth_redirect_url {"http://test.org/auth"}
    jwks_url {"jwks_url"}
    access_token_url {"access_token_url"}
  end

  factory :lti_user_identity do
    subject {"subject"}
    lti_integration {create(:lti_integration)}
    user {create(:student)}

    # Let callers optionally pass deployments to attach after creation
    transient do
      attach_deployments {[]} # accept one or many deployments
    end

    after(:create) do |identity, evaluator|
      Array(evaluator.attach_deployments).compact.each do |dep|
        identity.lti_deployments << dep
      end
    end

    # Convenience trait that creates one deployment (linked to same integration)
    trait :with_deployment do
      after(:create) do |identity, _|
        identity.lti_deployments << create(:lti_deployment, lti_integration: identity.lti_integration)
      end
    end

    # Add multiple deployments
    trait :with_deployments do
      transient {deployment_count {2}}
      after(:create) do |identity, evaluator|
        deps = create_list(:lti_deployment, evaluator.deployment_count, lti_integration: identity.lti_integration)
        identity.lti_deployments << deps
      end
    end
  end

  factory :lti_deployment do
    deployment_id {"deployment"}
    lti_integration {create(:lti_integration)}
  end

  factory :lti_course do
    association :lti_integration
    lti_deployment {build(:lti_deployment, lti_integration:)}
    context_id {SecureRandom.uuid}
    course_id {SecureRandom.uuid}
    nrps_url {"http://test.org/api/names_and_roles"}
    resource_link_id {"resource_link_id"}
  end

  factory :lti_section do
    lti_course {create(:lti_course)}
    section {create(:section)}
    lms_section_id {SecureRandom.uuid}
  end

  factory :new_feature_feedback do
    association :user, factory: :teacher

    form_key {'progress_v2'}
    satisfied {true}
  end

  factory :parental_permission_request do
    user {create(:young_student, :without_parent_permission)}
    parent_email {"contact@example.domain"}
    resends_sent {0}

    trait :old do
      after(:create) do |permission|
        permission.created_at = permission.created_at - 2.days
        permission.save
      end
    end

    trait :granted do
      user {create(:young_student, :with_parent_permission)}
    end
  end

  factory :rubric do
    association :lesson
    association :level

    trait :with_learning_goals do
      transient do
        num_learning_goals {2}
      end

      after(:create) do |rubric, evaluator|
        evaluator.num_learning_goals.times do
          create(:learning_goal, rubric: rubric)
        end
      end
    end

    trait :with_teacher_evaluations do
      transient do
        num_learning_goals {1}
        num_evaluations_per_goal {1}
        teacher {create(:teacher)}
        student {create(:student)}
      end

      after(:create) do |rubric, evaluator|
        evaluator.num_learning_goals.times do
          create(
            :learning_goal,
            :with_teacher_evaluations,
            rubric: rubric,
            num_evaluations: evaluator.num_evaluations_per_goal,
            teacher: evaluator.teacher,
            student: evaluator.student
          )
        end
      end
    end
  end

  factory :learning_goal do
    association :rubric
    position {0}
    learning_goal {"Test Learning Goal"}
    ai_enabled {false}

    trait :with_teacher_evaluations do
      transient do
        num_evaluations {1}
        teacher {create(:teacher)}
        student {create(:student)}
      end

      after(:create) do |learning_goal, evaluator|
        evaluator.num_evaluations.times do
          create(
            :learning_goal_teacher_evaluation,
            learning_goal: learning_goal,
            teacher: evaluator.teacher,
            user: evaluator.student
          )
        end
      end
    end
  end

  factory :learning_goal_evidence_level do
    association :learning_goal
    understanding {0}
    teacher_description {"Description for teacher"}
  end

  factory :learning_goal_teacher_evaluation do
    association :learning_goal
    association :teacher, factory: :teacher
    association :user, factory: :student
    understanding {0}
  end

  factory :rubric_ai_evaluation do
    transient do
      student {create(:student)}
    end

    user {student}
    project_id {789}
    association :requester, factory: :teacher
    association :rubric
    status {1}
    project_version {"1"}
  end

  factory :learning_goal_ai_evaluation do
    association :learning_goal
    association :rubric_ai_evaluation
    understanding {0}
    ai_confidence {1}
  end

  factory :learning_goal_ai_evaluation_feedback do
    association :learning_goal_ai_evaluation
    teacher_id {0}
    ai_feedback_approval {false}
    false_positive {false}
    false_negative {false}
    vague {false}
    feedback_other {true}
    other_content {'other'}
  end

  factory :student_work_evaluation_summary do
    student_work_evaluation_id {1}
    student_work_evaluation_summary_id {1}
  end

  factory :user_level_evaluation do
    association :student, factory: :student
    association :level
    association :unit
    code_version {"4s&7ya"}
    evaluator {"AI"}
    evaluation {"Ok"}
    evaluation_criteria {"Does the student's work on this level meet the requirements?"}
    reasoning {"The student's did some of what they were supposed to."}
  end

  factory :potential_teacher do
    association :script
    name {"foosbars"}
    email {"foobar@example.com"}
    receives_marketing {true}
  end

  factory :aichat_event do
    association :user
  end

  factory :aichat_request do
    association :user
    model_customizations {{temperature: 0.5, retrievalContexts: ["test"], systemPrompt: "test", selectedModelId: "test"}}
    new_message {{chatMessageText: "hello", role: 'user', status: 'unknown', timestamp: Time.now.to_i}}
    stored_messages {[]}
    level_id {1}
    script_id {1}
    project_id {1}
  end

  factory :aidiff_thread do
    association :user
    external_id {"1234"}
    llm_version {"dummy_llm"}
    context_type {"general"}
  end

  factory :aidiff_message do
    association :aidiff_thread, factory: :aidiff_thread
    external_id {"1234"}
    role {:assistant}
    content {"Lorem ipsum"}
    is_preset {false}
  end

  factory :aidiff_exit_ticket do
    association :aidiff_thread, factory: :aidiff_thread
    association :user
    title {"An Aritfact Title"}
    content {"Lorem ipsum"}
    type {"AidiffExitTicket"}
  end

  factory :aidiff_lesson_hook do
    association :aidiff_thread, factory: :aidiff_thread
    association :user
    title {"An Aritfact Title"}
    content {"Lorem ipsum"}
    type {"AidiffLessonHook"}
  end

  factory :aidiff_artifact_association do
    association :aidiff_artifact
    association :unit
    association :unit_group
    association :lesson
    association :section
  end

  factory :modular_course_context, class: Hash do
    skip_create
    initialize_with do
      original_unit_group = create(:unit_group, :stable)
      new_unit_group = create(:unit_group, :stable)
      unit_a = create(:unit, :with_levels)
      unit_b = create(:unit, :with_levels)

      [original_unit_group, new_unit_group].each do |unit_group|
        create(:course_version, content_root: unit_group)
        [unit_a, unit_b].each_with_index do |unit, index|
          create(:unit_group_unit, unit_group: unit_group, script: unit, position: index + 1)
        end
      end

      {
        original_unit_group: original_unit_group,
        new_unit_group: new_unit_group,
        unit_a: unit_a,
        unit_b: unit_b,
      }
    end
  end

  factory :sign_in do
    association :user
    sign_in_at {Time.now.utc}
    sign_in_count {1}
  end

  factory :user_data_retention_status, class: 'User::DataRetentionStatus' do
    association :user
  end

  factory :foorm_submission, class: 'Foorm::Submission' do
    form_name {''}
    form_version {1}
    answers {''}
  end

  factory :simple_survey_form, class: 'Foorm::SimpleSurveyForm' do
    form_name {''}
    form_version {1}
    path {'path'}
  end

  factory :simple_survey_submission, class: 'Foorm::SimpleSurveySubmission' do
    association :user
    association :simple_survey_form
  end

  factory :misc_survey, class: 'Pd::MiscSurvey' do
    association :user
    form_id {1}
  end

  factory :teacher_notification do
    association :user
    title {"Test Teacher Notification"}
    description {"Test teacher notification description"}
    icon_name {"notification_icon"}
    icon_color {"blue"}
    href_links {[{'url' => 'https://example.com', 'text' => 'Test Link'}]}
    ai_prompts {[{'text' => 'Test Prompt', 'prompt' => 'Test prompt text'}]}
    priority {0}
    expires_at {1.day.from_now}
    read_at {nil}
    is_dismissed {false}
  end

  factory :quiz_question do
    sequence(:key) {SecureRandom.uuid}
    sequence(:name) {|n| "Question #{n}"}
    content {{question_title: 'What is 2 + 2?', choices: ['3', '4', '5'], correct: ['4']}}
  end

  factory :multiple_choice_question, class: MultipleChoiceQuestion do
    sequence(:key) {SecureRandom.uuid}
    sequence(:name) {|n| "Multiple choice question #{n}"}
    content do
      {
        question_title: 'What is 2 + 2?',
        choices: [{id: 'a', text: '3'}, {id: 'b', text: '4'}, {id: 'c', text: '5'}],
        correct_choice_id: 'b'
      }
    end
  end

  factory :free_response_question, class: FreeResponseQuestion do
    sequence(:key) {SecureRandom.uuid}
    sequence(:name) {|n| "Free response question #{n}"}
    content do
      {
        question_title: 'Give one specific example of an abstraction you used during this lesson.',
        description: 'An example of an abstraction is a function or class that encapsulates a concept or behavior.'
      }
    end
  end

  factory :multiple_select_question, class: MultipleSelectQuestion do
    sequence(:key) {SecureRandom.uuid}
    sequence(:name) {|n| "Multiple select question #{n}"}
    content do
      {
        question_title: 'Which of these are even?',
        choices: [{id: 'a', text: '2'}, {id: 'b', text: '3'}, {id: 'c', text: '4'}],
        correct_choice_ids: ['a', 'c']
      }
    end
  end

  factory :match_question, class: MatchQuestion do
    sequence(:key) {SecureRandom.uuid}
    sequence(:name) {|n| "Match question #{n}"}
    content do
      {
        question_title: 'Match each expression to its value.',
        pairs: [
          {id: 'p1', items: [{id: 'a', text: '1 + 1'}, {id: 'x', text: '2'}]},
          {id: 'p2', items: [{id: 'b', text: '2 + 1'}, {id: 'y', text: '3'}]},
          {id: 'p3', items: [{id: 'c', text: '2 + 2'}, {id: 'z', text: '4'}]},
        ]
      }
    end
  end

  factory :quiz_question_standard do
    quiz_question
    standard
  end

  factory :quiz_question_placement do
    level factory: :quiz
    quiz_question
    page {1}
    sequence(:position)
  end

  factory :quiz_attempt do
    user
    level factory: :quiz
    unit
    attempt_number {1}
    started_at {Time.now}
  end

  factory :quiz_question_response do
    quiz_attempt
    quiz_question
    response_data {{selected: ['4']}}
    grading_status {QuizQuestionResponse::GRADING_STATUSES.first}
  end
end
