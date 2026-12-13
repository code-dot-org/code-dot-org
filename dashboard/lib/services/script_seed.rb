# Unit serialization and seeding. Serializes to JSON using ActiveModelSerializers,
# and bulk imports to the DB using ActiveRecord-Import.
#
# We use serialization and seeding to synchronize curriculum data from Levelbuilder to
# other environments, most importantly production. One key requirement is that when an
# object is updated on Levelbuilder and serialized, the seeding process in the downstream environment must
# find the logically corresponding object in that environment and update it without changing its primary key id.
# This is because other tables, for example user_levels which tracks user progress, contains references to those
# primary key IDs.
#
# The most relevant public-facing methods in this module are serialize_seeding_json and seed_from_json_file.

module Services
  module ScriptSeed
    # Holds data that we've already retrieved from the database. Used to look up
    # associations of objects without making additional queries.
    # Storing this data together in a "data object" makes it easier to pass around.
    SeedContext = Struct.new(
      :script, :lesson_groups, :lessons, :lesson_activities, :activity_sections,
      :script_levels, :levels_script_levels, :levels,
      :resources, :lessons_resources, :scripts_resources, :scripts_student_resources,
      :vocabularies, :lessons_vocabularies, :programming_environments,
      :programming_expressions, :lessons_programming_expressions, :objectives, :objectives_script_levels, :frameworks,
      :standards, :lessons_standards, :lessons_opportunity_standards, :rubrics, :learning_goals, :learning_goal_evidence_levels,
      :jit_pl_concepts, :jit_pl_concepts_lessons, keyword_init: true
    )

    # Produces a JSON representation of the given Unit and all objects under it in its "tree", in a format specifically
    # designed to be used for seeding.
    #
    # Even though conceptually a Unit and the objects under it (LessonGroups, Lessons, ScriptLevels, etc.) form a tree,
    # the serialized JSON is "flat" - all objects for a model are stored together in an array, without nested children.
    # Instead, each object contains the necessary identifying information for their associated objects. This flatter format
    # is better suited for the bulk import logic used in seeding, where we import all objects for a model in a single insert.
    #
    # @param [Unit] script - the Unit object to serialize
    # @return [String] the JSON representation
    def self.serialize_seeding_json(script)
      script = Unit.with_seed_models.find(script.id)

      # We need to retrieve the Levels anyway, and doing it this way makes it fast to get the Level keys for each ScriptLevel.
      my_script_levels = ScriptLevel.includes(:levels).where(script_id: script.id)
      my_levels = my_script_levels.map(&:levels).flatten

      activities = script.lessons.map(&:lesson_activities).flatten
      sections = activities.map(&:activity_sections).flatten
      resources = script.lessons.map(&:resources).flatten.concat(script.resources).concat(script.student_resources).uniq.sort_by(&:key)
      frameworks = Framework.all
      standards = Standard.all
      vocabularies = script.lessons.map(&:vocabularies).flatten.sort_by(&:key).uniq
      programming_environments = ProgrammingEnvironment.all
      programming_expressions = ProgrammingExpression.all
      jit_pl_concepts = JitPlConcept.all

      # Use existing seeding_key code to efficiently sort join model objects
      # in a manner that will be stable across environments.
      sort_context = SeedContext.new(
        script: script,
        lesson_groups: script.lesson_groups,
        lessons: script.lessons,
        resources: resources,
        frameworks: frameworks,
        standards: standards,
        vocabularies: vocabularies,
        programming_environments: programming_environments,
        programming_expressions: programming_expressions,
        jit_pl_concepts: jit_pl_concepts,
      )
      lessons_resources = script.lessons.map(&:lessons_resources).flatten.sort_by {|lr| lr.seeding_key(sort_context).to_json}
      scripts_resources = script.scripts_resources.sort_by {|sr| sr.seeding_key(sort_context).to_json}
      scripts_student_resources = script.scripts_student_resources.sort_by {|ssr| ssr.seeding_key(sort_context).to_json}
      lessons_standards = script.lessons.map(&:lessons_standards).flatten.sort_by {|ls| ls.seeding_key(sort_context).to_json}
      lessons_opportunity_standards = script.lessons.map(&:lessons_opportunity_standards).flatten.sort_by {|lo| lo.seeding_key(sort_context).to_json}
      lessons_vocabularies = script.lessons.map(&:lessons_vocabularies).flatten.sort_by {|lv| lv.seeding_key(sort_context).to_json}
      lessons_programming_expressions = script.lessons.map(&:lessons_programming_expressions).flatten.sort_by {|lpe| lpe.seeding_key(sort_context).to_json}

      objectives = script.lessons.map(&:objectives).flatten.sort_by(&:key)

      jit_pl_concepts_lessons = script.lessons.map(&:jit_pl_concepts_lessons).flatten.sort_by {|jcl| jcl.seeding_key(sort_context).to_json}

      rubrics = script.lessons.filter_map(&:rubric).sort_by {|r| r.seeding_key(sort_context).to_json}
      learning_goals = rubrics.map(&:learning_goals).flatten.sort_by(&:key)
      learning_goal_evidence_levels = learning_goals.map {|lg| lg.learning_goal_evidence_levels.sort_by(&:understanding)}.flatten

      seed_context = SeedContext.new(
        script: script,
        lesson_groups: script.lesson_groups,
        lessons: script.lessons,
        lesson_activities: activities,
        activity_sections: sections,
        script_levels: my_script_levels,
        levels_script_levels: script.levels_script_levels,
        levels: my_levels,
        resources: resources,
        lessons_resources: lessons_resources,
        scripts_resources: scripts_resources,
        scripts_student_resources: scripts_student_resources,
        vocabularies: vocabularies,
        lessons_vocabularies: lessons_vocabularies,
        programming_environments: programming_environments,
        programming_expressions: programming_expressions,
        lessons_programming_expressions: lessons_programming_expressions,
        objectives: objectives,
        frameworks: frameworks,
        standards: standards,
        lessons_standards: lessons_standards,
        lessons_opportunity_standards: lessons_opportunity_standards,
        rubrics: rubrics,
        learning_goals: learning_goals,
        jit_pl_concepts: jit_pl_concepts,
        jit_pl_concepts_lessons: jit_pl_concepts_lessons,
      )
      objectives_script_levels = objectives.flat_map(&:objectives_script_levels).
        sort_by {|osl| osl.seeding_key(seed_context, use_existing_level_keys: false).to_json}
      scope = {seed_context: seed_context}

      data = {
        script: ScriptSerializer.new(script, scope: scope).as_json,
        lesson_groups: script.lesson_groups.map {|lg| ScriptSeed::LessonGroupSerializer.new(lg, scope: scope).as_json},
        lessons: script.lessons.map {|l| ScriptSeed::LessonSerializer.new(l, scope: scope).as_json},
        lesson_activities: activities.map {|a| ScriptSeed::LessonActivitySerializer.new(a, scope: scope).as_json},
        activity_sections: sections.map {|s| ScriptSeed::ActivitySectionSerializer.new(s, scope: scope).as_json},
        script_levels: script.script_levels.map {|sl| ScriptSeed::ScriptLevelSerializer.new(sl, scope: scope).as_json},
        levels_script_levels: script.levels_script_levels.map {|lsl| ScriptSeed::LevelsScriptLevelSerializer.new(lsl, scope: scope).as_json},
        resources: resources.map {|r| ScriptSeed::ResourceSerializer.new(r, scope: scope).as_json},
        lessons_resources: lessons_resources.map {|lr| ScriptSeed::LessonsResourceSerializer.new(lr, scope: scope).as_json},
        scripts_resources: scripts_resources.map {|sr| ScriptSeed::ScriptsResourceSerializer.new(sr, scope: scope).as_json},
        scripts_student_resources: script.scripts_student_resources.map {|sr| ScriptSeed::ScriptsResourceSerializer.new(sr, scope: scope).as_json},
        vocabularies: vocabularies.map {|v| ScriptSeed::VocabularySerializer.new(v, scope: scope).as_json},
        lessons_vocabularies: lessons_vocabularies.map {|lv| ScriptSeed::LessonsVocabularySerializer.new(lv, scope: scope).as_json},
        lessons_programming_expressions: lessons_programming_expressions.map {|lpe| ScriptSeed::LessonsProgrammingExpressionSerializer.new(lpe, scope: scope).as_json},
        objectives: objectives.map {|o| ScriptSeed::ObjectiveSerializer.new(o, scope: scope).as_json},
        objectives_script_levels: objectives_script_levels.map {|osl| ScriptSeed::ObjectivesScriptLevelSerializer.new(osl, scope: scope).as_json},
        lessons_standards: lessons_standards.map {|ls| ScriptSeed::LessonsStandardSerializer.new(ls, scope: scope).as_json},
        lessons_opportunity_standards: lessons_opportunity_standards.map {|ls| ScriptSeed::LessonsOpportunityStandardSerializer.new(ls, scope: scope).as_json},
        jit_pl_concepts_lessons: jit_pl_concepts_lessons.map {|jcl| ScriptSeed::JitPlConceptsLessonSerializer.new(jcl, scope: scope).as_json},
        rubrics: rubrics.map {|r| ScriptSeed::RubricSerializer.new(r, scope: scope).as_json},
        learning_goals: learning_goals.map {|lg| ScriptSeed::LearningGoalSerializer.new(lg, scope: scope).as_json},
        learning_goal_evidence_levels: learning_goal_evidence_levels.map {|lgel| ScriptSeed::LearningGoalEvidenceLevelSerializer.new(lgel, scope: scope).as_json},
      }
      JSON.pretty_generate(data) + "\n"
    end

    # Convenience wrapper around seed_from_json. Reads the content from the given file and then seeds using it.
    #
    # @param [String | File] file_or_path - Can be String representing a path, relative or absolute, to the file
    #   to read from, or it can be a File object to read from.
    # @param [String] md5 - Optional MD5 hash of the file contents to store in the database.
    # @return [Unit] the Unit created/updated from seeding
    def self.seed_from_json_file(file_or_path, md5: nil)
      seed_from_json(File.read(file_or_path), md5: md5)
    end

    # Convenience wrapper around seed_from_hash. Parses the given content as a json string and then seeds using it.
    #
    # @param [String] json_string
    # @param [String] md5 - Optional MD5 hash of the file contents to store in the database.
    # @return [Unit] the Unit created/updated from seeding
    def self.seed_from_json(json_string, md5: nil)
      seed_from_hash(JSON.parse(json_string), md5: md5)
    end

    # Creates / updates the objects in the database described by the input hash.
    #
    # This method is responsible for Unit objects and everything "under" them logically in the curriculum data
    # hierarchy. Currently (9/23/2020), this looks like:
    #
    # Unit (has_many)-> LessonGroup (has_many)-> Lesson (has_many)-> ScriptLevel.
    #
    # This method is not responsible for creating/updating Levels, so it depends on level seeding running before it.
    # However, it is responsible for creating/updating the associations between ScriptLevels and Levels, which control
    # which Levels belong to which Lessons. Since ScriptLevel/Levels is a many-to-many relationship, controlled by a
    # separate join table, we also treat the join table objects as belonging to the hierarchy, and represent it with
    # the LevelsScriptLevels model.
    #
    # An outline of the approach:
    #
    # Go through the hierarchy top-to-bottom order, starting with Unit, and do the following for each model:
    # 1. For each object for the current model, look up and fill in the ids for their associated objects, based on their
    # seeding keys. The rest of the attributes are used as-is from the input data.
    # 2. Bulk import all of those objects using ActiveRecord-Import
    # 3. After import, query for all objects of that model now associated with the Unit. Find all of these objects which
    # were not present in the input data, based on their seeding keys. Bulk-destroy those objects.
    #
    # Some important implementation details:
    #
    # - One challenge is that different models have different ways of uniquely identifying themselves. To abstract these
    # differences, each model implements a seeding_key method which takes in a SeedContext, and returns a hash of all
    # the information which composes its "logical unique identifier".
    #
    # - We try to avoid doing database queries within loops, within reason. Ideally, the total number of queries made
    # would only scale with the # of models, not the number of objects. Exceptions can be made if avoiding them is
    # too complex or not performant, and making the repeated queries achieves decent performance empirically.
    #
    # - One way to avoid repeated queries when looking up associations is to load all objects of the associated model
    # for the Unit into the SeedContext, and do lookups against that already-loaded data.
    #
    # - If a seeding_key has a corresponding unique index, we can skip looking up objects to update, and just
    # rely on the "on duplicate key update" feature instead.
    #
    # - We try to achieve both simplicity and performance.
    #
    # @param [Hash] data - The input data to seed from.
    # @param [String] md5 - Optional MD5 hash of the file contents to store in the database.
    # @return [Unit] the Unit created/updated from seeding
    def self.seed_from_hash(data, md5: nil)
      script_data = data['script']
      lesson_groups_data = data['lesson_groups']
      lessons_data = data['lessons']
      lesson_activities_data = data['lesson_activities']
      activity_sections_data = data['activity_sections']
      script_levels_data = data['script_levels']
      levels_script_levels_data = data['levels_script_levels']
      resources_data = data['resources']
      lessons_resources_data = data['lessons_resources']
      scripts_resources_data = data['scripts_resources']
      scripts_student_resources_data = data['scripts_student_resources']
      vocabularies_data = data['vocabularies']
      lessons_vocabularies_data = data['lessons_vocabularies']
      lessons_programming_expressions_data = data['lessons_programming_expressions']
      objectives_data = data['objectives']
      lessons_standards_data = data['lessons_standards'] || []
      lessons_opportunity_standards_data = data['lessons_opportunity_standards'] || []
      rubrics_data = data['rubrics'] || []
      learning_goals_data = data['learning_goals'] || []
      learning_goals_evidence_levels_data = data['learning_goal_evidence_levels'] || []
      seed_context = SeedContext.new

      Unit.transaction do
        # The order of the following import steps is important. If B belongs_to
        # A, then B holds an id field referring to A, and therefore A must be
        # imported before B. For example, LessonsResource belongs to both
        # Lesson and Resource, so both Lesson and Resource must be imported
        # before LessonsResource.

        seed_context.script = import_script(script_data, md5: md5)

        # Course version must be set before resources and vocabulary are imported. If the
        # script is in a unit group, we must wait and let the next seed step set
        # the course version on the unit group before resources and vocabulary can be imported.
        #
        # If this script has resources or vocabulary to import but is missing its
        # course version, clear the md5 so incremental seeding will retry this
        # script on the next run (once the course version is established).
        if md5 && !seed_context.script.get_course_version &&
            (resources_data&.any? || vocabularies_data&.any?)
          seed_context.script.update_column(:md5, nil)
        end

        seed_context.lesson_groups = import_lesson_groups(lesson_groups_data, seed_context)
        seed_context.lessons = import_lessons(lessons_data, seed_context)
        seed_context.lesson_activities = import_lesson_activities(lesson_activities_data, seed_context)
        seed_context.activity_sections = import_activity_sections(activity_sections_data, seed_context)

        # Because ScriptLevel's seeding_key depends on the keys of its associated Levels, we can
        # improve performance by loading all of it here into the SeedContext.
        # TODO: this can be simplified / avoided if we add a new unique identifier field to ScriptLevel.
        seed_context.script_levels = ScriptLevel.where(script: seed_context.script).includes(:levels)
        seed_context.levels_script_levels = seed_context.script.levels_script_levels
        seed_context.script_levels = import_script_levels(script_levels_data, seed_context)

        # levels_script_levels is a join table, which isn't usually explicitly modeled in Rails, but treating it
        # as just another set of objects to import allows us to handle it with the same pattern as the other models.
        seed_context.levels = seed_context.script_levels.map(&:levels).flatten
        import_levels_script_levels(levels_script_levels_data, seed_context)

        seed_context.resources = import_resources(resources_data, seed_context)
        seed_context.lessons_resources = import_lessons_resources(lessons_resources_data, seed_context)
        seed_context.scripts_resources = import_scripts_resources(scripts_resources_data, seed_context)
        seed_context.scripts_student_resources = import_scripts_student_resources(scripts_student_resources_data, seed_context)
        seed_context.vocabularies = import_vocabularies(vocabularies_data, seed_context)
        seed_context.lessons_vocabularies = import_lessons_vocabularies(lessons_vocabularies_data, seed_context)
        seed_context.programming_environments = ProgrammingEnvironment.all
        seed_context.programming_expressions = ProgrammingExpression.all
        seed_context.lessons_programming_expressions = import_lessons_programming_expressions(lessons_programming_expressions_data, seed_context)
        seed_context.objectives = import_objectives(objectives_data, seed_context)
        seed_context.objectives_script_levels = import_objectives_script_levels(data['objectives_script_levels'], seed_context)
        seed_context.frameworks = Framework.all
        seed_context.standards = Standard.all
        seed_context.lessons_standards = import_lessons_standards(lessons_standards_data, seed_context)
        seed_context.lessons_opportunity_standards = import_lessons_opportunity_standards(lessons_opportunity_standards_data, seed_context)

        seed_context.jit_pl_concepts = JitPlConcept.all
        seed_context.jit_pl_concepts_lessons = import_jit_pl_concepts_lessons(data['jit_pl_concepts_lessons'], seed_context)

        seed_context.rubrics = import_rubrics(rubrics_data, seed_context)
        seed_context.learning_goals = import_learning_goals(learning_goals_data, seed_context)
        seed_context.learning_goal_evidence_levels = import_learning_goals_evidence_levels(learning_goals_evidence_levels_data, seed_context)

        # Validate rubrics after all rubric-related imports are complete,
        # so that learning goals are available for cross-referencing against S3.
        # Rubrics are imported with validate: false above because their
        # validations depend on learning goals being present in the database.
        seed_context.rubrics.each(&:validate!)

        # generate_plc_objects must be run after lessons are added.
        seed_context.script.generate_plc_objects

        seed_context.script
      end
    end

    # Internal methods and classes below

    def self.import_script(script_data, md5: nil)
      script_to_import = Unit.new(script_data.except('seeding_key', 'serialized_at'))
      script_to_import.seeded_from = script_data['serialized_at']
      script_to_import.is_migrated = true
      script_to_import.md5 = md5
      # Needed because we already have some Scripts with invalid names
      script_to_import.skip_name_format_validation = true
      # We don't want to overwrite original_unit_group_id to nil if the unit exists and has an original_unit_group_id.
      # The original_unit_group_id is set when courses are seeded.
      columns_to_update = get_columns(Unit) - [:original_unit_group_id]
      Unit.import! [script_to_import], on_duplicate_key_update: columns_to_update

      # activerecord-import doesn't trigger callbacks for imported models, and
      # Scripts rely on the after_save hook to invoke `generate_plc_objects`,
      # so we invoke it manually.
      #
      # see https://github.com/zdennis/activerecord-import#callbacks
      #
      # Note that we use activerecord-import extensively in the script seeding
      # process, so we may end up needing to manually invoke these callbacks
      # for more models than just Unit, in which case we should probably
      # reassess the pattern being used here.
      imported_script = Unit.find_by!(name: script_to_import.name)
      imported_script.run_callbacks(:save)
      return imported_script
    end

    def self.import_lesson_groups(lesson_groups_data, seed_context)
      lesson_groups_to_import = lesson_groups_data.map do |lg_data|
        lesson_attrs = lg_data.except('seeding_key')
        lesson_attrs['script_id'] = seed_context.script.id
        LessonGroup.new(lesson_attrs)
      end
      LessonGroup.import! lesson_groups_to_import, on_duplicate_key_update: get_columns(LessonGroup)

      # Destroy any existing lesson groups that weren't in the imported list, return remaining
      destroy_outdated_objects(LessonGroup, LessonGroup.where(script: seed_context.script), lesson_groups_to_import, seed_context)
    end

    def self.import_lessons(lessons_data, seed_context)
      lessons_to_import = lessons_data.map do |lesson_data|
        lesson_group_id = seed_context.lesson_groups.select {|lg| lg.key == lesson_data['seeding_key']['lesson_group.key']}.first&.id
        raise 'No lesson group found' if lesson_group_id.nil?

        lesson_attrs = lesson_data.except('seeding_key')
        lesson_attrs['script_id'] = seed_context.script.id
        lesson_attrs['lesson_group_id'] = lesson_group_id
        Lesson.new(lesson_attrs)
      end

      # Destroy any existing lessons that weren't in the imported list
      # Destroy before import, otherwise absolute_position gets messed up.
      destroy_outdated_objects(Lesson, Lesson.where(script: seed_context.script), lessons_to_import, seed_context)
      Lesson.import! lessons_to_import, on_duplicate_key_update: get_columns(Lesson)
      Lesson.where(script: seed_context.script)
    end

    def self.import_lesson_activities(activities_data, seed_context)
      activities_to_import = activities_data.map do |activity_data|
        lesson_id = seed_context.lessons.select {|l| l.key == activity_data['seeding_key']['lesson.key']}.first&.id
        raise 'No lesson found' if lesson_id.nil?

        activity_attrs = activity_data.except('seeding_key')
        activity_attrs['lesson_id'] = lesson_id
        LessonActivity.new(activity_attrs)
      end

      # Destroy any existing activities that weren't in the imported list
      # Destroy before import, otherwise position gets messed up.
      existing_activities = LessonActivity.joins(:lesson).where('stages.script_id' => seed_context.script.id)
      destroy_outdated_objects(LessonActivity, existing_activities, activities_to_import, seed_context)
      LessonActivity.import! activities_to_import, on_duplicate_key_update: get_columns(LessonActivity)
      LessonActivity.joins(:lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_activity_sections(sections_data, seed_context)
      sections_to_import = sections_data.map do |section_data|
        lesson_activity_id = seed_context.lesson_activities.select {|la| la.key == section_data['seeding_key']['lesson_activity.key']}.first&.id
        raise "No lesson activity found with key #{section_data['seeding_key']['lesson_activity.key']}" if lesson_activity_id.nil?

        section_attrs = section_data.except('seeding_key')
        section_attrs['lesson_activity_id'] = lesson_activity_id
        ActivitySection.new(section_attrs)
      end

      # Destroy any existing activities that weren't in the imported list
      # Destroy before import, otherwise position gets messed up.
      existing_sections = ActivitySection.joins(lesson_activity: :lesson).where('stages.script_id' => seed_context.script.id)
      destroy_outdated_objects(ActivitySection, existing_sections, sections_to_import, seed_context)
      ActivitySection.import! sections_to_import, on_duplicate_key_update: get_columns(ActivitySection)
      ActivitySection.joins(lesson_activity: :lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_script_levels(script_levels_data, seed_context)
      lessons_by_seeding_key = seed_context.lessons.index_by {|l| l.seeding_key(seed_context)}
      script_levels_by_seeding_key = seed_context.script_levels.index_by {|sl| sl.seeding_key(seed_context)}

      script_levels_to_import = script_levels_data.map do |sl_data|
        # Extract the parts of the ScriptLevel's seeding_key which are used to
        # identify the Lesson by its seeding_key.
        lesson_seed_keys = %w(lesson.key lesson_group.key script.name)
        lesson = lessons_by_seeding_key[sl_data['seeding_key'].select {|k, _| lesson_seed_keys.include?(k)}]
        raise 'No lesson found' if lesson.nil?

        section_key = sl_data['seeding_key']['activity_section.key']
        section_id = section_key && seed_context.activity_sections.find {|section| section.key == section_key}.id

        # Unlike the other models, we must explicitly check for an existing ScriptLevel to update, since its
        # logical unique key is not a unique index on the table, so we can't just rely on on_duplicate_key_update: :all.
        # TODO: this can be simplified / avoided if we add a new unique identifier field to ScriptLevel.
        script_level_to_import = script_levels_by_seeding_key[sl_data['seeding_key']] || ScriptLevel.new
        script_level_attrs = sl_data.except('seeding_key')
        script_level_attrs['script'] = seed_context.script
        script_level_attrs['activity_section_id'] = section_id if section_id
        script_level_attrs['stage_id'] = lesson.id
        script_level_to_import.assign_attributes(script_level_attrs)
        script_level_to_import
      end

      # Delete any existing ScriptLevels that weren't in the imported list
      # Destroy before import, otherwise chapter gets messed up.
      destroy_outdated_objects(ScriptLevel, seed_context.script_levels, script_levels_to_import, seed_context)
      ScriptLevel.import! script_levels_to_import, on_duplicate_key_update: get_columns(ScriptLevel)
      ScriptLevel.where(script: seed_context.script).includes(:levels)
    end

    def self.import_levels_script_levels(levels_script_levels_data, seed_context)
      levels_by_seeding_key = seed_context.levels.index_by(&:key)
      script_levels_by_seeding_key = seed_context.script_levels.index_by {|sl| sl.seeding_key(seed_context)}

      levels_script_levels_to_import = levels_script_levels_data.map do |lsl_data|
        seeding_key = lsl_data['seeding_key']['level.key']
        unless lsl_data['seeding_key']['script_level.level_keys'].include?(seeding_key)
          raise "level.key not found in script_level.level_keys for #{lsl_data}"
        end
        level = levels_by_seeding_key[seeding_key]
        unless level
          # TODO: we may want to get rid of this query since we make it for each new LevelsScriptLevel.
          level = Level.find_by_key(seeding_key)
          levels_by_seeding_key[seeding_key] = level
          seed_context.levels.append(level)
        end

        raise "No level found: #{seeding_key}" if level.nil?

        script_level = script_levels_by_seeding_key[lsl_data['seeding_key'].except('level.key')]
        raise "No ScriptLevel found while seeding script: #{seed_context.script.name}" if script_level.nil?

        levels_script_level_attrs = {level_id: level.id, script_level_id: script_level.id}
        LevelsScriptLevel.new(levels_script_level_attrs)
      end
      LevelsScriptLevel.import! levels_script_levels_to_import, on_duplicate_key_update: get_columns(LevelsScriptLevel)

      # Delete any existing LevelsScriptLevels that weren't in the imported list, return remaining
      levels_script_levels = Unit.find(seed_context.script.id).levels_script_levels
      destroy_outdated_objects(LevelsScriptLevel, levels_script_levels, levels_script_levels_to_import, seed_context)
    end

    def self.import_resources(resources_data, seed_context)
      course_version_id = seed_context.script.get_course_version&.id

      unless course_version_id
        # We can't import any resources without a course version, because
        # course_version_id is required for resources. Don't raise, because we
        # may be in the scenario where this script does belong to a unit group,
        # but that association is not present in the database yet because the
        # seed process has not yet run on this machine since that relationship
        # was added. In this scenario, the relationship to the unit group and
        # its course version will be established in a later seed step. Then,
        # this method will be able to import the resources the next time the
        # seed process runs.
        if resources_data.count > 0
          puts "WARNING: unable to import resources into script #{seed_context.script.name} " \
            "because course version is missing. This is only to be expected if " \
            "the script is being seeded for the first time."
        end
        return []
      end

      resources_to_import = resources_data.map do |resource_data|
        resource_attrs = resource_data.except('seeding_key')
        resource_attrs['course_version_id'] = course_version_id
        Resource.new(resource_attrs)
      end

      # Resources are owned by the course version. Therefore, do not delete
      # resources which no longer appear in the serialized data.
      Resource.import! resources_to_import, on_duplicate_key_update: get_columns(Resource)
      resource_keys = resources_to_import.map(&:key)
      Resource.where(course_version_id: course_version_id, key: resource_keys)
    end

    def self.import_lessons_resources(lessons_resources_data, seed_context)
      return [] unless seed_context.script.get_course_version

      lessons_resources_to_import = lessons_resources_data.map do |lr_data|
        lesson_id = seed_context.lessons.select {|l| l.key == lr_data['seeding_key']['lesson.key']}.first&.id
        raise 'No lesson found' if lesson_id.nil?

        resource_id = seed_context.resources.select {|r| r.key == lr_data['seeding_key']['resource.key']}.first&.id
        raise 'No resource found' if resource_id.nil?

        LessonsResource.new(
          lesson_id: lesson_id,
          resource_id: resource_id
        )
      end

      # destroy_outdated_objects won't work on LessonsResource objects because
      # they do not have an id field. Work around this by inefficiently deleting
      # all LessonsResources using 1 query per lesson, and then re-importing all
      # LessonsResources in a single query. It may be possible to eliminate
      # these extra queries by adding an id column to the LessonsResource model.
      seed_context.lessons.each {|l| l.resources = []}

      LessonsResource.import! lessons_resources_to_import, on_duplicate_key_update: get_columns(LessonsResource)
      LessonsResource.joins(:lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_scripts_resources(scripts_resources_data, seed_context)
      return [] unless seed_context.script.get_course_version
      return [] unless scripts_resources_data

      scripts_resources_to_import = scripts_resources_data.map do |lr_data|
        resource_id = seed_context.resources.select {|r| r.key == lr_data['seeding_key']['resource.key']}.first&.id
        raise 'No resource found' if resource_id.nil?

        ScriptsResource.new(
          script_id: seed_context.script.id,
          resource_id: resource_id
        )
      end

      # destroy_outdated_objects won't work on ScriptsResource objects because
      # they do not have an id field. Work around this by inefficiently deleting
      # all ScriptsResources using 1 query, and then re-importing all
      # ScriptsResources in a single query. It may be possible to eliminate
      # these extra queries by adding an id column to the ScriptsResource model.
      seed_context.script.resources = []

      ScriptsResource.import! scripts_resources_to_import, on_duplicate_key_update: get_columns(ScriptsResource)
      ScriptsResource.where('script_id' => seed_context.script.id)
    end

    def self.import_scripts_student_resources(scripts_student_resources_data, seed_context)
      return [] unless seed_context.script.get_course_version
      return [] unless scripts_student_resources_data

      scripts_student_resources_to_import = scripts_student_resources_data.map do |sr_data|
        resource_id = seed_context.resources.select {|r| r.key == sr_data['seeding_key']['resource.key']}.first&.id
        raise 'No resource found' if resource_id.nil?

        ScriptsStudentResource.new(
          script_id: seed_context.script.id,
          resource_id: resource_id
        )
      end

      seed_context.script.scripts_student_resources = []

      ScriptsStudentResource.import! scripts_student_resources_to_import, on_duplicate_key_update: get_columns(ScriptsStudentResource)
      ScriptsStudentResource.where('script_id' => seed_context.script.id)
    end

    def self.import_vocabularies(vocabularies_data, seed_context)
      course_version_id = seed_context.script.get_course_version&.id

      return [] if vocabularies_data.blank?

      unless course_version_id
        # We can't import any vocabulary without a course version, because
        # course_version_id is required for vocabulary. Don't raise, because we
        # may be in the scenario where this script does belong to a unit group,
        # but that association is not present in the database yet because the
        # seed process has not yet run on this machine since that relationship
        # was added. In this scenario, the relationship to the unit group and
        # its course version will be established in a later seed step. Then,
        # this method will be able to import vocabulary the next time the
        # seed process runs.
        if vocabularies_data.count > 0
          puts "WARNING: unable to import vocabulary into script #{seed_context.script.name} " \
            "because course version is missing. This is only to be expected if " \
            "the script is being seeded for the first time."
        end
        return []
      end

      vocabularies_to_import = vocabularies_data.map do |vocabulary_data|
        vocabulary_attrs = vocabulary_data.except('seeding_key')
        vocabulary_attrs['course_version_id'] = course_version_id
        Vocabulary.new(vocabulary_attrs)
      end

      # Vocabulary are owned by the course version. Therefore, do not delete
      # any vocabulary which no longer appear in the serialized data.
      Vocabulary.import! vocabularies_to_import, on_duplicate_key_update: get_columns(Vocabulary)
      vocabulary_keys = vocabularies_to_import.map(&:key)
      Vocabulary.where(course_version_id: course_version_id, key: vocabulary_keys)
    end

    def self.import_lessons_vocabularies(lessons_vocabularies_data, seed_context)
      return [] unless seed_context.script.get_course_version

      lessons_vocabularies_to_import = (lessons_vocabularies_data || []).map do |lv_data|
        lesson_id = seed_context.lessons.select {|l| l.key == lv_data['seeding_key']['lesson.key']}.first&.id
        raise 'No lesson found' if lesson_id.nil?

        vocabulary_id = seed_context.vocabularies.select {|v| v.key == lv_data['seeding_key']['vocabulary.key']}.first&.id
        raise 'No vocabulary found' if vocabulary_id.nil?

        LessonsVocabulary.new(
          lesson_id: lesson_id,
          vocabulary_id: vocabulary_id
        )
      end

      # destroy_outdated_objects won't work on LessonsVocabulary objects because
      # they do not have an id field. Work around this by inefficiently deleting
      # all LessonsVocabularies using 1 query per lesson, and then re-importing all
      # LessonsVocabularies in a single query. It may be possible to eliminate
      # these extra queries by adding an id column to the LessonsVocabularies model.
      seed_context.lessons.each {|l| l.vocabularies = []}

      LessonsVocabulary.import! lessons_vocabularies_to_import, on_duplicate_key_update: get_columns(LessonsVocabulary)
      LessonsVocabulary.joins(:lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_lessons_programming_expressions(lessons_programming_expressions_data, seed_context)
      lessons_programming_expressions_to_import = (lessons_programming_expressions_data || []).map do |lpe_data|
        lesson_id = seed_context.lessons.select {|l| l.key == lpe_data['seeding_key']['lesson.key']}.first&.id
        raise 'No lesson found' if lesson_id.nil?

        programming_environment_id = seed_context.programming_environments.select {|pe| pe.name == lpe_data['seeding_key']['programming_environment.name']}.first&.id
        programming_expression_id = seed_context.programming_expressions.select do |pe|
          pe.programming_environment_id == programming_environment_id && pe.key == lpe_data['seeding_key']['programming_expression.key']
        end.first&.id
        raise "No programming expression with key #{lpe_data['seeding_key']['programming_expression.key']} found" if programming_expression_id.nil?

        LessonsProgrammingExpression.new(
          lesson_id: lesson_id,
          programming_expression_id: programming_expression_id
        )
      end

      # destroy_outdated_objects won't work on LessonsProgrammingExpression objects because
      # they do not have an id field. Work around this by inefficiently deleting
      # all LessonsProgrammingExpressions using 1 query per lesson, and then re-importing all
      # LessonsProgrammingExpressions in a single query. It may be possible to eliminate
      # these extra queries by adding an id column to the LessonsStandard model.
      seed_context.lessons.each {|l| l.programming_expressions = []}

      LessonsProgrammingExpression.import! lessons_programming_expressions_to_import, on_duplicate_key_update: get_columns(LessonsProgrammingExpression)
      LessonsProgrammingExpression.joins(:lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_objectives(objectives_data, seed_context)
      objectives_to_import = objectives_data.map do |objective_data|
        lesson_id = seed_context.lessons.select {|l| l.key == objective_data['seeding_key']['lesson.key']}.first&.id
        raise 'No lesson found' if lesson_id.nil?

        objective_attrs = objective_data.except('seeding_key')
        objective_attrs['lesson_id'] = lesson_id
        Objective.new(objective_attrs)
      end

      # Delete any existing Objectives that weren't in the imported list, and return those remaining.
      existing_objectives = Objective.joins(:lesson).where('stages.script_id' => seed_context.script.id)
      Objective.import! objectives_to_import, on_duplicate_key_update: get_columns(Objective)
      destroy_outdated_objects(Objective, existing_objectives, objectives_to_import, seed_context) || []
    end

    def self.import_objectives_script_levels(objectives_script_levels_data, seed_context)
      existing_objectives_script_levels = ObjectivesScriptLevel.where(script_level_id: seed_context.script_levels.map(&:id))
      return existing_objectives_script_levels if objectives_script_levels_data.nil?

      objectives_by_key = seed_context.objectives.index_by(&:key)
      script_levels_by_seeding_key = seed_context.script_levels.index_by {|sl| sl.seeding_key(seed_context)}

      objectives_script_levels_to_import = objectives_script_levels_data.map do |osl_data|
        objective_key = osl_data['seeding_key']['objective.key']
        objective = objectives_by_key[objective_key]
        raise "No objective found: #{objective_key}" if objective.nil?

        script_level = script_levels_by_seeding_key[osl_data['seeding_key'].except('objective.key')]
        raise "No ScriptLevel found for objective #{objective_key} while seeding script: #{seed_context.script.name}" if script_level.nil?
        raise "Objective #{objective_key} is tagged to a level outside its lesson" unless objective.lesson_id == script_level.stage_id

        ObjectivesScriptLevel.new(objective_id: objective.id, script_level_id: script_level.id)
      end

      # Without an id column, destroy_outdated_objects can't target individual rows, so replace them all.
      existing_objectives_script_levels.delete_all
      ObjectivesScriptLevel.import! objectives_script_levels_to_import
      ObjectivesScriptLevel.where(script_level_id: seed_context.script_levels.map(&:id))
    end

    def self.import_lessons_standards(lessons_standards_data, seed_context)
      lessons_standards_to_import = lessons_standards_data.map do |ls_data|
        lesson_id = seed_context.lessons.select {|l| l.key == ls_data['seeding_key']['lesson.key']}.first&.id
        raise 'No lesson found' if lesson_id.nil?

        framework_id = seed_context.frameworks.select {|f| f.shortcode == ls_data['seeding_key']['framework.shortcode']}.first&.id
        standard_id = seed_context.standards.select do |s|
          s.framework_id == framework_id && s.shortcode == ls_data['seeding_key']['standard.shortcode']
        end.first&.id
        raise 'No standard found' if standard_id.nil?

        LessonsStandard.new(
          stage_id: lesson_id,
          standard_id: standard_id
        )
      end

      # destroy_outdated_objects won't work on LessonsStandard objects because
      # they do not have an id field. Work around this by inefficiently deleting
      # all LessonsStandards using 1 query per lesson, and then re-importing all
      # LessonsStandards in a single query. It may be possible to eliminate
      # these extra queries by adding an id column to the LessonsStandard model.
      seed_context.lessons.each {|l| l.standards = []}

      LessonsStandard.import! lessons_standards_to_import, on_duplicate_key_update: get_columns(LessonsStandard)
      LessonsStandard.joins(:lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_lessons_opportunity_standards(lessons_opportunity_standards_data, seed_context)
      lessons_opportunity_standards_to_import = lessons_opportunity_standards_data.map do |ls_data|
        lesson_id = seed_context.lessons.select {|l| l.key == ls_data['seeding_key']['lesson.key']}.first&.id
        raise 'No lesson found' if lesson_id.nil?

        standard_id = seed_context.standards.select {|s| s.shortcode == ls_data['seeding_key']['opportunity_standard.shortcode']}.first&.id
        raise 'No standard found' if standard_id.nil?

        LessonsOpportunityStandard.new(
          lesson_id: lesson_id,
          standard_id: standard_id
        )
      end

      # inefficiently delete all LessonsStandards using 1 query per lesson, and
      # then re-import all LessonsStandards in a single query.
      seed_context.lessons.each {|l| l.opportunity_standards = []}

      LessonsOpportunityStandard.import! lessons_opportunity_standards_to_import, on_duplicate_key_update: get_columns(LessonsOpportunityStandard)
      LessonsOpportunityStandard.joins(:lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_jit_pl_concepts_lessons(jit_pl_concepts_lessons_data, seed_context)
      return JitPlConceptsLesson.joins(:lesson).where('stages.script_id' => seed_context.script.id) if jit_pl_concepts_lessons_data.nil?

      jit_pl_concepts_lessons_to_import = jit_pl_concepts_lessons_data.map do |jcl_data|
        lesson_id = seed_context.lessons.find {|l| l.key == jcl_data['seeding_key']['lesson.key']}&.id
        raise 'No lesson found' if lesson_id.nil?

        concept_id = seed_context.jit_pl_concepts.find {|c| c.name == jcl_data['seeding_key']['jit_pl_concept.name']}&.id
        raise 'No JIT PL concept found' if concept_id.nil?

        JitPlConceptsLesson.new(
          lesson_id: lesson_id,
          jit_pl_concept_id: concept_id
        )
      end

      seed_context.lessons.each {|l| l.jit_pl_concepts = []}

      JitPlConceptsLesson.import! jit_pl_concepts_lessons_to_import, on_duplicate_key_update: get_columns(JitPlConceptsLesson)
      JitPlConceptsLesson.joins(:lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_rubrics(rubrics_data, seed_context)
      rubrics_to_import = rubrics_data.map do |rubric_data|
        lesson = seed_context.lessons.find {|l| l.key == rubric_data['seeding_key']['lesson.key']}
        raise 'No lesson found' if lesson.nil?

        level = lesson.levels.find {|l| l.name == rubric_data['level_name']}

        rubric_attrs = rubric_data.except('seeding_key', 'level_name')
        rubric_attrs['lesson_id'] = lesson.id
        rubric_attrs['level_id'] = level&.id if level
        Rubric.new(rubric_attrs)
      end

      existing_rubrics = Rubric.joins(:lesson).where('stages.script_id' => seed_context.script.id)
      destroy_outdated_objects(Rubric, existing_rubrics, rubrics_to_import, seed_context)
      Rubric.import! rubrics_to_import, validate: false, on_duplicate_key_update: get_columns(Rubric)
      Rubric.joins(:lesson).where('stages.script_id' => seed_context.script.id)
    end

    def self.import_learning_goals(learning_goals_data, seed_context)
      learning_goals_to_import = learning_goals_data.map do |learning_goal_data|
        rubric = seed_context.lessons.find {|l| l.key == learning_goal_data['seeding_key']['lesson.key']}.rubric
        raise 'No rubric found' if rubric.nil?

        learning_goal_attrs = learning_goal_data.except('seeding_key')
        learning_goal_attrs['rubric_id'] = rubric.id
        LearningGoal.new(learning_goal_attrs)
      end

      existing_learning_goals = LearningGoal.joins(:rubric).where('rubrics.lesson_id' => seed_context.lessons.pluck(:id))
      destroy_outdated_objects(LearningGoal, existing_learning_goals, learning_goals_to_import, seed_context)
      LearningGoal.import! learning_goals_to_import, on_duplicate_key_update: get_columns(LearningGoal)
      LearningGoal.joins(:rubric).where('rubrics.lesson_id' => seed_context.lessons.pluck(:id))
    end

    def self.import_learning_goals_evidence_levels(learning_goal_evidence_levels_data, seed_context)
      learning_goals_evidence_levels_to_import = learning_goal_evidence_levels_data.map do |learning_goal_evidence_level_data|
        learning_goal = seed_context.learning_goals.find {|lg| lg.key == learning_goal_evidence_level_data['seeding_key']['learning_goal.key']}
        raise 'No learning goal found' if learning_goal.nil?

        learning_goal_evidence_level_attrs = learning_goal_evidence_level_data.except('seeding_key')
        learning_goal_evidence_level_attrs['learning_goal_id'] = learning_goal.id
        LearningGoalEvidenceLevel.new(learning_goal_evidence_level_attrs)
      end

      existing_learning_goals_evidence_levels = LearningGoalEvidenceLevel.joins(:learning_goal).where('learning_goals.rubric_id' => seed_context.rubrics.pluck(:id))
      destroy_outdated_objects(LearningGoalEvidenceLevel, existing_learning_goals_evidence_levels, learning_goals_evidence_levels_to_import, seed_context)
      LearningGoalEvidenceLevel.import! learning_goals_evidence_levels_to_import, on_duplicate_key_update: get_columns(LearningGoalEvidenceLevel)
      LearningGoalEvidenceLevel.joins(:learning_goal).where('learning_goals.rubric_id' => seed_context.rubrics.pluck(:id))
    end

    def self.destroy_outdated_objects(model_class, all_objects, imported_objects, seed_context)
      objects_to_keep_by_seeding_key = imported_objects.index_by {|o| o.seeding_key(seed_context)}
      should_keep = all_objects.group_by {|o| objects_to_keep_by_seeding_key.include?(o.seeding_key(seed_context))}
      if should_keep.include?(false)
        if model_class.primary_key
          model_class.destroy(should_keep[false].pluck(:id))
        else
          puts "WARNING: skipping destroy of #{should_keep[false].size} outdated #{model_class.name} records (table has no primary key)"
        end
      end
      should_keep[true]
    end

    def self.get_columns(model_class)
      model_class.columns.map(&:name).map(&:to_sym) - %i(id)
    end

    class ScriptSerializer < ActiveModel::Serializer
      attributes(
        :name,
        :wrapup_video_id,
        :login_required,
        :properties,
        :new_name,
        :family_name,
        :serialized_at,
        :hide_within_course,
        :published_state,
        :instruction_type,
        :instructor_audience,
        :participant_audience,
        :seeding_key
      )

      # The "seeded_from" property is set by the seeding process; we don't need
      # to include it in the serialization.
      attribute :properties do
        object.properties.except("seeded_from").sort.to_h
      end

      # A simple field to track when the script was most recently serialized.
      # This will be set by levelbuilder whenever the script is saved, and then
      # read by the seeding process on other environments and persisted to the
      # `seeded_from` property on Unit objects. Currently used by the PDF
      # generation logic to identify when a script is actually being updated,
      # but could easily be used by other business logic that has similar
      # versioning concerns.
      def serialized_at
        Time.now.getutc
      end

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LessonGroupSerializer < ActiveModel::Serializer
      attributes(
        :key,
        :user_facing,
        :position,
        :properties,
        :seeding_key
      )

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LessonSerializer < ActiveModel::Serializer
      attributes(
        :key,
        :name,
        :absolute_position,
        :lockable,
        :has_lesson_plan,
        :relative_position,
        :properties,
        :seeding_key
      )

      def properties
        # sort properties hash by key
        object.properties.sort.to_h
      end

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LessonActivitySerializer < ActiveModel::Serializer
      attributes(
        :key,
        :position,
        :properties,
        :seeding_key
      )

      def properties
        # sort properties hash by key
        object.properties.sort.to_h
      end

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class ActivitySectionSerializer < ActiveModel::Serializer
      attributes(
        :key,
        :position,
        :properties,
        :seeding_key
      )

      def properties
        # sort properties hash by key
        object.properties.sort.to_h
      end

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class ScriptLevelSerializer < ActiveModel::Serializer
      attributes(
        :chapter,
        :position,
        :activity_section_position,
        :assessment,
        :properties,
        :bonus,
        :seeding_key,
        :level_keys
      )

      def assessment
        !!object.assessment
      end

      def properties
        # sort properties hash by key
        object.properties.sort.to_h
      end

      def bonus
        !!object.bonus
      end

      def seeding_key
        # Just in case the data stored in the level_keys property is out of sync somehow,
        # don't use that data during serialization.
        object.seeding_key(@scope[:seed_context], use_existing_level_keys: false)
      end

      def level_keys
        # We store this as a property in the database to allow for efficient ScriptLevel lookups
        # when seeding LevelsScriptLevels.
        # Just in case the data stored in the level_keys property is out of sync somehow,
        # don't use that data during serialization.
        object.get_level_keys(@scope[:seed_context], false)
      end
    end

    class LevelsScriptLevelSerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context], use_existing_level_keys: false)
      end
    end

    class ResourceSerializer < ActiveModel::Serializer
      attributes :name, :url, :key, :properties, :seeding_key

      def properties
        object.properties.sort.to_h
      end

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LessonsResourceSerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class ScriptsResourceSerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class VocabularySerializer < ActiveModel::Serializer
      attributes :key, :word, :definition, :properties, :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LessonsVocabularySerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class JitPlConceptsLessonSerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LessonsProgrammingExpressionSerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class ObjectiveSerializer < ActiveModel::Serializer
      attributes :key, :properties, :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class ObjectivesScriptLevelSerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context], use_existing_level_keys: false)
      end
    end

    class LessonsStandardSerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LessonsOpportunityStandardSerializer < ActiveModel::Serializer
      attributes :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class RubricSerializer < ActiveModel::Serializer
      attributes :level_name, :s3_config_dir, :seeding_key

      def level_name
        object.level&.name
      end

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LearningGoalSerializer < ActiveModel::Serializer
      attributes :key, :position, :learning_goal, :ai_enabled, :tips, :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end

    class LearningGoalEvidenceLevelSerializer < ActiveModel::Serializer
      attributes :understanding, :teacher_description, :ai_prompt, :seeding_key

      def seeding_key
        object.seeding_key(@scope[:seed_context])
      end
    end
  end
end
