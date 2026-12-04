# == Schema Information
#
# Table name: sections
#
#  id                   :integer          not null, primary key
#  user_id              :integer          not null
#  name                 :string(255)
#  created_at           :datetime
#  updated_at           :datetime
#  code                 :string(255)
#  script_id            :integer
#  course_id            :integer
#  grade                :string(255)
#  login_type           :string(255)      default("email"), not null
#  deleted_at           :datetime
#  stage_extras         :boolean          default(FALSE), not null
#  section_type         :string(255)
#  first_activity_at    :datetime
#  pairing_allowed      :boolean          default(TRUE), not null
#  sharing_disabled     :boolean          default(FALSE), not null
#  hidden               :boolean          default(FALSE), not null
#  tts_autoplay_enabled :boolean          default(FALSE), not null
#  restrict_section     :boolean          default(FALSE)
#  properties           :text(65535)
#  participant_type     :string(255)      default("student"), not null
#  lti_integration_id   :bigint
#  avatar_color         :integer
#  avatar_emoji         :integer
#  ai_chat_access_level :string(255)      default("disabled")
#  demo_type            :string(255)
#  ai_challenge_enabled :boolean          default(FALSE), not null
#
# Indexes
#
#  fk_rails_20b1e5de46                      (course_id)
#  fk_rails_f0d4df9901                      (lti_integration_id)
#  index_sections_on_code                   (code) UNIQUE
#  index_sections_on_script_id              (script_id)
#  index_sections_on_user_id                (user_id)
#  index_sections_on_user_id_and_demo_type  (user_id,demo_type,deleted_at) UNIQUE
#

require 'full-name-splitter'
require 'cdo/code_generation'
require 'cdo/mailjet'
require 'cdo/safe_names'
require 'policies/lti'

class Section < ApplicationRecord
  export_to_analytics

  data_classification(
    id: :confidential,
    user_id: :confidential,
    name: :confidential,
    created_at: :confidential,
    updated_at: :confidential,
    code: :confidential,
    script_id: :confidential,
    course_id: :confidential,
    grade: :confidential,
    login_type: :confidential,
    deleted_at: :confidential,
    stage_extras: :confidential,
    section_type: :confidential,
    first_activity_at: :confidential,
    pairing_allowed: :confidential,
    sharing_disabled: :confidential,
    hidden: :confidential,
    tts_autoplay_enabled: :confidential,
    restrict_section: :confidential,
    properties: :confidential,
    participant_type: :confidential,
    lti_integration_id: :confidential,
    avatar_color: :confidential,
    avatar_emoji: :confidential,
    ai_chat_access_level: :confidential,
    demo_type: :confidential,
    ai_challenge_enabled: :confidential,
  )

  include SerializedProperties
  include SharedConstants
  include Curriculum::SharedCourseConstants
  self.inheritance_column = :login_type

  class << self
    def find_sti_class(type_name)
      super(type_name.camelize + 'Section')
    end

    def sti_name
      name.underscore.sub('_section', '')
    end
  end

  # Sets a class variable for student limit.
  # Is passed to React and HAML 'add_student' alerts.
  @@section_capacity = 500

  include Rails.application.routes.url_helpers
  acts_as_paranoid

  belongs_to :user, optional: true

  has_many :section_instructors, dependent: :destroy
  has_many :active_section_instructors, -> {where(status: :active)}, class_name: 'SectionInstructor'
  has_many :instructors, through: :active_section_instructors, class_name: 'User'
  has_one :lti_section
  has_one :lti_course, through: :lti_section
  before_validation :strip_emoji_from_name
  before_create :assign_code
  after_destroy :soft_delete_lti_section

  has_many :followers, dependent: :destroy
  accepts_nested_attributes_for :followers

  has_many :students, -> {order('name')}, through: :followers, source: :student_user
  accepts_nested_attributes_for :students

  validates :name, presence: true, unless: -> {deleted?}
  validates :course_id, presence: true, if: -> {script_id.present?}
  validates :demo_type, uniqueness: {scope: [:user_id, :deleted_at]}, allow_nil: true

  belongs_to :script, class_name: 'Unit', optional: true
  belongs_to :unit_group, foreign_key: 'course_id', optional: true

  has_many :section_hidden_lessons
  has_many :section_hidden_scripts
  has_many :code_review_groups

  has_many :aidiff_artifact_associations, dependent: :destroy
  has_many :aidiff_artifacts, through: :aidiff_artifact_associations

  # We want to replace uses of "stage" with "lesson" when possible, since "lesson" is the term used by curriculum team.
  # Use an alias here since it's not worth renaming the column in the database. Use "lesson_extras" when possible.
  alias_attribute :lesson_extras, :stage_extras

  validates :participant_type, acceptance: {accept: Curriculum::SharedCourseConstants::PARTICIPANT_AUDIENCE.to_h.values, message: 'must be facilitator, teacher, or student'}

  serialize :grade, coder: GradesArray
  # Allow accessing section.grades, without a costly column rename.
  alias_attribute :grades, :grade

  validate :grades_are_subset_of_valid_grades, unless: -> {grades.nil?}
  validate :grades_with_pl_are_only_pl, unless: -> {grades.nil?}

  validate :pl_sections_must_use_email_logins
  validate :pl_sections_must_use_pl_grade
  validate :participant_type_not_changed

  scope :visible, -> {where(hidden: false)}

  validates :ai_chat_access_level, inclusion: {in: SharedConstants::AI_CHAT_ACCESS_LEVELS.values}

  # PL courses which are run with adults should be set up with teacher accounts so they must use
  # email logins
  def pl_sections_must_use_email_logins
    if pl_section? && login_type != LOGIN_TYPE_EMAIL
      errors.add(:login_type, 'must be email for professional learning sections.')
    end
  end

  # PL courses which are run with adults should have the grade type of 'pl'.
  # This value was recommended by RED team.
  def pl_sections_must_use_pl_grade
    if pl_section? && grades != [SharedConstants::PL_GRADE_VALUE]
      errors.add(:grades, 'must be ["pl"] for pl section.')
    end
  end

  # Once a section is set with a certain participant type we do not want to allow changing it
  # as that could cause a bad state where users in the section do not have permissions to view
  # the course the section is assigned to
  def participant_type_not_changed
    if participant_type_changed? && persisted?
      errors.add(:participant_type, "can not be update once set.")
    end
  end

  # We want the `grades` attribute to be a list that only includes elements
  # that exist in the list of valid grades.
  def grades_are_subset_of_valid_grades
    unless Section.valid_grades?(grades)
      errors.add(:grades, "must be one or more of the valid student grades. Expected: #{VALID_GRADES}. Got: #{grades}.")
    end
  end

  # If the grades include 'pl', they must *ONLY* include 'pl'.
  # E.g.: You can't have a section with 'K' and 'pl'.
  def grades_with_pl_are_only_pl
    if grades.include?(SharedConstants::PL_GRADE_VALUE) && grades.length != 1
      errors.add(:grades, "cannot combine pl with other grades")
    end
  end

  def pl_section?
    participant_type != Curriculum::SharedCourseConstants::PARTICIPANT_AUDIENCE.student
  end

  serialized_attrs %w(code_review_expires_at suggested_lesson suggested_lesson_history)

  SUGGESTED_LESSON_PASSING_THRESHOLD = ActivityConstants::MINIMUM_PASS_RESULT
  SUGGESTED_LESSON_HISTORY_MAX_DAYS = 10

  def suggested_lesson_stale?
    data = suggested_lesson
    return true if data.nil?
    return true if suggested_lesson_history.nil?
    timestamp = data['timestamp']
    return true if timestamp.blank?
    Time.parse(timestamp.to_s).to_date < Time.zone.today
  rescue ArgumentError
    true
  end

  def compute_suggested_lesson
    unit = script
    section_students = students.to_a
    return if section_students.empty? || unit.nil?

    passing_level_ids_by_student = UserLevel.
      where(user: section_students, script: unit).
      where('best_result >= ? OR submitted = ?', SUGGESTED_LESSON_PASSING_THRESHOLD, true).
      group_by(&:user_id).
      transform_values {|uls| uls.to_set(&:level_id)}

    last_completed_lesson = nil
    finished_unit = true
    # A lesson with no lesson plan has nothing for a teacher to prep, so it's
    # never something this feature can suggest - drop it from the sequence
    # entirely rather than let it turn up as next_lesson/coming_up.
    numbered_lessons = unit.lessons.select {|lesson| lesson.numbered_lesson? && lesson.has_lesson_plan}
    checked_last_lesson = false
    threshold = [section_students.size / 2.0, 3].min

    numbered_lessons.reverse_each do |lesson|
      required_sls = lesson.script_levels.reject(&:bonus)
      next if required_sls.empty?

      completed_count = 0
      section_students.each do |student|
        passing_ids = passing_level_ids_by_student[student.id] || Set.new
        next unless required_sls.all? do |sl|
          level = sl.oldest_active_level
          if level.is_a?(BubbleChoice)
            level.sublevels.any? {|sub| passing_ids.include?(sub.id)}
          else
            passing_ids.include?(level.id)
          end
        end
        completed_count += 1
        break if completed_count >= threshold
      end

      met = completed_count >= threshold
      finished_unit = met unless checked_last_lesson
      checked_last_lesson = true

      if met
        last_completed_lesson = lesson
        break
      end
    end

    lessons = numbered_lessons
    next_lesson = if last_completed_lesson
                    lessons[lessons.index(last_completed_lesson) + 1]
                  else
                    lessons.first
                  end

    new_value = if finished_unit
                  {'completed_unit' => true, 'timestamp' => Time.now.utc.iso8601}
                else
                  {'lesson_id' => next_lesson.id, 'timestamp' => Time.now.utc.iso8601}
                end

    coming_up = if finished_unit
                  # derived from new_value, not a separate literal, so this can never
                  # disagree with what suggested_lesson itself says for today.
                  new_value.except('timestamp')
                else
                  idx = numbered_lessons.index(next_lesson)
                  next_next = numbered_lessons[idx + 1]
                  next_next ? {'lesson_id' => next_next.id} : {'completed_unit' => true}
                end

    today = Time.zone.today.iso8601
    cutoff = (Time.zone.today - SUGGESTED_LESSON_HISTORY_MAX_DAYS).iso8601
    history = (suggested_lesson_history || []).
      reject {|entry| entry['date'] == today || entry['date'] < cutoff}
    # coming_up is only ever read for the current day (see suggested_lessons
    # in SectionsController), so it's stored on suggested_lesson itself
    # rather than duplicated into every history entry.
    history << new_value.merge('date' => today)

    update!(suggested_lesson: new_value.merge('coming_up' => coming_up), suggested_lesson_history: history)
  end

  # This list is duplicated as SECTION_LOGIN_TYPE in shared_constants.rb and should be kept in sync.
  LOGIN_TYPES = [
    LOGIN_TYPE_EMAIL = 'email'.freeze,
    LOGIN_TYPE_PICTURE = 'picture'.freeze,
    LOGIN_TYPE_WORD = 'word'.freeze,
    LOGIN_TYPE_GOOGLE_CLASSROOM = 'google_classroom'.freeze,
    LOGIN_TYPE_CLEVER = 'clever'.freeze,
    LOGIN_TYPE_CLASSLINK = 'classlink'.freeze,
    LOGIN_TYPE_LTI_V1 = 'lti_v1'.freeze
  ]

  LOGIN_TYPES_OAUTH = [
    LOGIN_TYPE_GOOGLE_CLASSROOM,
    LOGIN_TYPE_CLEVER,
    LOGIN_TYPE_CLASSLINK
  ]

  TYPES = [
    # Insert non-workshop section types here.
  ].concat(Pd::Workshop::SECTION_TYPES).freeze
  validates :section_type, inclusion: {in: TYPES, allow_nil: true}

  VALID_GRADES = [
    SharedConstants::STUDENT_GRADE_LEVELS,
    SharedConstants::PL_GRADE_VALUE
  ].flatten.freeze

  # Native section codes are six letters. Google and Clever-based section codes
  # are prefixed with "G-" and "C-" respectively.
  SECTION_CODE_REGEX = /\A(?:[A-Z]{6}|[CG]-[A-Z0-9_-]+)\z/i

  ADD_STUDENT_EXISTS = 'exists'.freeze
  ADD_STUDENT_SUCCESS = 'success'.freeze
  ADD_STUDENT_FAILURE = 'failure'.freeze
  ADD_STUDENT_FORBIDDEN = 'forbidden'.freeze
  ADD_STUDENT_FULL = 'full'.freeze
  ADD_STUDENT_RESTRICTED = 'restricted'.freeze

  CSA = 'csa'.freeze
  CSA_ALT = 'csa-alt'.freeze
  CSA_PILOT_FACILITATOR = 'csa-pilot-facilitator'.freeze

  # A section can have five co-teachers, plus the owner, for a total of 6
  INSTRUCTOR_LIMIT = 6

  def self.valid_login_type?(type)
    LOGIN_TYPES.include? type
  end

  def self.valid_participant_type?(type)
    Curriculum::SharedCourseConstants::PARTICIPANT_AUDIENCE.to_h.value?(type)
  end

  def self.valid_grades?(grades)
    return false if grades.empty?
    (grades - VALID_GRADES).empty?
  end

  def self.valid_code?(code)
    code.to_s.match?(SECTION_CODE_REGEX)
  end

  # Override default script accessor to use our cache
  def script
    Unit.get_from_cache(script_id) if script_id
  end

  def unit_group
    UnitGroup.get_from_cache(course_id) if course_id
  end

  def course_offering_id
    unit_group ? unit_group&.course_version&.course_offering&.id : script&.get_course_version&.course_offering&.id
  end

  def course_display_name
    unit_group ? unit_group&.course_version&.localized_title : script&.get_course_version&.localized_title
  end

  def workshop_section?
    Pd::Workshop::SECTION_TYPES.include? section_type
  end

  def externally_rostered?
    [LOGIN_TYPE_EMAIL, LOGIN_TYPE_PICTURE, LOGIN_TYPE_WORD].exclude? login_type
  end

  # Section owners are always teachers.
  validates :user, presence: {unless: -> {deleted?}}
  def user_must_be_teacher
    errors.add(:user_id, 'must be a teacher') unless user.try(:teacher?)
  end
  validate :user_must_be_teacher, unless: -> {deleted?}

  # Getter helper. Since section owners are always teachers, referring to them
  # as such helps with readability.
  def teacher
    user
  end

  # Demo sections have a fixed roster of pre-enrolled demo students and no
  # join code; rosters and join codes are managed only at creation.
  def demo_section?
    demo_type.present?
  end

  def assign_code
    # Demo sections have no join code — students are pre-enrolled at creation
    # and no one else is permitted to join.
    return if demo_section?
    self.code = unused_random_code unless code
  end

  before_save :clear_demo_section_code
  # Demo sections never have a join code — students are pre-enrolled at
  # creation and no one else is permitted to join. Normalize the invariant on
  # every save rather than erroring, so the code is always nil regardless of
  # caller; defense-in-depth against any path that might try to set one.
  def clear_demo_section_code
    self.code = nil if demo_section?
  end

  after_save :ensure_owner_is_active_instructor
  def ensure_owner_is_active_instructor
    return if user.blank? || user.deleted?

    add_instructor(user)
  end

  after_save :add_teacher_to_mailjet_course_list
  def add_teacher_to_mailjet_course_list
    return unless saved_change_to_course_id? && course_id.present? && teacher.present?
    return unless unit_group
    MailJet.create_contact_and_add_to_course_list(teacher, unit_group.name)
  rescue => exception
    Observability::Errors.report(exception)
  end

  # return a version of self.students in which all students' names are
  # shortened to their first name (if unique) or their first name plus
  # the minimum number of letters in their last name needed to uniquely
  # identify them
  def name_safe_students
    name_splitter_proc = ->(student) {FullNameSplitter.split(student.name)}

    students_only = students.where.not(user_type: "teacher")

    SafeNames.get_safe_names(students_only, name_splitter_proc).map do |safe_name_and_student|
      # Replace each student name with the safe name (for this instance, not saved)
      safe_name, student = safe_name_and_student
      student.name = safe_name
      student
    end
  end

  def students_attributes=(params)
    follower_params = params.collect do |student|
      {
        user_id: user.id,
        student_user_attributes: student
      }
    end

    self.followers_attributes = follower_params
  end

  def student_joining_teacher_course?(user)
    return participant_type == Curriculum::SharedCourseConstants::PARTICIPANT_AUDIENCE.teacher && user.student?
  end

  # Checks if a user can join a section as a participant by
  # checking if they meet the participant_type for the section
  def can_join_section_as_participant?(user)
    return true if user.permission?(UserPermission::UNIVERSAL_INSTRUCTOR) || user.permission?(UserPermission::LEVELBUILDER)

    if participant_type == Curriculum::SharedCourseConstants::PARTICIPANT_AUDIENCE.facilitator
      return user.permission?(UserPermission::FACILITATOR)
    elsif participant_type == Curriculum::SharedCourseConstants::PARTICIPANT_AUDIENCE.teacher
      return user.teacher?
    elsif participant_type == Curriculum::SharedCourseConstants::PARTICIPANT_AUDIENCE.student
      return true #if participant_type is student let anyone join
    end

    false
  end

  # Sections can not be assigned courses where participants in the section
  # can not be participants in the course
  def self.can_be_assigned_course?(participant_audience, participant_type)
    Curriculum::SharedCourseConstants::PARTICIPANT_AUDIENCES_BY_TYPE[participant_type].include? participant_audience
  end

  # Adds the student to the section, restoring a previous enrollment to do so if possible.
  # @param student [User] The student to enroll in this section.
  # @return [ADD_STUDENT_EXISTS | ADD_STUDENT_SUCCESS | ADD_STUDENT_FAILURE] Whether the student was
  #   already in the section or has now been added.
  def add_student(student, added_by = nil)
    follower = Follower.with_deleted.find_by(section: self, student_user: student)

    # Demo sections only ever enroll demo students (done at creation by
    # create_demo). Guard here, at the shared chokepoint, so every present
    # and future enrollment path is covered. Uses the durable (uncached)
    # demo-student check: this is a guard, and the table is small.
    if demo_section? && !Policies::DemoSections.demo_student_durable?(student.id)
      return ADD_STUDENT_FORBIDDEN
    end

    return ADD_STUDENT_FAILURE if user_id == student.id
    return ADD_STUDENT_FAILURE if section_instructors.exists?(instructor: student)
    return ADD_STUDENT_FORBIDDEN unless can_join_section_as_participant?(student)
    # If the section is restricted, return a restricted error unless a user is added by
    # the teacher (Creating a Word or Picture login-based student) or is created via an
    # OAUTH login section (Google Classroom / clever) or LTI section (Canvas / Schoology).
    # added_by is passed only from the sections_students_controller, used by teachers to
    # manager their rosters.
    if restrict_section == true && (!follower || follower.deleted?)
      allowed =
        added_by&.id == user_id ||
        LOGIN_TYPES_OAUTH.include?(login_type) ||
        (login_type == LOGIN_TYPE_LTI_V1 && Policies::Lti.roster_sync_enabled?(teacher))
      return ADD_STUDENT_RESTRICTED unless allowed
    end

    # Unless the sections login type is Google or Clever
    if !externally_rostered? && (students.distinct(&:id).size >= @@section_capacity)
      # Return a full section error if the section is already at capacity.
      return ADD_STUDENT_FULL
    end

    follower = Follower.with_deleted.find_by(section: self, student_user: student)
    if follower
      if follower.deleted?
        follower.restore
        student.update!(sharing_disabled: sharing_disabled) unless student.sharing_disabled || Policies::DemoSections.demo_student?(student.id)
        return ADD_STUDENT_SUCCESS
      end
      return ADD_STUDENT_EXISTS
    end

    Follower.create!(section: self, student_user: student)
    student.update!(sharing_disabled: true) if sharing_disabled? && !Policies::DemoSections.demo_student?(student.id)
    return ADD_STUDENT_SUCCESS
  end

  # Remove a student from the section.
  # Follower is determined by the controller so that it can authorize first.
  # Optionally email the teacher.
  def remove_student(student, follower, options)
    follower.destroy

    if student.sections_as_student.empty? && !Policies::DemoSections.demo_student?(student.id)
      if student.under_13?
        student.update!(sharing_disabled: true)
      else
        student.update!(sharing_disabled: false)
      end
    end

    # Though in theory required, we are missing an email address for many teachers.
    if options[:notify] && user && user.email.present?
      FollowerMailer.student_disassociated_notify_teacher(teacher, student).deliver_now
    end
  end

  # Figures out the default script for this section. If the section is assigned to
  # a course rather than a script, it returns the first script in that course.
  # @return [Unit, nil]
  def default_script
    return script if script
    return unit_group.try(:default_unit_group_units).try(:first).try(:script)
  end

  def summarize_without_students(student_count: nil)
    summarize(include_students: false, student_count: student_count)
  end

  # Distinct student counts for many sections in one query, keyed by section
  # id. A section with no students has no key.
  def self.student_counts(sections)
    where(id: sections).joins(:students).unscope(:order).group(:id).distinct.count('users.id')
  end

  # Provides some information about a section. This provides a more concise set of information than
  # 'summarize' and is used for the list of sections in the teacher dashboard. This should reduce the amount of
  # data loaded and sent to the client than returning `summarize` for each section.
  # This is placed into the redux store as `teacherSections.sections` for all sections a teacher has access to.
  def concise_summarize
    ActiveRecord::Base.connected_to(role: :reading) do
      serialized_section_instructors = ActiveModelSerializers::SerializableResource.new(section_instructors, each_serializer: Api::V1::SectionInstructorInfoSerializer).as_json

      {
        id: id,
        name: name,
        courseVersionName: unit_group ? unit_group.name : script&.name,
        unitName: script&.name,
        unitPosition: unit_group_unit&.position,
        createdAt: created_at,
        login_type: login_type,
        grades: grades,
        providerManaged: provider_managed?,
        lesson_extras: lesson_extras,
        pairing_allowed: pairing_allowed,
        tts_autoplay_enabled: tts_autoplay_enabled,
        sharing_disabled: sharing_disabled?,
        studentCount: students.distinct(&:id).size,
        code: code,
        course_display_name: course_display_name,
        course_offering_id: course_offering_id,
        course_version_id: unit_group ? unit_group&.course_version&.id : script&.get_course_version&.id,
        unit_id: script_id,
        course_id: course_id,
        hidden: hidden,
        restrict_section: restrict_section,
        # this will be true when we are in emergency mode, for the scripts returned by ScriptConfig.hoc_scripts and ScriptConfig.csf_scripts
        post_milestone_disabled: !!script && !Gatekeeper.allows('postMilestone', where: {script_name: script.name}, default: true),
        code_review_expires_at: code_review_expires_at,
        is_assigned_csa: assigned_csa?,
        participant_type: participant_type,
        sectionInstructors: serialized_section_instructors,
        sync_enabled: Policies::Lti.roster_sync_enabled?(teacher),
        avatar_color: avatar_color,
        avatar_emoji: avatar_emoji,
        demo_type: demo_type,
        # These CAP fields are deprecated, but the frontend API clients still expect them.
        # TODO: Remove these fields once the frontend is updated to no longer require them.
        at_risk_age_gated_date: nil,
        at_risk_age_gated_us_state: nil,
      }
    end
  end

  # Provides additional information about a selected section.
  # This only additional information from `concise_summarize`, 'name' and 'id' are the only overlapping fields.
  # This is only needed for the teacher dashboard SELECTED section.
  def selected_section_summarize
    ActiveRecord::Base.connected_to(role: :reading) do
      ai_chat_dependency = assigned_ai_chat_tools_dependency
      login_type_name = I18n.t(login_type, scope: [:section, :type], default: login_type)
      if login_type == LOGIN_TYPE_LTI_V1
        issuer = lti_course.lti_integration.issuer
        login_type_name = Policies::Lti.issuer_name(issuer)
      end

      selected_unit = unit_group&.single_unit_course? ? unit_group.first_unit : script

      primary_instructor = {
        email: teacher.email,
        name: teacher.name,
        ltiRosterSyncEnabled: teacher&.properties&.[]("lti_roster_sync_enabled")
      }

      {
        id: id,
        name: name,
        students: students.includes(:primary_contact_info, :latest_parental_permission_request).distinct(&:id).map(&:summarize),
        login_type_name: login_type_name,
        script: {
          id: selected_unit&.id,
          name: selected_unit&.name,
          project_sharing: selected_unit&.project_sharing
        },
        course: {
          course_offering_id: course_offering_id,
          version_id: unit_group ? unit_group&.course_version&.id : script&.get_course_version&.id,
          unit_id: unit_group ? script_id : nil,
          lesson_extras_available: script.try(:lesson_extras_available),
          text_to_speech_enabled: script.try(:text_to_speech_enabled?),
        },
        any_student_has_progress: any_student_has_progress?,
        is_assigned_single_unit_course: unit_group&.single_unit_course?,
        primaryInstructor: primary_instructor,
        avatar_color: avatar_color,
        avatar_emoji: avatar_emoji,
        demo_type: demo_type,
        assigned_ai_chat_tools_dependency: ai_chat_dependency,
        assigned_required_inaccessible_ai_models: required_inaccessible_ai_models?(ai_chat_dependency),
        ai_chat_access_level: ai_chat_access_level,
        ai_challenge_enabled: ai_challenge_enabled,
        lesson_tutor_available: lesson_tutor_available?,
      }
    end
  end

  # Provides some information about a section. This is consumed by our SectionsAsStudentTable
  # React component on the student homepage.
  # This provides all information in `selected_section_summarize` and `concise_summarize` as well as additional fields.
  #
  # role: defaults to :reading (replica), but callers that just wrote data this same request
  # (e.g. right after Section#add_student) should pass :writing to read their own write back
  # from the primary, since the replica may not have caught up yet.
  #
  # student_count: a count the caller already has, from Section.student_counts,
  # so summarizing many sections does not count each one separately.
  def summarize(include_students: true, role: :reading, student_count: nil)
    ActiveRecord::Base.connected_to(role: role) do
      ai_chat_dependency = assigned_ai_chat_tools_dependency
      base_url = CDO.studio_url('/teacher_dashboard/sections/')

      course_version_name =
        if unit_group
          unit_group.name
        elsif script_id
          if unit_group_unit
            unit_group_unit.unit_group.name
          else
            script.name
          end
        end

      selected_unit = unit_group&.single_unit_course? ? unit_group.first_unit : script

      unique_students = students.distinct(&:id) if include_students
      num_students =
        if include_students
          unique_students.size
        else
          student_count || students.unscope(:order).distinct.count
        end

      serialized_section_instructors = ActiveModelSerializers::SerializableResource.new(section_instructors, each_serializer: Api::V1::SectionInstructorInfoSerializer).as_json
      primary_instructor = {
        email: teacher.email,
        name: teacher.name,
        ltiRosterSyncEnabled: teacher&.properties&.[]("lti_roster_sync_enabled")
      }

      login_type_name = I18n.t(login_type, scope: [:section, :type], default: login_type)
      if login_type == LOGIN_TYPE_LTI_V1
        issuer = lti_course.lti_integration.issuer
        login_type_name = Policies::Lti.issuer_name(issuer)
      end
      summarize_for_participant.merge(
        {
          createdAt: created_at,
          sectionInstructors: serialized_section_instructors,
          primaryInstructor: primary_instructor,
          linkToProgress: "#{base_url}#{id}/progress",
          courseVersionName: course_version_name,
          numberOfStudents: num_students,
          linkToStudents: manage_students_url,
          lesson_extras: lesson_extras,
          pairing_allowed: pairing_allowed,
          tts_autoplay_enabled: tts_autoplay_enabled,
          sharing_disabled: sharing_disabled?,
          login_type_name: login_type_name,
          participant_type: participant_type,
          course_display_name: course_display_name,
          course_offering_id: course_offering_id,
          course_version_id: unit_group ? unit_group&.course_version&.id : script&.get_course_version&.id,
          unit_id: unit_group ? script_id : nil,
          unitPosition: unit_group_unit&.position,
          course_id: course_id,
          script: {
            id: selected_unit&.id,
            name: selected_unit&.name,
            project_sharing: selected_unit&.project_sharing
          },
          studentCount: num_students,
          providerManaged: provider_managed?,
          hidden: hidden,
          students: include_students ? unique_students.map(&:summarize) : nil,
          restrict_section: restrict_section,
          is_assigned_csa: assigned_csa?,
          # this will be true when we are in emergency mode, for the scripts returned by ScriptConfig.hoc_scripts and ScriptConfig.csf_scripts
          post_milestone_disabled: !!script && !Gatekeeper.allows('postMilestone', where: {script_name: script.name}, default: true),
          code_review_expires_at: code_review_expires_at,
          sync_enabled: Policies::Lti.roster_sync_enabled?(teacher),
          # These CAP fields are deprecated, but the frontend API clients still expect them.
          # TODO: Remove these fields once the frontend is updated to no longer require them.
          at_risk_age_gated_date: nil,
          at_risk_age_gated_us_state: nil,
          avatar_color: avatar_color,
          avatar_emoji: avatar_emoji,
          demo_type: demo_type,
          assigned_ai_chat_tools_dependency: ai_chat_dependency,
          assigned_required_inaccessible_ai_models: required_inaccessible_ai_models?(ai_chat_dependency),
          ai_chat_access_level: ai_chat_access_level,
          ai_challenge_enabled: ai_challenge_enabled,
          lesson_tutor_available: lesson_tutor_available?,
        }
      )
    end
  end

  # A very abridged version of summarize that shows only information needed by participants.
  def summarize_for_participant
    ActiveRecord::Base.connected_to(role: :reading) do
      base_url = CDO.studio_url('/teacher_dashboard/sections/')

      title = ''
      link_to_assigned = base_url
      title_of_current_unit = ''
      link_to_current_unit = ''

      if unit_group
        title = unit_group.localized_title
        link_to_assigned = course_path(unit_group)
        if script_id
          title_of_current_unit = script.title_for_display
          link_to_current_unit = if Policies::Courses.modularity_enabled? && unit_group_unit
                                   course_unit_path(unit_group, unit_group_unit.position)
                                 else
                                   script_path(script)
                                 end
        end
      elsif script_id
        title = script.title_for_display
        link_to_assigned =
          if unit_group_unit && Policies::Courses.modularity_enabled?
            course_unit_path(unit_group_unit.unit_group, unit_group_unit.position)
          else
            script_path(script)
          end
      end

      {
        id: id,
        name: name,
        teacherName: teacher.name,
        assignedTitle: title,
        linkToAssigned: link_to_assigned,
        currentUnitTitle: title_of_current_unit,
        linkToCurrentUnit: link_to_current_unit,
        code: code,
        hidden: hidden,
        login_type: login_type,
        grades: grades,
        is_assigned_single_unit_course: unit_group&.single_unit_course?,
      }
    end
  end

  def manage_students_url
    CDO.studio_url("/teacher_dashboard/sections/#{id}/manage_students")
  end

  def provider_managed?
    login_type == LOGIN_TYPE_LTI_V1
  end

  def at_capacity?
    students.distinct(&:id).size >= @@section_capacity
  end

  def capacity
    @@section_capacity
  end

  def restricted?
    restrict_section
  end

  def will_be_over_capacity?(students_to_add)
    students.distinct(&:id).size + students_to_add > @@section_capacity
  end

  # Hide or unhide a lesson for this section
  def toggle_hidden_lesson(lesson, should_hide)
    hidden_lesson = SectionHiddenLesson.find_by(stage_id: lesson.id, section_id: id)
    if hidden_lesson && !should_hide
      hidden_lesson.delete
    elsif hidden_lesson.nil? && should_hide
      SectionHiddenLesson.create(stage_id: lesson.id, section_id: id)
    end
  end

  # Hide or unhide a stage for this section
  def toggle_hidden_stage(stage, should_hide)
    hidden_stage = SectionHiddenLesson.find_by(stage_id: stage.id, section_id: id)
    if hidden_stage && !should_hide
      hidden_stage.delete
    elsif hidden_stage.nil? && should_hide
      SectionHiddenLesson.create(stage_id: stage.id, section_id: id)
    end
  end

  # Hide or unhide a script for this section
  def toggle_hidden_script(script, should_hide)
    hidden_script = SectionHiddenScript.find_by(script_id: script.id, section_id: id)
    if hidden_script && !should_hide
      hidden_script.delete
    elsif hidden_script.nil? && should_hide
      SectionHiddenScript.create(script_id: script.id, section_id: id)
    end
  end

  # Returns the ids of all units which any participant in this section has ever
  # been assigned to or made progress on if the instructor of the section can
  # be an instructor for that unit
  def participant_unit_ids
    # This performs two queries, but could be optimized to perform only one by
    # doing additional joins.
    Unit.joins(:user_scripts).where(user_scripts: {user_id: students.pluck(:id)}).distinct.pluck(:id)
  end

  def code_review_enabled?
    return false if code_review_expires_at.nil?
    return code_review_expires_at > Time.now.utc
  end

  # Returns true if any student in the section has ever made progress on any unit
  # in any course whose progress the instructor of the section is allowed to see.
  def any_student_has_progress?
    units = Unit.joins(:user_scripts).where(user_scripts: {user_id: students.pluck(:id)})
    unit_groups = units.map(&:unit_groups).flatten.uniq
    unit_groups.any? {|unit_group| unit_group.course_progress_viewable?(user)}
  end

  def assigned_ai_chat_tools_dependency
    return SharedConstants::AI_CHAT_TOOLS_DEPENDENCY[:ESSENTIAL] if script&.requires_ai_chat_tools? || unit_group&.requires_ai_chat_tools?
    return SharedConstants::AI_CHAT_TOOLS_DEPENDENCY[:AVAILABLE] if script&.has_ai_chat_tools? || unit_group&.has_ai_chat_tools?
    SharedConstants::AI_CHAT_TOOLS_DEPENDENCY[:NONE]
  end

  # Whether this section's assigned unit or course has levels required
  # AI chat tools that are going to be blocked due to the teacher's region
  def required_inaccessible_ai_models?(dependency = assigned_ai_chat_tools_dependency)
    return false unless dependency == SharedConstants::AI_CHAT_TOOLS_DEPENDENCY[:ESSENTIAL]
    assigned = script || unit_group
    !!assigned&.requires_inaccessible_ai_models?(user)
  end

  def lesson_tutor_available?
    !!(script&.lesson_tutor_available? || unit_group&.lesson_tutor_available?)
  end

  # A section can be assigned a course (aka unit_group) without being assigned a script,
  # so we check both here.
  def assigned_csa?
    script&.csa? || [CSA, CSA_ALT, CSA_PILOT_FACILITATOR].include?(unit_group&.family_name)
  end

  def assigned_ai_chat?
    # Our older generative AI course had scripts that could be assigned individually.
    # As of May 2025, this is no longer possible.
    gen_ai_scripts = %w[
      exploring-gen-ai1-2024
      exploring-gen-ai2-2024
      foundations-gen-ai-2024
      customizing-llms-2024
      customizing-llms-latm-pilot
    ]

    csaif_scripts = %w[
      pswai-pilot-2024
    ]

    gen_ai_courses = %w[
      exploring-gen-ai-2024
      exploring-gen-ai-2025
      foundations-gen-ai-2025
      customizing-llms-2025
    ]

    csaif_courses = %w[
      computer-systems-and-devices-2024
      programming-fundamentals-2024
      programming-fundamentals-aitutor-2024
      networks-and-the-internet-2024
      problem-solving-with-ai-2024
      artificial-intelligence-foundations-2025
      computing-foundations-for-a-digital-age-2025
      idaho-digital-literacy-2025
      foundations-of-ai-programming-2025
      ai-and-the-systems-that-power-it-2025
      the-fabric-of-the-internet-and-ai-2025
      cybersecurity-and-global-impacts-2025
      insights-from-data-and-ai-2025
      problem-solving-with-ai-2025
    ]

    # In order to support an organizational event.
    other_courses = %w[
      codechella2025
    ]

    # Note that as of May 2025, script-specific assignment without course assignment
    # is not possible, so the first condition here is not necessary.
    if (gen_ai_scripts + csaif_scripts).include?(script&.name) ||
        (csaif_courses + gen_ai_courses + other_courses).include?(unit_group&.name)
      return true
    end

    # In case we overlook a course that should have access,
    # allow levelbuilders to dynamically allow access to AI Chat via DCDO.
    # Note that levelbuilders should specify UNIT slugs (eg, aif1-2025),
    # not COURSE slugs (eg, problem-solving-with-ai-2025)
    dcdo_scripts = DCDO.get('aichat_access_units', [])
    dcdo_scripts.flat_map do |name|
      Unit.find_by(name: name)&.unit_groups || []
    end.map(&:name).include?(unit_group&.name)
  end

  def reset_code_review_groups(new_groups)
    students_with_sharing_enabled = []
    ActiveRecord::Base.transaction do
      code_review_groups.destroy_all
      assigned_follower_ids = []
      new_groups.each do |group|
        # skip any unassigned members
        next if group[:unassigned]
        new_group = CodeReviewGroup.create!(name: group[:name], section_id: id)
        next unless group[:members]
        group[:members].each do |member|
          CodeReviewGroupMember.create!(follower_id: member[:follower_id], code_review_group_id: new_group.id)
          assigned_follower_ids << member[:follower_id]
        end
      end
      # Enable sharing for all students assigned to code review groups
      students_with_sharing_enabled = enable_sharing_for_followers(assigned_follower_ids)
    end
    students_with_sharing_enabled
  end

  # Enable sharing for students in code review groups
  # Students need sharing enabled to participate in code review
  # Returns array of student names who had sharing enabled
  def enable_sharing_for_followers(follower_ids)
    return [] if follower_ids.empty?

    # Get all students for the followers
    students_to_check = followers.where(id: follower_ids).includes(:student_user).map(&:student_user)

    # Filter to only those with sharing disabled, excluding demo students
    students_needing_sharing = students_to_check.
      reject {|s| Policies::DemoSections.demo_student?(s.id)}.
      select(&:sharing_disabled?)
    return [] if students_needing_sharing.empty?

    student_names = []
    students_needing_sharing.each do |student|
      student.update!(sharing_disabled: false)
      student_names << student.name
    end

    student_names
  end

  def update_code_review_expiration(enable_code_review)
    self.code_review_expires_at = enable_code_review ? Time.now.utc + 90.days : nil
  end

  # Adds an instructor to the section
  # If the instructor was previously deleted, restore the instructor
  # Make the instructor active if they had a different status
  # If the instructor did not previously exist, create the section instructor relationship
  # Returns true if successful
  def add_instructor(user)
    transaction do
      Follower.find_by(section: self, student_user: user)&.destroy
      si = SectionInstructor.with_deleted.find_or_initialize_by(instructor: user, section_id: id)
      si.restore if si.deleted?
      si.active!
    end

    true
  end

  # Removes an instructor
  # Note: Will not remove the primary instructor to prevent orphaned sections
  def remove_instructor(user)
    SectionInstructor.find_by(instructor: user, section_id: id)&.destroy unless self.user == user
  end

  def invite_instructor(email, current_user)
    instructor = User.find_by!(email: email, user_type: :teacher)
    raise ArgumentError.new('inviting self') if instructor == current_user

    deleted_section_instructor = validate_instructor(instructor)
    deleted_section_instructor&.really_destroy!

    SectionInstructor.create!(
      section: self,
      instructor: instructor,
      status: :invited,
      invited_by: current_user
    )
  end

  # Validates instructor can be added to the section, returns soft-deleted section instructor (if any)
  def validate_instructor(instructor)
    if section_instructors.count >= INSTRUCTOR_LIMIT
      raise ArgumentError.new('section full')
    end

    si = SectionInstructor.with_deleted.find_by(instructor: instructor, section: self)

    # Return the instructor for actual deletion if they were soft-deleted
    if si&.deleted_at.present?
      return si
    # Can't re-add someone who is already an instructor (or invited/declined)
    elsif si.present?
      raise ArgumentError.new('already invited')
    elsif students.exists?(email: instructor.email)
      raise ArgumentError.new('already a student')
    end
  end

  def lti?
    lti_section.present?
  end

  private def soft_delete_lti_section
    lti_section.destroy if lti_section
  end

  private def unused_random_code
    CodeGeneration.random_unique_code length: 6, model: Section
  end

  # Drops unicode characters not supported by utf8mb3 strings (most commonly emoji)
  # from the section name.
  # We make a best-effort to make the name usable without the removed characters.
  # We can remove this once our database has utf8mb4 support everywhere.
  private def strip_emoji_from_name
    # We don't want to fill in a default name if the caller intentionally tried to clear it.
    return if name.blank?

    # Drop emoji and other unsupported characters
    self.name = name&.strip_utf8mb4&.strip

    # If dropping emoji resulted in a blank name, use a default
    self.name = I18n.t('sections.default_name', default: 'Untitled Section') if name.blank?
  end

  private def unit_group_unit
    Queries::Courses.unit_group_unit(script, unit_group)
  end
end
