# == Schema Information
#
# Table name: stages
#
#  id                :integer          not null, primary key
#  name              :string(255)      not null
#  absolute_position :integer
#  script_id         :integer          not null
#  created_at        :datetime
#  updated_at        :datetime
#  lockable          :boolean          default(FALSE), not null
#  relative_position :integer          not null
#  properties        :text(65535)
#  lesson_group_id   :integer
#  key               :string(255)      not null
#  has_lesson_plan   :boolean          not null
#
# Indexes
#
#  index_stages_on_lesson_group_id_and_key  (lesson_group_id,key) UNIQUE
#  index_stages_on_script_id_and_key        (script_id,key) UNIQUE
#

require 'cdo/shared_constants'

# Ordered partitioning of script levels within a unit
# (Intended to replace most of the functionality in Game, due to the need for multiple app types within a single Lesson)
class Lesson < ApplicationRecord
  export_to_analytics

  data_classification(
    id: :public,
    name: :public,
    absolute_position: :public,
    script_id: :public,
    created_at: :public,
    updated_at: :public,
    lockable: :public,
    relative_position: :public,
    properties: :public,
    lesson_group_id: :public,
    key: :public,
    has_lesson_plan: :public,
  )

  include LevelsHelper
  include SharedConstants
  include Rails.application.routes.url_helpers
  include SerializedProperties

  belongs_to :script, class_name: 'Unit', inverse_of: :lessons, optional: true
  belongs_to :lesson_group, optional: true
  has_many :lesson_activities, -> {order(:position)}, dependent: :destroy
  has_many :activity_sections, through: :lesson_activities
  has_many :script_levels, -> {order(:chapter)}, foreign_key: 'stage_id', dependent: :destroy
  has_many :levels, through: :script_levels
  has_and_belongs_to_many :resources, join_table: :lessons_resources
  has_and_belongs_to_many :vocabularies, join_table: :lessons_vocabularies
  has_and_belongs_to_many :programming_expressions, join_table: :lessons_programming_expressions
  has_and_belongs_to_many :jit_pl_concepts, join_table: :jit_pl_concepts_lessons
  has_many :objectives, dependent: :destroy
  has_many :rubrics, dependent: :destroy

  # join tables needed for seeding logic
  has_many :lessons_resources
  has_many :lessons_vocabularies
  has_many :jit_pl_concepts_lessons
  has_many :lessons_programming_expressions

  has_one :plc_learning_module, class_name: 'Plc::LearningModule', inverse_of: :lesson, foreign_key: 'stage_id', dependent: :destroy
  has_and_belongs_to_many :standards, foreign_key: 'stage_id'
  has_many :lessons_standards, foreign_key: 'stage_id' # join table. we need this association for seeding logic

  # the dependent: :destroy clause is needed to ensure that the associated join
  # models are deleted when this lesson is deleted. in order for this to work,
  # the join model must have an :id column.
  has_many :lessons_opportunity_standards,  dependent: :destroy
  has_many :opportunity_standards, through: :lessons_opportunity_standards, source: :standard

  # A lesson has at most one rubric. Order by id so that, should duplicates
  # exist transiently (e.g. before the one-rubric-per-lesson cleanup runs),
  # this consistently returns the canonical (oldest) rubric — the one the
  # cleanup keeps and the one the levelbuilder gating links to.
  has_one :rubric, -> {order(:id)}, dependent: :destroy

  self.table_name = 'stages'

  serialized_attrs %w(
    overview
    student_overview
    unplugged
    creative_commons_license
    background
    assessment
    purpose
    preparation
    announcements
    assessment_opportunities
    generate_outline
    generate_slides_outline
    generate_project_channel_id
  )

  # A lesson has an absolute position and a relative position. The difference
  # between the two is that relative_position numbers the lessons in order in
  # two groups
  #
  # 1. lessons that are numbered on the unit overview page (lockable false OR
  # has_lesson_plan true)
  # 2. lessons that are not numbered on the unit overview page (lockable true
  # AND has_lesson_plan false)
  #
  # if we have two lessons without lesson plans that are lockable followed by a
  # lesson that is not lockable, the third lesson will have an
  # absolute_position of 3 but a relative_position of 1
  acts_as_list scope: :script, column: :absolute_position

  validates(
    :key, uniqueness: {scope: :script_id, case_sensitive: true, message: lambda do |object, _data|
      "lesson with key #{object.key.inspect} is already taken within unit #{object.script&.name.inspect}"
    end}
  )

  include CodespanOnlyMarkdownHelper

  MARKDOWN_FIELDS = %w(overview student_overview preparation assessment_opportunities purpose)

  def self.update_lessons_in_migrated_unit(unit, lesson_group, raw_lessons, counters)
    raw_lessons.map do |raw_lesson|
      lesson = fetch_lesson(raw_lesson, unit)

      lesson.assign_attributes(
        lesson_group: lesson_group,
        absolute_position: (counters.lesson_position += 1),
        relative_position: lesson.numbered_lesson? ? (counters.numbered_lesson_count += 1) : (counters.unnumbered_lesson_count += 1)
      )
      lesson.save! if lesson.changed?
      lesson
    end
  end

  def self.fetch_lesson(raw_lesson, unit)
    if raw_lesson[:id]
      return Lesson.find_by!(script: unit, id: raw_lesson[:id], key: raw_lesson[:key])
    end
    Lesson.prevent_blank_display_name(raw_lesson)
    Lesson.create!(
      key: raw_lesson[:key],
      script: unit,
      name: raw_lesson[:name],
      relative_position: 0,  # will be updated by the caller, but can't be nil
      has_lesson_plan: true
    )
  end

  def self.prevent_blank_display_name(raw_lesson)
    if raw_lesson[:name].blank?
      raise "Expect all lessons to have display names. The following lesson does not have a display name: #{raw_lesson[:key]}"
    end
  end

  def script
    return Unit.get_from_cache(script_id) if Unit.should_cache?
    super
  end

  def to_param
    relative_position.to_s
  end

  def get_script_level_by_id
    # if Scripts are cached, then we do in-memory filtering to avoid a database
    # hit. If Scripts are NOT cached, then we want to find by a query in order
    # to _minimize_ the database hit.
    if Unit.should_cache?
      script_levels = script.script_levels.select {|sl| sl.stage_id == id}
      return script_levels.first
    else
      return script.script_levels.find_by(stage_id: id)
    end
  end

  def unplugged_lesson?
    script_level = get_script_level_by_id
    return false if script_level.blank?
    script_level.oldest_active_level.unplugged?
  end

  def spelling_bee?
    script_level = get_script_level_by_id
    return false if script_level.blank?
    script_level.oldest_active_level.spelling_bee?
  end

  # We number lessons that either have lesson plans or are not lockable
  def numbered_lesson?
    !!has_lesson_plan || !lockable
  end

  def has_lesson_pdf?
    return false if script.csf? && ['2017', '2018'].include?(script.version_year)

    !!has_lesson_plan
  end

  # Returns a version of the named property which is fully ready for
  # user-facing rendering. Currently does localization and markdown
  # preprocessing, could in the future be expanded to do more.
  def render_property(property_name)
    raise "Rendering #{property_name} which is not in MARKDOWN_FIELDS" unless MARKDOWN_FIELDS.include?(property_name.to_s)
    result = get_localized_property(property_name)
    result = Services::MarkdownPreprocessor.process(result || '')
    return result
  end

  # If there is a script_level, build_script_level_path will provide the correct url,
  # even if it's a lockable lesson. Otherwise, we give the url to the student resources
  # page, and the lesson plan pdf as a backup.
  def start_url(unit_group_unit: nil)
    if script_levels.first
      url_from_path(build_script_level_path(script_levels.first, unit_group_unit: unit_group_unit), CDO.default_scheme)
    elsif script.include_student_lesson_plans && script.is_migrated
      student_path = script_lesson_student_path(script, self)
      if Policies::Courses.modularity_enabled? && unit_group_unit
        course = unit_group_unit.unit_group
        unit_position = unit_group_unit.position
        student_path = course_unit_lesson_student_path(course, unit_position, self)
      end
      url_from_path(student_path, CDO.default_scheme)
    elsif student_lesson_plan_pdf_url
      student_lesson_plan_pdf_url
    end
  end

  # A simple helper function to encapsulate creating a unique key, since this
  # model does not have a unique identifier field of its own.
  def get_localized_property(property_name)
    key = Services::GloballyUniqueIdentifiers.build_lesson_key(self)
    Services::I18n::CurriculumSyncUtils.get_localized_property(self, property_name, key)
  end

  def localized_title
    # The standard case for localized_title is something like "Lesson 1: Maze".
    # In the case of lockable lessons without lesson plans, we don't want to include the Lesson 1.
    # We also skip lesson numbering if it is explicitly disabled on the unit.
    return localized_name unless numbered_lesson? && !script.has_unnumbered_lessons

    if script.lessons.to_a.many?
      I18n.t('stage_number', number: relative_position) + ': ' + localized_name
    else # unit only has one lesson, use the unit name
      script.title_for_display
    end
  end

  def localized_name
    get_localized_property(:name) || ''
  end

  def localized_lesson_plan(unit_group_unit: nil)
    path = script_lesson_path(script, self)
    if Policies::Courses.modularity_enabled? && unit_group_unit
      path = course_unit_lesson_path(unit_group_unit.unit_group, unit_group_unit.position, self)
    end
    return path if script.is_migrated? && !script.use_legacy_lesson_plans?

    if script.curriculum_path?
      path = script.curriculum_path.gsub('{LESSON}', relative_position.to_s)

      if path.include? '{LOCALE}'
        CDO.curriculum_url I18n.locale, path.split('{LOCALE}/').last
      else
        path
      end
    end
  end

  def lesson_plan_html_url(unit_group_unit: nil)
    localized_lesson_plan(unit_group_unit: unit_group_unit) || "#{lesson_plan_base_url}/Teacher"
  end

  def lesson_feedback_url
    url = "https://studio.code.org/form/teacher_lesson_feedback?survey_data[script_name]=#{script.name}&survey_data[lesson_number]=#{relative_position}&survey_data[lesson_name]=#{CGI.escape(localized_name)}"
    url += if script.get_original_unit_group
             "&survey_data[course_name]=#{CGI.escape(script.get_original_unit_group.localized_title)}&survey_data[unit_name]=#{CGI.escape(script.localized_title)}&survey_data[unit_number]=#{script.unit_group_units&.first&.position}"
           else
             "&survey_data[course_name]=#{CGI.escape(script.localized_title)}"
           end
    url
  end

  def lesson_plan_pdf_url
    if script.is_migrated && has_lesson_plan
      Services::CurriculumPdfs.get_lesson_plan_url(self)
    else
      "#{lesson_plan_base_url}/Teacher.pdf"
    end
  end

  def student_lesson_plan_pdf_url
    if script.is_migrated && script.include_student_lesson_plans && has_lesson_plan
      Services::CurriculumPdfs.get_lesson_plan_url(self, student_facing: true)
    end
  end

  def lesson_plan_base_url
    CDO.code_org_url "/curriculum/#{script.name}/#{relative_position}"
  end

  def course_version_standards_url
    script.get_course_version&.all_standards_url
  end

  def summarize(include_bonus_levels = false, for_edit: false, unit_group_unit: nil)
    lesson_summary = Rails.cache.fetch("#{cache_key}/lesson_summary/#{I18n.locale}/#{include_bonus_levels}/#{unit_group_unit&.unit_group&.name}") do
      cached_levels = include_bonus_levels ? cached_script_levels : cached_script_levels.reject(&:bonus)

      description_student = get_localized_property('student_overview') || ''
      description_student = render_codespan_only_markdown(description_student) unless script.is_migrated?
      description_teacher = get_localized_property('overview') || ''
      description_teacher = render_codespan_only_markdown(description_teacher) unless script.is_migrated?

      lesson_data = {
        script_id: script.id,
        script_name: script.name,
        num_script_lessons: script.lessons.to_a.size,
        id: id,
        position: absolute_position,
        relative_position: relative_position,
        name: localized_name,
        key: key,
        assessment: !!assessment,
        title: localized_title,
        lesson_group_display_name: lesson_group&.localized_display_name,
        lockable: !!lockable,
        hasLessonPlan: has_lesson_plan,
        numberedLesson: numbered_lesson?,
        levels: cached_levels.map {|sl| sl.summarize(false, for_edit: for_edit, unit_group_unit: unit_group_unit)},
        description_student: description_student,
        description_teacher: description_teacher,
        unplugged: unplugged,
        lessonTutorPath: lesson_tutor_path,
        lessonEditPath: get_uncached_edit_path,
        lessonStartUrl: start_url(unit_group_unit: unit_group_unit),
        duration: total_lesson_duration,
        background: background,
        rubric: rubric,
      }
      # Use to_a here so that we get access to the cached script_levels.
      # Without it, script_levels.last goes back to the database.
      last_script_level = script_levels.to_a.last

      # The last level in a lesson might be a long assessment, so add extra information
      # related to that.  This might include information for additional pages if it
      # happens to be a multi-page long assessment.
      if last_script_level&.long_assessment?
        last_level_summary = lesson_data[:levels].last
        extra_levels = ScriptLevel.summarize_extra_puzzle_pages(last_level_summary)
        lesson_data[:levels] += extra_levels
        last_level_summary[:uid] = "#{last_level_summary[:ids].first}_0"
        last_level_summary[:url] << "/page/1"
        last_level_summary[:page_number] = 1
      end

      if has_lesson_plan
        # only collect lesson feedback on the most recent stable english version of the course
        lesson_data[:lesson_feedback_url] = lesson_feedback_url if script.get_course_version&.recommended?
        lesson_data[:lesson_plan_html_url] = lesson_plan_html_url(unit_group_unit: unit_group_unit)
        lesson_data[:lesson_plan_pdf_url] = lesson_plan_pdf_url
        if script.include_student_lesson_plans && script.is_migrated
          student_lesson_plan_path = script_lesson_student_path(script, self)
          if Policies::Courses.modularity_enabled? && unit_group_unit
            course = unit_group_unit.unit_group
            unit_position = unit_group_unit.position
            student_lesson_plan_path = course_unit_lesson_student_path(course, unit_position, self)
          end
          lesson_data[:student_lesson_plan_html_url] = student_lesson_plan_path
        end
      end

      if script.hoc_or_hoai?
        lesson_data[:finishLink] = script.hoc_finish_url
        lesson_data[:finishText] = I18n.t('nav.header.finished_hoc')
      end

      lesson_data[:lesson_extras_level_url] = script_lesson_extras_url(script.name, lesson_position: relative_position) unless unplugged_lesson?
      if Policies::Courses.modularity_enabled? && unit_group_unit && !unplugged_lesson?
        course = unit_group_unit.unit_group
        unit_position = unit_group_unit.position
        lesson_data[:lesson_extras_level_url] = course_unit_lesson_extras_url(course, unit_position, relative_position)
      end

      lesson_data
    end
    lesson_summary.freeze
  end

  def get_uncached_edit_path
    # for hoc scripts, everything under /s/[script-name]/lessons/* is cached,
    # and user-identifying cookies are stripped. this means we can't tell if
    # a user trying to edit a lesson plan via /s/[script-name]/lessons/1/edit
    # has sufficient permissions or not. therefore, use a different path
    # when editing lesson plans in hoc scripts.
    has_lesson_plan && ScriptConfig.hoc_scripts.exclude?(script.name) ?
      script_lesson_edit_path(script, self) :
      edit_lesson_path(id: id)
  end

  def get_uncached_show_path
    # use a custom path for viewing hoc lesson plans on levelbuilder, so that
    # levelbuilders can see the gray "extra links" box with a link to edit
    # the lesson. this also sidesteps some weird problems where visiting a
    # a path like levelbuilder-studio.code.org/s/dance/lessons/1 messes up
    # the user's login session and requires them to reauthenticate before
    # accessing other pages which require levelbuilder credentials.
    ScriptConfig.hoc_scripts.include?(script.name) ? lesson_path(id: id) : script_lesson_path(script, self)
  end

  def total_lesson_duration
    lesson_activities.map(&:summarize).sum {|activity| activity[:duration] || 0}
  end

  # The lesson tutor deep dive is available only for lessons with a lesson plan
  # (assessments/surveys are excluded) in a unit that offers it.
  def lesson_tutor_available?
    has_lesson_plan && !!script&.lesson_tutor_available?
  end

  # Path to the lesson's tutor deep dive space, or nil if it is unavailable.
  def lesson_tutor_path
    lesson_tutor_available? ? "#{get_uncached_show_path}/tutor" : nil
  end

  def summarize_for_tutor_gallery(user, unit_group)
    units = unit_group ? unit_group.default_units : [script]
    sections = (user.sections_instructed + user.sections_as_student).uniq

    {
      currentUnitId: script.id,
      is_teacher: user.sections_instructed.any?,
      units: units.map.with_index(1) do |unit, position|
        {id: unit.id, name: unit.localized_title, position: position, link: unit.link}
      end,
      sections: sections.map {|section| {id: section.id, name: section.name}},
    }
  end

  def summarize_for_calendar(unit_group_unit: nil)
    url = script_lesson_path(script, self)
    if Policies::Courses.modularity_enabled? && unit_group_unit
      course = unit_group_unit.unit_group
      unit_position = unit_group_unit.position
      url = course_unit_lesson_path(course, unit_position, self)
    end
    {
      id: id,
      lessonNumber: relative_position,
      title: localized_title,
      duration: total_lesson_duration,
      assessment: !!assessment,
      unplugged: unplugged,
      url: url,
    }
  end

  # Provides data about this lesson needed by the edit page for unmigrated units.
  def summarize_for_unit_edit
    summary = summarize(true, for_edit: true).dup
    # Do not let unit name override lesson name when there is only one lesson
    summary[:name] = name
    summary[:lesson_group_display_name] = lesson_group&.display_name
    summary.freeze
  end

  def summarize_for_migrated_unit_edit
    {
      id: id,
      name: name,
      key: key,
      assessment: !!assessment,
      lockable: !!lockable,
      hasLessonPlan: has_lesson_plan,
      unplugged: unplugged,
      lessonEditPath: get_uncached_edit_path
    }
  end

  # Compact payload for the unit /generate page. Each lesson card needs
  # its identity, current outline prompt (so the user can edit or skip
  # regeneration), and direct links to the per-lesson /edit and /generate
  # pages so the generated set can be opened straight after creation.
  def summarize_for_unit_generate
    {
      id: id,
      name: name,
      key: key,
      generateOutline: generate_outline,
      lessonEditPath: get_uncached_edit_path,
      lessonGeneratePath: lesson_generate_path,
    }
  end

  def lesson_generate_path
    get_uncached_edit_path&.sub(%r{/edit\z}, '/generate')
  end

  # Provides all the editable data related to this lesson and its activities for
  # display on the lesson edit page, excluding any lesson attributes which can
  # be edited on the unit edit page (e.g. name and key).
  #
  # The only non-editable data included are the ids of activities and activity
  # sections, which are needed to identify those objects but cannot themselves
  # be edited.
  #
  # Key names are converted to camelCase here so they can easily be consumed by
  # the client.
  def summarize_for_lesson_edit
    lesson_standards = standards.sort_by {|s| [s.framework.name, s.shortcode]}
    {
      id: id,
      name: name,
      overview: overview,
      studentOverview: student_overview,
      assessmentOpportunities: assessment_opportunities,
      assessment: assessment,
      unplugged: unplugged,
      lockable: lockable,
      hasLessonPlan: has_lesson_plan,
      creativeCommonsLicense: creative_commons_license,
      background: background,
      purpose: purpose,
      preparation: preparation,
      announcements: announcements,
      activities: lesson_activities.map(&:summarize_for_lesson_edit),
      resources: resources.map(&:summarize_for_lesson_edit),
      vocabularies: vocabularies.sort_by(&:word).map(&:summarize_for_lesson_edit),
      programmingExpressions: programming_expressions.sort_by {|pe| pe.syntax || ''}.map(&:summarize_for_lesson_edit),
      objectives: objectives.sort_by(&:description).map(&:summarize_for_edit),
      tutorVideos: JSONVideo.joins(:objectives).where(objectives: {lesson_id: id}).distinct.map {|v| v.summarize_for_lesson_edit(self)},
      tutorPracticeProblems: PracticeProblem.joins(:objectives).where(objectives: {lesson_id: id}).distinct.map {|p| p.summarize_for_lesson_edit(self)},
      tutorChallenges: Challenge.where(lesson_id: id).map(&:summarize_for_lesson_edit),
      standards: lesson_standards.map(&:summarize_for_lesson_edit),
      frameworks: Framework.all.map(&:summarize_for_lesson_edit),
      opportunityStandards: opportunity_standards.map(&:summarize_for_lesson_edit),
      jitPlConcepts: jit_pl_concepts.map {|c| {id: c.id, name: c.name, display_name: c.display_name}},
      allJitPlConcepts: JitPlConcept.order(:name).map {|c| {id: c.id, name: c.name, display_name: c.display_name}},
      lessonPath: get_uncached_show_path,
      rubric: rubric,
      generateOutline: generate_outline,
      generateProjectChannelId: generate_project_channel_id,
      unitName: script&.localized_title,
      unitOutline: script&.generate_outline,
      unitDraftingRules: script&.generate_drafting_rules,
      unitAuthoringRules: script&.generate_authoring_rules,
    }
  end

  # A lesson can own a deck of intro slides (panels-app panels played
  # to students before the lesson begins). The actual on-disk JSON
  # file and its read/write operations live in the Slides class so the
  # slides feature isn't bound to Lesson — units, courses, or levels
  # could grow their own decks the same way.
  def slides
    Slides.new(
      owner_kind: :lesson,
      owner_id: id,
      path_segments: [
        script&.name.presence || "unit-#{script_id || 'orphan'}",
        key.presence || "lesson-#{id}",
      ]
    )
  end

  # Compact payload for the /slides/generate page. Includes the saved
  # outline prompt (generate_slides_outline) and the persisted slides JSON
  # so the page can restore both on reload. Keeps the AI's lesson-context
  # gathering as a separate client-side fetch (loadLessonLevelProperties),
  # since that data is already exposed for the per-level /generate page.
  def summarize_for_slides_generate
    {
      id: id,
      name: name,
      generateSlidesOutline: generate_slides_outline,
      slides: slides.read['slides'] || [],
      slidesFilePath: slides.relative_path,
      generateOutline: generate_outline,
      unitName: script&.localized_title,
      unitOutline: script&.generate_outline,
    }
  end

  def summarize_for_lesson_show(user, can_view_teacher_markdown, unit_group_unit: nil)
    {
      id: id,
      unit: script.summarize_for_lesson_show(unit_group_unit: unit_group_unit),
      position: relative_position,
      lockable: lockable,
      key: key,
      duration: total_lesson_duration,
      displayName: localized_name,
      overview: render_property(:overview),
      announcements: announcements,
      purpose: render_property(:purpose),
      preparation: render_property(:preparation),
      activities: lesson_activities.map {|la| la.summarize_for_lesson_show(can_view_teacher_markdown, user, unit_group_unit: unit_group_unit)},
      resources: resources_for_lesson_plan(user&.verified_instructor?),
      vocabularies: vocabularies.sort_by(&:word).map(&:summarize_for_lesson_show),
      programmingExpressions: programming_expressions.sort_by {|pe| pe.syntax || ''}.map(&:summarize_for_lesson_show),
      objectives: objectives.sort_by(&:description).map(&:summarize_for_lesson_show),
      standards: standards.map(&:summarize_for_lesson_show),
      opportunityStandards: opportunity_standards.map(&:summarize_for_lesson_show),
      is_instructor: script.can_be_instructor?(user),
      assessmentOpportunities: render_property(:assessment_opportunities),
      lessonPlanPdfUrl: lesson_plan_pdf_url,
      courseVersionStandardsUrl: course_version_standards_url,
      isVerifiedInstructor: user&.verified_instructor?,
      hasVerifiedResources: lockable || lesson_plan_has_verified_resources,
      scriptResourcesPdfUrl: script.get_unit_resources_pdf_url,
      title: localized_title,
    }
  end

  def summarize_for_rollup(user, unit_group_unit: nil)
    link_path = script_lesson_path(script, self)
    if Policies::Courses.modularity_enabled? && unit_group_unit
      link_path = course_unit_lesson_path(unit_group_unit.unit_group, unit_group_unit.position, self)
    end
    {
      key: key,
      position: relative_position,
      displayName: localized_name,
      preparation: render_property(:preparation),
      resources: resources_for_lesson_plan(user&.verified_instructor?),
      vocabularies: vocabularies.sort_by(&:word).map(&:summarize_for_lesson_show),
      programmingExpressions: programming_expressions.sort_by {|pe| pe.syntax || ''}.map(&:summarize_for_lesson_show),
      objectives: objectives.sort_by(&:description).map(&:summarize_for_lesson_show),
      standards: standards.map(&:summarize_for_lesson_show),
      link: link_path,
      title: localized_title,
    }
  end

  def summarize_for_lesson_materials(user, unit_group_unit: nil)
    standards_url = standards_script_path(script)
    vocabulary_url = vocab_script_path(script)
    if Policies::Courses.modularity_enabled? && unit_group_unit
      course = unit_group_unit.unit_group
      unit_position = unit_group_unit.position
      standards_url = standards_course_unit_path(course, unit_position)
      vocabulary_url = vocab_course_unit_path(course, unit_position)
    end
    {
      id: id,
      unit: script.summarize_for_lesson_show(unit_group_unit: unit_group_unit),
      position: relative_position,
      key: key,
      name: localized_name,
      resources: resources_for_lesson_plan(user&.verified_instructor?),
      lessonPlanPdfUrl: lesson_plan_pdf_url,
      lessonPlanHtmlUrl: lesson_plan_html_url(unit_group_unit: unit_group_unit),
      scriptResourcesPdfUrl: script.get_unit_resources_pdf_url,
      standardsUrl: standards_url,
      vocabularyUrl: vocabulary_url,
      hasLessonPlan: has_lesson_plan,
      isLockable: lockable?,
    }
  end

  def summarize_for_student_lesson_plan(unit_group_unit: nil)
    all_resources = resources_for_lesson_plan(false)
    {
      id: id,
      unit: script.summarize_for_lesson_show(true, unit_group_unit: unit_group_unit),
      position: relative_position,
      key: key,
      displayName: localized_name,
      overview: get_localized_property(:student_overview) || '',
      announcements: (announcements || []).select {|announcement| announcement['visibility'] != "Teacher-only"},
      resources: (all_resources['Student'] || []).concat(all_resources['All'] || []),
      vocabularies: vocabularies.sort_by(&:word).map(&:summarize_for_lesson_show),
      programmingExpressions: programming_expressions.sort_by {|pe| pe.syntax || ''}.map(&:summarize_for_lesson_show),
      studentLessonPlanPdfUrl: student_lesson_plan_pdf_url,
      title: localized_title,
    }
  end

  def summarize_for_lesson_dropdown(is_student = false, unit_group_unit: nil)
    link_path = is_student ? script_lesson_student_path(script, self) : script_lesson_path(script, self)
    if Policies::Courses.modularity_enabled? && unit_group_unit
      course = unit_group_unit.unit_group
      unit_position = unit_group_unit.position
      link_path = if is_student
                    course_unit_lesson_student_path(course, unit_position, self)
                  else
                    course_unit_lesson_path(course, unit_position, self)
                  end
    end
    {
      id: id,
      key: key,
      displayName: localized_name,
      link: link_path,
      position: relative_position
    }
  end

  def summarize_for_rubric_edit
    level_summary = levels.map do |level|
      if level.type == 'BubbleChoice'
        level.attributes.symbolize_keys.merge(
          sublevels: level.sublevels.map do |sublevel|
            {
              id: sublevel.id,
              name: sublevel.name,
              type: sublevel.type,
            }
          end,
          isSubmittable: level.sublevels.any? {|sublevel| sublevel.properties['submittable'] == 'true'}
        )
      else
        level.attributes.symbolize_keys.merge(
          isSubmittable: level.properties['submittable'] == 'true'
        )
      end
    end
    {
      id: id,
      unitName: script.title_for_display,
      lessonNumber: relative_position,
      lessonName: name,
      levels: level_summary,
    }
  end

  # Provides a JSON summary of a particular lesson, that is consumed by tools used to
  # build lesson plans (Curriculum Builder)
  def summary_for_lesson_plans(unit_group_unit: nil)
    {
      # TODO: should be renamed after we combine CurriculumBuilder into LevelBuilder, if we still need this.
      stageName: localized_name,
      lockable: lockable?,
      levels: script_levels.map do |script_level|
        level = script_level.level
        level_json = {
          id: script_level.id,
          position: script_level.position,
          named_level: script_level.named_level?,
          bonus_level: !!script_level.bonus,
          assessment: script_level.assessment,
          progression: script_level.progression,
          path: script_level.path(unit_group_unit: unit_group_unit),
        }

        level_json.merge!(level.summary_for_lesson_plans(unit_group_unit: unit_group_unit))

        level_json
      end
    }
  end

  def summarize_for_special_level_types
    {
      name: name,
      rubric_id: rubric&.id,
      script_name: script&.name,
      id: id
    }
  end

  def summarize_for_lab2_properties(current_user = nil, unit_group_unit: nil)
    properties = {}
    script_levels.each do |script_level|
      level = script_level.level
      # Skip non-lab2 level types whose game has no app.
      next unless level.game&.app
      properties[level.id] = level.summarize_for_lab2_properties(script, script_level, current_user, unit_group_unit: unit_group_unit)
      next unless level.is_a?(BubbleChoice)
      level.sublevels.each do |sublevel|
        next unless sublevel.game&.app
        properties[sublevel.id] = sublevel.summarize_for_lab2_properties(script, script_level, current_user, unit_group_unit: unit_group_unit)
      end
    end
    properties
  end

  # For a given set of students, determine when the given lesson is locked for
  # each student.
  # A lockable lesson ends in its assessment, a LevelGroup or exam Quiz, which
  # holds each student's lock state. Every level in the lesson is locked while
  # that state is locked.
  def lockable_state(students)
    return unless lockable?

    script_level = script_levels.last
    unless script_level.assessment?
      raise 'Expect lockable lessons to have an assessment as their last level'
    end
    return students.map do |student|
      user_level = student.last_attempt_for_any script_level.levels, script_id: script.id
      # user_level_data is provided so that we can get back to our user_level
      # when updating. in some cases we don't yet have a user_level, and need
      # to provide enough data to create one

      # if we don't have a user level, consider ourselves locked
      locked = user_level.nil? || user_level.show_as_locked?(self)
      # if we don't have a user level, we can't be readonly
      readonly = user_level.present? && user_level.show_as_readonly?(self)
      {
        user_level_data: {
          user_id: student.id,
          level_id: user_level.try(:level).try(:id) || script_level.oldest_active_level.id,
          script_id: script_level.script.id
        },
        name: student.name,
        locked: locked,
        readonly_answers: readonly,
        is_demo_student: Policies::DemoSections.demo_student?(student.id)
      }
    end
  end

  # Ensures we get the cached ScriptLevels if they are being cached, vs hitting the db.
  def cached_script_levels
    return script_levels unless Unit.should_cache?

    script_levels.map {|sl| Unit.cache_find_script_level(sl.id)}
  end

  def last_progression_script_level
    script_levels.reverse.find(&:valid_progression_level?)
  end

  def next_level_for_lesson_extras(user)
    last_script_level = script_levels.last
    level_to_follow =
      if last_script_level
        last_script_level.next_level
      else
        # Published units contain lessons that have a lesson plan but no levels.
        # Such a lesson has nothing in the unit's flat script level list to walk
        # forward from, so start from the next lesson that does have levels.
        first_script_level_of_next_lesson_with_levels
      end
    level_to_follow = level_to_follow.next_level while level_to_follow.try(:locked_or_hidden?, user)
    level_to_follow
  end

  def next_level_path_for_lesson_extras(user, unit_group_unit: nil)
    if script.show_unit_overview_between_lessons?
      unit_overview_path = script_path(script)
      if Policies::Courses.modularity_enabled? && unit_group_unit
        unit_overview_path = course_unit_path(unit_group_unit.unit_group, unit_group_unit.position)
      end
      return unit_overview_path
    end
    next_level = next_level_for_lesson_extras(user)
    if next_level
      build_script_level_path(next_level, unit_group_unit: unit_group_unit)
    else
      script_completion_redirect(user, script, unit_group_unit: unit_group_unit)
    end
  end

  def next_level_number_for_lesson_extras(user)
    next_level = next_level_for_lesson_extras(user)
    next_level&.lesson&.relative_position
  end

  # Updates this lesson's lesson_activities to match the activities represented
  # by the provided data, preserving existing objects in cases where ids match.
  # @param activities [Array<Hash>] - Array of hashes representing
  #   LessonActivity objects.
  def update_activities(activities)
    return unless activities
    # use assignment to delete any missing activities.
    self.lesson_activities = activities.map do |activity|
      lesson_activity = fetch_activity(activity)
      lesson_activity.update!(
        position: activity['position'],
        name: activity['name'],
        duration: activity['duration']
      )

      lesson_activity.update_activity_sections(activity['activitySections'])
      lesson_activity
    end

    # It's too messy to keep track of all 3 position values for units during
    # this update, so just set activity_section_position as the source of truth
    # and then fix chapter and position values after.
    script.fix_script_level_positions
    # Reload the lesson to make sure the positions information we have is all up
    # to date
    reload
  end

  # @param [Hash<Integer, Array<Integer>>] previous_level_ids_by_script_level_id - level ids of each
  #   script level before update_activities, used to follow a level that moved to another activity
  #   section, since the move recreates its script level under a new id.
  def update_objectives(objectives, previous_level_ids_by_script_level_id = {})
    return unless objectives

    script_level_id_by_level_ids = script_levels.includes(:levels).to_h {|sl| [sl.level_ids.sort, sl.id]}
    current_script_level_ids = script_level_id_by_level_ids.values.to_set
    resolve_script_level_id = lambda do |id|
      next id if current_script_level_ids.include?(id)
      script_level_id_by_level_ids[previous_level_ids_by_script_level_id[id]&.sort]
    end

    self.objectives = objectives.filter_map do |objective|
      next nil if objective['description'].blank?
      persisted_objective = objective['id'].blank? ? Objective.new(key: SecureRandom.uuid) : Objective.find(objective['id'])
      persisted_objective.description = objective['description']
      if objective.key?('scriptLevelIds')
        persisted_objective.script_level_ids = objective['scriptLevelIds'].filter_map do |id|
          resolve_script_level_id.call(Integer(id, exception: false))
        end.uniq
      end
      persisted_objective.save!
      persisted_objective
    end
  end

  # Used for seeding from JSON. Returns the full set of information needed to
  # uniquely identify this object as well as any other objects it belongs to.
  # If the attributes of this object alone aren't sufficient, and associated objects are needed, then data from
  # the seeding_keys of those objects should be included as well.
  # Ideally should correspond to a unique index for this model's table.
  # See comments on ScriptSeed.seed_from_hash for more context.
  #
  # @param [ScriptSeed::SeedContext] seed_context - contains preloaded data to use when looking up associated objects
  # @return [Hash<String, String] all information needed to uniquely identify this object across environments.
  def seeding_key(seed_context)
    my_key = {'lesson.key': key}
    my_lesson_group = seed_context.lesson_groups.select {|lg| lg.id == lesson_group_id}.first
    raise "No LessonGroup found for #{self.class}: #{my_key}, LessonGroup ID: #{lesson_group_id}" unless my_lesson_group
    lesson_group_seeding_key = my_lesson_group.seeding_key(seed_context)
    my_key.merge!(lesson_group_seeding_key) {|key, _, _| raise "Duplicate key when generating seeding_key: #{key}"}
    my_key.stringify_keys
  end

  # Finds all other lessons which match the following criteria:
  # 1. the other lesson is in the same course offering as this lesson. Or, if
  # this lesson is in a CSF course offering, the other lesson may also be in
  # any other CSF course offering.
  # 2. same lesson key (untranslated lesson name)
  # The results are sorted first by version year and then by unit name.
  #
  # This method is intended only to be used in levelbuilder mode, when script
  # caching is disabled.
  #
  # The purpose of this method is to help curriculum writers find lessons
  # related to the one they are currently editing in which they might want to
  # make similar edits. The heuristic used by this method is that the lesson key
  # will not change when a unit is deep-copied into a new version year, or
  # when a lesson is shared across CSF courses within the same version year. If
  # this heuristic proves to be inadequate, we could consider adding an explicit
  # link between related lessons.
  #
  # @return [Array<Lesson>]
  def related_lessons
    return related_csf_lessons if script&.curriculum_umbrella == 'CSF'

    course_offering = script&.get_course_version&.course_offering
    return [] unless course_offering
    # all units in this course offering, including this lesson's unit
    related_units = course_offering.course_versions.map(&:units).flatten

    # to minimize the query count, make the initial query load any associations
    # that may be used in the sort block below.
    load_params = {
      script: [
        {
          unit_group_units: {
            unit_group: :course_version
          }
        }
      ]
    }
    lessons = Lesson.eager_load(load_params).
      where(script: related_units).
      where(key: key).to_a

    # we cannot do the sort in the SQL query, because we don't know which
    # association get_course_version will use to find the course version.
    lessons.sort_by! do |lesson|
      version_year = lesson.script.get_course_version.version_year
      [version_year, lesson.script.name]
    end
    lessons - [self]
  end

  def related_csf_lessons
    # because curriculum umbrella is stored on the Unit model, take a big
    # shortcut and look only at curriculum umbrella, ignoring course version
    # and course offering. In the future, when curriulum_umbrella moves to
    # CourseOffering, this implementation will need to change to be more like
    # related_lessons.
    lessons = Lesson.eager_load(:script).
      where("scripts.properties -> '$.curriculum_umbrella' = ?", script.curriculum_umbrella).
      where(key: key).
      # This SQL string is not at risk for injection vulnerabilites because
      # it's not actually using any user-provided values, just
      # levelbuilder-defined ones, so it's safe to wrap in Arel.sql
      order(Arel.sql("scripts.properties -> '$.version_year'"), 'scripts.name')
    lessons - [self]
  end

  # @return [Array<Hash>]
  def summarize_related_lessons
    related_lessons.map do |lesson|
      {
        unitTitle: lesson.script.localized_title,
        versionYear: lesson.script.get_course_version&.version_year,
        lockable: lesson.lockable,
        relativePosition: lesson.relative_position,
        id: lesson.id,
        editUrl: edit_lesson_path(id: lesson.id)
      }
    end
  end

  def resources_for_lesson_plan(verified_teacher)
    # Filter out resources marked as `embed_only` (i.e. not user-facing)
    grouped_resources = resources.filter(&:show_in_resource_ui?).sort_by(&:name).map(&:summarize_for_lesson_plan).group_by {|r| r[:audience]}
    if verified_teacher && grouped_resources.key?('Verified Teacher')
      grouped_resources['Teacher'] ||= []
      grouped_resources['Teacher'] += grouped_resources['Verified Teacher']
    end
    grouped_resources.delete('Verified Teacher')
    grouped_resources
  end

  def lesson_plan_has_verified_resources
    resources.any? {|r| r.audience == 'Verified Teacher'}
  end

  # Makes a copy of the lesson and adds it to the end last lesson group
  # in destination_unit. It does not clone levels.
  # Both destination_unit and the unit this lesson is in must:
  # - be migrated
  # - be in a course version
  # - be in course versions from the same version year
  def copy_to_unit(destination_unit, new_level_suffix = nil)
    return if script == destination_unit
    raise 'Both lesson and unit must be migrated' unless script.is_migrated? && destination_unit.is_migrated?
    raise 'Destination unit and lesson must be in a course version' if destination_unit.get_course_version.nil? && !destination_unit.old_professional_learning_course?

    if !destination_unit.old_professional_learning_course? && script.old_professional_learning_course?
      raise 'Deeper learning lesson must be copied to deeper learning courses.'
    end

    copied_lesson = dup
    # scripts/en.yml cannot handle the '.' character in key names
    copied_lesson.key = copied_lesson.name.delete('.')
    copied_lesson.script_id = destination_unit.id

    destination_lesson_group = destination_unit.lesson_groups.last
    unless destination_lesson_group
      destination_lesson_group = LessonGroup.create!(script: destination_unit, position: 1, user_facing: false, key: 'new-lesson-group')
      Unit.merge_and_write_i18n(destination_lesson_group.i18n_hash, destination_unit.name)
    end
    copied_lesson.lesson_group_id = destination_lesson_group.id

    copied_lesson.absolute_position = destination_unit.lessons.count + 1
    copied_lesson.relative_position =
      destination_unit.lessons.count {|l| copied_lesson.numbered_lesson? == l.numbered_lesson?} + 1

    copied_lesson.save!

    unless destination_unit.old_professional_learning_course?
      # Copy objects that require course version, i.e. resources and vocab
      course_version = destination_unit.get_course_version

      copied_resource_map = {}
      copied_lesson.resources = resources.map do |original_resource|
        copied_resource = original_resource.copy_to_course_version(course_version)
        copied_resource_map[original_resource.key] = copied_resource
        copied_resource
      end.uniq

      copied_vocab_map = {}
      copied_lesson.vocabularies = vocabularies.map do |original_vocab|
        copied_vocab = original_vocab.copy_to_course_version(course_version)
        copied_vocab_map[original_vocab.key] = copied_vocab
        copied_vocab
      end.uniq

      update_resource_link_on_clone = proc do |resource|
        new_resource = copied_resource_map[resource.key] || resource.copy_to_course_version(course_version)
        "[r #{new_resource ? Services::GloballyUniqueIdentifiers.build_resource_key(new_resource) : Services::GloballyUniqueIdentifiers.build_resource_key(resource)}]"
      end

      update_vocab_definition_on_clone = proc do |vocab|
        new_vocab = copied_vocab_map[vocab.key] || vocab.copy_to_course_version(course_version)
        "[v #{new_vocab ? Services::GloballyUniqueIdentifiers.build_vocab_key(new_vocab) : Services::GloballyUniqueIdentifiers.build_vocab_key(vocab)}]"
      end

      MARKDOWN_FIELDS.each do |field|
        next unless copied_lesson.try(field)
        Services::MarkdownPreprocessor.sub_resource_links!(copied_lesson.try(field), update_resource_link_on_clone)
        Services::MarkdownPreprocessor.sub_vocab_definitions!(copied_lesson.try(field), update_vocab_definition_on_clone)
      end
    end

    copied_lesson.save! if copied_lesson.changed?

    copied_level_by_original_id = {}

    # Copy lesson activities, activity sections, and script levels
    copied_script_level_ids_by_original_id = {}
    copied_lesson.lesson_activities = lesson_activities.map do |original_lesson_activity|
      copied_lesson_activity = original_lesson_activity.dup
      copied_lesson_activity.key = SecureRandom.uuid
      copied_lesson_activity.lesson_id = copied_lesson.id
      copied_lesson_activity.save!
      copied_lesson_activity.activity_sections = original_lesson_activity.activity_sections.map do |original_activity_section|
        copied_activity_section = original_activity_section.dup
        copied_activity_section.key = SecureRandom.uuid
        copied_activity_section.lesson_activity_id = copied_lesson_activity.id

        unless destination_unit.old_professional_learning_course?
          if copied_activity_section.description
            Services::MarkdownPreprocessor.sub_resource_links!(copied_activity_section.description, update_resource_link_on_clone)
            Services::MarkdownPreprocessor.sub_vocab_definitions!(copied_activity_section.description, update_vocab_definition_on_clone)
          end

          if copied_activity_section.tips.present?
            copied_activity_section.tips.each do |tip|
              next unless tip && tip['markdown']
              Services::MarkdownPreprocessor.sub_resource_links!(tip['markdown'], update_resource_link_on_clone)
              Services::MarkdownPreprocessor.sub_vocab_definitions!(tip['markdown'], update_vocab_definition_on_clone)
            end
          end
        end

        copied_activity_section.save!
        sl_data = original_activity_section.script_levels.map.with_index(1) do |original_script_level, pos|
          # Only include active level and discard variants
          original_active_level = original_script_level.oldest_active_level
          copied_level = new_level_suffix.blank? ? original_active_level : original_active_level.clone_with_suffix(new_level_suffix)
          copied_level_by_original_id[original_active_level.id] = copied_level
          {
            "activitySectionPosition" => pos,
            "assessment" => original_script_level.assessment,
            "bonus" => original_script_level.bonus,
            "challenge" => original_script_level.challenge,
            "levels" => [copied_level]
          }
        end
        if sl_data.present?
          copied_script_levels = copied_activity_section.update_script_levels(sl_data)
          original_activity_section.script_levels.zip(copied_script_levels) do |original_script_level, copied_script_level|
            copied_script_level_ids_by_original_id[original_script_level.id] = copied_script_level.id
          end
        end
        copied_activity_section
      end
      copied_lesson_activity
    end

    if rubric
      copied_rubric_level = copied_level_by_original_id[rubric.level_id]
      raise "Could not find copied level for rubric level #{rubric.level.name.inspect}" unless copied_rubric_level

      copied_rubric = rubric.dup
      copied_rubric.lesson = copied_lesson
      copied_rubric.level = copied_rubric_level
      copied_rubric.save!

      rubric.learning_goals.each do |original_learning_goal|
        copied_learning_goal = original_learning_goal.dup
        copied_learning_goal.rubric = copied_rubric
        copied_learning_goal.save!

        original_learning_goal.learning_goal_evidence_levels.each do |original_evidence_level|
          copied_evidence_level = original_evidence_level.dup
          copied_evidence_level.learning_goal = copied_learning_goal
          copied_evidence_level.save!
        end
      end
    end

    # Copy objectives
    copied_lesson.objectives = objectives.map do |original_objective|
      copied_objective = original_objective.dup
      copied_objective.key = SecureRandom.uuid
      copied_objective.script_level_ids = copied_script_level_ids_by_original_id.values_at(*original_objective.script_level_ids).compact
      copied_objective
    end

    # Copy programming expressions and standards associations
    copied_lesson.programming_expressions = programming_expressions
    copied_lesson.standards = standards
    copied_lesson.opportunity_standards = opportunity_standards

    destination_unit.fix_script_level_positions
    destination_unit.write_script_json
    copied_lesson
  end

  def report_bug_url(request)
    message = "Bug in Lesson #{name}\n#{request.url}\n#{request.user_agent}\n"
    "https://support.code.org/hc/en-us/requests/new?&tf_description=#{CGI.escape(message)}"
  end

  # For now, the lesson background color is determined by the following rules, which
  # generally will only come into play in lab2 levels:
  # 1. If this lesson contains any levels of a lab with a theme preference (see Level#uses_theme_preference?),
  #    we check the user's theme preference.
  #    If the user has a theme preference, we use that. If not, we use the lesson's background color, if it exists.
  #    Otherwise, we default to dark mode.
  # 2. If the lesson does not contain any python lab levels, we use the lesson's background color, if it exists.
  # 3. If the lesson does not have a background color, we check the number of music and aichat levels in the lesson.
  #    If there are more aichat levels, we use light. If there are more music levels, we use dark. If they are equal
  #    and we have at least one of each, we use dark. Otherwise (no ai chat or music levels), we return nil.
  # We are doing this because only python lab levels have the option to set a theme preference, music lab only supports dark mode,
  # and ai chat only supports light mode. Eventually, we would like all lab2 labs to support
  # both light and dark mode and a theme preference.
  def get_background_for_user(current_user)
    uses_theme_preference = levels.any?(&:uses_theme_preference?)
    theme_preference = nil
    theme_default = uses_theme_preference ? 'dark' : nil
    if uses_theme_preference && current_user
      user_theme = UserPreference.find_by(user_id: current_user.id)&.theme
      theme_preference = user_theme['global'] if user_theme
    elsif !uses_theme_preference
      music_count = levels.count {|level| level.is_a?(Music)}
      aichat_count = levels.count {|level| level.is_a?(Aichat)}
      if music_count > aichat_count
        theme_default = 'dark'
      elsif aichat_count > music_count
        theme_default = 'light'
      elsif music_count == aichat_count && music_count > 0
        theme_default = 'dark'
      end
    end
    theme_preference&.downcase || background || theme_default
  end

  # Finds the LessonActivity by id, or creates a new one if id is not specified.
  # @param activity [Hash]
  # @returns [LessonActivity]
  private def fetch_activity(activity)
    if activity['id']
      lesson_activity = lesson_activities.find(activity['id'])
      return lesson_activity if lesson_activity
      raise ActiveRecord::RecordNotFound.new("LessonActivity id #{activity['id']} not found in Lesson id #{id}")
    end

    lesson_activities.create(
      position: activity['position'],
      key: SecureRandom.uuid
    )
  end

  # The first script level of the earliest lesson after this one that has any,
  # or nil if no later lesson in the unit has levels. Used by
  # next_level_for_lesson_extras for lessons that have no levels of their own.
  private def first_script_level_of_next_lesson_with_levels
    lessons = script.lessons
    index = lessons.find_index {|lesson| lesson.id == id}
    return nil unless index

    lessons.drop(index + 1).each do |lesson|
      script_level = lesson.script_levels.first
      return script_level if script_level
    end
    nil
  end
end
