# == Schema Information
#
# Table name: levels
#
#  id                    :integer          not null, primary key
#  game_id               :integer
#  name                  :string(255)      not null
#  created_at            :datetime
#  updated_at            :datetime
#  level_num             :string(255)
#  ideal_level_source_id :bigint           unsigned
#  user_id               :integer
#  properties            :text(4294967295)
#  type                  :string(255)
#  md5                   :string(255)
#  published             :boolean          default(FALSE), not null
#  notes                 :text(65535)
#  audit_log             :text(65535)
#
# Indexes
#
#  index_levels_on_game_id    (game_id)
#  index_levels_on_level_num  (level_num)
#  index_levels_on_name       (name)
#  index_levels_on_type       (type)
#

require 'cdo/shared_constants'

class Level < ApplicationRecord
  export_to_analytics

  data_classification(
    id: :public,
    game_id: :public,
    name: :public,
    created_at: :public,
    updated_at: :public,
    level_num: :public,
    ideal_level_source_id: :public,
    user_id: :confidential,
    properties: :public,
    type: :public,
    md5: :public,
    published: :public,
    notes: :public,
    audit_log: :public,
  )

  include SharedConstants
  include Levels::LevelsWithinLevels

  belongs_to :game, optional: true
  has_and_belongs_to_many :concepts
  has_and_belongs_to_many :script_levels
  belongs_to :ideal_level_source, class_name: "LevelSource", optional: true # "see the solution" link uses this
  belongs_to :user, optional: true
  has_one :level_concept_difficulty, dependent: :destroy
  has_many :level_sources
  has_many :hint_view_requests
  has_many :rubrics, dependent: :destroy
  has_many :adaptive_pathway_memberships, class_name: 'AdaptivePathwayLevel', dependent: :delete_all
  has_many :adaptive_pathways, -> {distinct}, through: :adaptive_pathway_memberships, source: :adaptive_level

  scope :with_ai_tutor_available, (lambda do
    where("levels.properties->>'$.ai_tutor_available' = 'true'").or(
      where("JSON_LENGTH(JSON_EXTRACT(levels.properties, '$.ai_tutor_prompt_settings.answerTypes')) > 0")
    )
  end)

  # scope for levels that require ai chat tools to reasonably function.
  scope :with_essential_ai_chat_tools, -> {where(type: %w[Aichat Weblab2 Adaptive])}

  scope :with_any_ai_chat_tools, -> {with_essential_ai_chat_tools.or(with_ai_tutor_available)}

  # Aichat levels pick their model per level, so only those configured with a
  # US only model count.
  scope :with_us_only_aichat_model, (lambda do
    where(type: 'Aichat').where(
      "levels.properties->>'$.aichat_settings.initialCustomizations.selectedModelId' IN (?)",
      SharedConstants::AI_CHAT_US_ONLY_MODEL_IDS
    )
  end)

  scope :with_essential_us_only_ai_models, (lambda do
    with_us_only_aichat_model.or(where(type: 'Weblab2'))
  end)

  before_validation :strip_name
  before_destroy :remove_empty_script_levels

  validates :name, length: {within: 1..70}
  validate :reject_illegal_chars

  # Together, these validations prevent collisions between level keys, including
  # level keys which differ only by case, between all 3 categories of levels:
  # custom levels, DSLDefined levels, and deprecated blockly levels. For more
  # context on these categories and level keys, see:
  # https://docs.google.com/document/d/1rS1ekCEVU1Q49ckh2S9lfq0tQo-m-G5KJLiEalAzPts/edit
  validates :name, uniqueness: {case_sensitive: false, conditions: -> {where(level_num: ['custom', nil])}}
  validates :level_num, uniqueness: {case_sensitive: true, scope: :game, conditions: -> {where.not(level_num: ['custom', nil])}}

  validate :validate_game, on: [:create, :update]
  validate :name_matches_at_most_one_partition
  validate :name_change_stays_within_partition, on: :update
  validate :non_production_levels_are_immutable_on_levelbuilder
  # prepend: the abort must come before remove_empty_script_levels destroys rows
  before_destroy :non_production_levels_are_immutable_on_levelbuilder, prepend: true

  after_save {Services::LevelFiles.write_custom_level_file(self)}
  after_destroy {Services::LevelFiles.delete_custom_level_file(self)}

  accepts_nested_attributes_for :level_concept_difficulty, update_only: true

  include StiFactory
  include SerializedProperties
  include TextToSpeech

  serialized_attrs %w(
    video_key
    embed
    callout_json
    authored_hints
    instructions_important
    display_name
    map_reference
    reference_links
    name_suffix
    contained_level_names
    project_template_level_name
    hint_prompt_attempts_threshold
    short_instructions
    long_instructions
    dynamic_instructions
    rubric_key_concept
    rubric_performance_level_1
    rubric_performance_level_2
    rubric_performance_level_3
    rubric_performance_level_4
    mini_rubric
    encrypted
    editor_experiment
    teacher_markdown
    bubble_choice_description
    thumbnail_url
    start_libraries
    ai_tutor_available
    offer_browser_tts
    use_secondary_finish_button
    skip_url
    stay_on_level_after_submit
    header_label
    additional_ai_evaluation_instructions
    product_tours
    generate_outline
    generate_supplied_code
  )

  # State the AI lesson generator persisted on this level, merged into
  # ScriptLevel#summarize_for_lesson_edit so the /generate page can
  # re-populate its form. Subclasses with extra generator state override
  # and merge (see Aichat).
  def generate_fields
    {generateOutline: generate_outline, generateSuppliedCode: generate_supplied_code}
  end

  # Everything the levelbuilder generator stores is a generate_* property;
  # students never see those.
  def student_properties
    properties.reject {|key, _| key.start_with?('generate_')}
  end

  # Fix STI routing http://stackoverflow.com/a/9463495
  def self.model_name
    self < Level ? Level.model_name : super
  end

  # https://github.com/rails/rails/issues/3508#issuecomment-29858772
  # Include type in serialization.
  def serializable_hash(options = nil)
    super.merge 'type' => type
  end

  # Rails won't natively assign one-to-one association attributes for
  # us, even though we've specified accepts_nested_attributes_for above.
  # So, we must do it manually.
  def assign_attributes(new_attributes)
    attributes = new_attributes.stringify_keys

    concept_difficulty_attributes = attributes.delete('level_concept_difficulty')
    if concept_difficulty_attributes
      assign_nested_attributes_for_one_to_one_association(
        :level_concept_difficulty,
        concept_difficulty_attributes
      )
    end
    super(attributes)
  end

  def related_videos
    ([game.intro_video, specified_autoplay_video] + concepts.map(&:related_video)).compact.uniq
  end

  def specified_autoplay_video
    @@specified_autoplay_video ||= {}
    @@specified_autoplay_video[video_key + ":" + I18n.locale.to_s] ||= Video.current_locale.find_by_key(video_key) unless video_key.nil?
  end

  def summarize_concepts
    concepts.pluck(:name).map {|c| "'#{c}'"}.join(', ')
  end

  def summarize_concept_difficulty
    (level_concept_difficulty.try(:serializable_hash) || {}).to_json
  end

  def complete_toolbox(type)
    "<xml id='toolbox' style='display: none;'>#{toolbox(type)}</xml>"
  end

  # Overriden by different level types.
  def toolbox(type)
  end

  def spelling_bee?
    try(:skin) == 'letters'
  end

  def unplugged?
    game&.unplugged?
  end

  def finishable?
    !unplugged?
  end

  def enable_scrolling?
    is_a?(Blockly)
  end

  def enable_examples?
    is_a?(Blockly)
  end

  # Overriden by different level types.
  def self.start_directions
  end

  # Overriden by different level types.
  def self.step_modes
  end

  # Overriden by different level types.
  def self.flower_types
  end

  # Overriden by different level types.
  def self.palette_categories
  end

  # Custom levels are built in levelbuilder. Legacy levels are defined in .js.
  # All custom levels will have a 'custom' level_num, except for DSLDefined levels.
  def custom?
    level_num == 'custom' || is_a?(DSLDefined)
  end

  UI_TEST_NAME_PREFIX = 'ui test '.freeze

  # Whether the level name falls into the UI test partition.
  # See dashboard/config/PARTITIONS.md.
  def self.ui_test_partition_name?(name)
    name.to_s.downcase.start_with?(UI_TEST_NAME_PREFIX)
  end

  def ui_test?
    Level.ui_test_partition_name?(name)
  end

  # Whether the level name falls into the standalone project partition.
  # See dashboard/config/PARTITIONS.md.
  def self.standalone_partition_name?(name)
    Policies::StandaloneProjects.partition_name?(name)
  end

  def should_localize?
    custom? && !I18n.en?
  end

  def available_callouts(script_level)
    if custom?
      if callout_json.present?
        callouts_i18n = should_localize? ? I18n.t(name, scope: %i[data callouts], default: {}).with_indifferent_access : {}

        return JSON.parse(callout_json).map do |callout_definition|
          Callout.new(
            element_id: callout_definition['element_id'],
            localization_key: callout_definition['localization_key'],
            callout_text: callouts_i18n[callout_definition['localization_key']] || callout_definition['callout_text'],
            qtip_config: callout_definition['qtip_config'].try(:to_json),
            on: callout_definition['on']
          )
        end
      end
    elsif script_level
      # Legacy levels have callouts associated with the ScriptLevel, not Level.
      return script_level.callouts
    end
    []
  end

  # Input: xml level file definition
  # Output: Hash of level properties
  def load_level_xml(xml_node)
    hash = JSON.parse(xml_node.xpath('//../config').first.text)
    begin
      encrypted_properties = hash.delete('encrypted_properties')
      encrypted_notes = hash.delete('encrypted_notes')
      if encrypted_properties
        hash['properties'] = Encryption.decrypt_object(encrypted_properties)
      end
      if encrypted_notes
        hash['notes'] = Encryption.decrypt_object(encrypted_notes)
      end
    rescue Encryption::KeyMissingError
      raise if rack_env?(:production)
      puts "WARNING: level '#{name}' not seeded properly due to missing CDO.properties_encryption_key"
    end
    hash
  end

  def should_allow_pairing?(current_script_id)
    if type == "LevelGroup"
      return false
    end

    # A level could have multiple parents. Find the one associated with the current script.
    current_parent = parent_levels.find do |parent|
      parent.script_levels.find do |script|
        script&.script_id == current_script_id
      end
    end

    current_parent&.type != "LevelGroup"
  end

  def to_xml(options = {})
    builder = Nokogiri::XML::Builder.new do |xml|
      xml.send(type) do
        xml.config do
          hash = serializable_hash(include: :level_concept_difficulty).deep_dup
          hash = filter_level_attributes(hash)
          if encrypted?
            hash['encrypted_properties'] = Encryption.encrypt_object(hash.delete('properties'))
            hash['encrypted_notes'] = Encryption.encrypt_object(hash.delete('notes'))
          end
          xml.cdata(JSON.pretty_generate(hash.as_json))
        end
      end
    end
    builder.to_xml(PRETTY_PRINT)
  end

  PRETTY_PRINT = {save_with: Nokogiri::XML::Node::SaveOptions::NO_DECLARATION | Nokogiri::XML::Node::SaveOptions::FORMAT}

  def self.pretty_print_xml(xml_string)
    xml = Nokogiri::XML(xml_string, &:noblanks)
    xml.serialize(PRETTY_PRINT).strip
  end

  def filter_level_attributes(level_hash)
    %w(name id updated_at type solution_level_source_id ideal_level_source_id md5).each {|field| level_hash.delete field}
    level_hash.compact!
    level_hash
  end

  def report_bug_url(request)
    message = "Bug in Level #{name}\n#{request.url}\n#{request.user_agent}\n"
    "https://support.code.org/hc/en-us/requests/new?&tf_description=#{CGI.escape(message)}"
  end

  # Overriden in subclasses, provides a summary for rendering thumbnails on the
  # lesson extras page
  def summarize_as_bonus(unit_group_unit: nil)
    {}
  end

  TYPES_WITHOUT_IDEAL_LEVEL_SOURCE = [
    'Adaptive', # no ideal solution
    'Aichat', # no ideal solution
    'Ailab', # no ideal solution
    'Applab', # freeplay
    'Bounce', # no ideal solution
    'ContractMatch', # dsl defined, covered in dsl
    'CurriculumReference', # no user submitted content
    'Dancelab', # no ideal solution
    'DSLDefined', # dsl defined, covered in dsl
    'EvaluationMulti', # unknown
    'External', # dsl defined, covered in dsl
    'ExternalLink', # no user submitted content
    'Fish', # no ideal solution
    'FreeResponse', # no ideal solution
    'FrequencyAnalysis', # widget
    'Flappy', # no ideal solution
    'Gamelab', # freeplay
    'GoBeyond', # unknown
    'Javalab', # no ideal solution
    'Level', # base class
    'LevelGroup', # dsl defined, covered in dsl
    'Map', # no user submitted content
    'Match', # dsl defined, covered in dsl
    'Multi', # dsl defined, covered in dsl
    'Music', # no ideal solution
    'BubbleChoice', # dsl defined, covered in dsl
    'NetSim', # widget
    'Odometer', # widget
    'Panels', # no ideal solution
    'Pixelation', # widget
    'Poetry', # no ideal solution
    'PublicKeyCryptography', # widget
    'Pythonlab', # no ideal solution
    'Quiz', # no ideal solution
    'ScriptCompletion', # unknown
    'Sketchlab', # no ideal solution
    'StandaloneVideo', # no user submitted content
    'TextCompression', # widget
    'TextMatch', # dsl defined, covered in dsl
    'Unplugged', # no solutions
    'Vigenere', # widget
    'Weblab', # no ideal solution
    'Weblab2', # no ideal solution
    'Widget', # widget
  ].freeze
  TYPES_WITH_IDEAL_LEVEL_SOURCE = %w(
    Artist
    Blockly
    Calc
    Craft
    Eval
    Grid
    GamelabJr
    Karel
    Maze
    Studio
    StudioEC
    StarWarsGrid
  ).freeze

  def self.where_we_want_to_calculate_ideal_level_source
    where.not(type: TYPES_WITHOUT_IDEAL_LEVEL_SOURCE).
      where(ideal_level_source_id: nil).
      to_a.reject {|level| level.try(:free_play)}
  end

  def calculate_ideal_level_source_id
    ideal_level_source =
      level_sources.
        includes(:activities).
        max_by {|level_source| level_source.activities.where("test_result >= #{Activity::FREE_PLAY_RESULT}").count}

    update_attribute(:ideal_level_source_id, ideal_level_source.id) if ideal_level_source
  end

  def self.find_by_key(key)
    # this is the key used in the script files, as a way to uniquely
    # identify a level that can be defined by the .level file or in a
    # blockly levels.js. for example, from hourofcode.script:
    # level 'blockly:Maze:2_14'
    # level 'scrat 16'
    find_by(key_to_params(key))
  end

  def self.key_to_params(key)
    if key.start_with?('blockly:')
      _, game_name, level_num = key.split(':')
      {game_id: Game.by_name(game_name), level_num: level_num}
    else
      {name: key}
    end
  end

  # Returns whether this level is backed by a channel, whose id may
  # be passed to the client, typically to save and load user progress
  # on that level.
  def channel_backed?
    return false if try(:is_project_level)
    free_response_upload = is_a?(FreeResponse) && allow_user_uploads
    dance_party_free_play = is_a?(Dancelab) && (try(:free_play?) || try(:uses_lab2?))
    project_template_level.present? || free_response_upload || game.channel_backed? || dance_party_free_play
  end

  # Whether a Lab2 client loads and saves a project for this level. A level
  # whose code the user can never change has nothing to save.
  def uses_projects?
    return true if try(:is_project_level)
    return false if predict_level? && properties.dig('predict_settings', 'codeEditableAfterSubmit').blank?
    channel_backed?
  end

  def key
    if level_num == 'custom' || level_num.nil?
      name
    else
      ["blockly", game.name, level_num].join(':')
    end
  end

  def strip_name
    self.name = name.to_s.strip unless name.nil?
  end

  def reject_illegal_chars
    if name&.match /[^A-Za-z0-9 !"&'()+,\-.:=?_|]/
      msg = "\"#{name}\" may only contain letters, numbers, spaces, " \
      "and the following characters: !\"&'()+,-.:=?_|"
      errors.add(:name, msg)
    end
  end

  # Renaming into another partition moves the level's definition file to
  # another tree, changing which environments seed it. Refuse while a
  # script references the level, or while it is attached to another level as a
  # parent or child (contained level, project template, LevelGroup/BubbleChoice
  # sublevel), since parent and child must stay in one partition. See
  # dashboard/config/PARTITIONS.md.
  def name_change_stays_within_partition
    return unless name_changed?
    return if Policies::LevelFiles.same_partition?(name, name_was)
    return unless script_levels.exists? || parent_levels.exists? || child_levels.exists?
    errors.add(:name, "cannot be renamed into another partition (\"UI Test \", standalone project, or production) while the level is used by a script or another level")
  end

  # UI test and standalone project levels are engineering-owned: developers
  # author them locally, and their definition files live under
  # dashboard/test/ui/config and dashboard/config/standalone_projects, trees the
  # daily content push from the levelbuilder environment must never modify.
  # Refuse to save or destroy these levels from its web application, while
  # allowing them to be modified by the seed task. The throw halts a destroy and
  # is harmless during validation. See dashboard/config/PARTITIONS.md.
  def non_production_levels_are_immutable_on_levelbuilder
    return unless immutable_on_levelbuilder?
    errors.add(
      :base,
      'UI test and standalone project levels cannot be changed on levelbuilder; ' \
        'they are maintained by engineers.'
    )
    throw :abort
  end

  # Standalone levels cannot be modified on levelbuilder.
  def immutable_on_levelbuilder?
    return false unless rack_env?(:levelbuilder) && CDO.running_web_application?
    [name, name_was].any? {|n| Level.ui_test_partition_name?(n) || Level.standalone_partition_name?(n)}
  end

  def name_matches_at_most_one_partition
    return unless Level.ui_test_partition_name?(name) && Level.standalone_partition_name?(name)
    errors.add(
      :name,
      'may match only one partition rule: "UI Test ..." or standalone project ("New ... Project", "... Subproject"); drop one of the markers'
    )
  end

  # Uses specific knowledge of how the key method is implemented in hopes of
  # preventing any levels for which we can't compute a key.
  def validate_game
    unless ['custom', nil].include?(level_num) || game
      errors.add(:game, 'required for non-custom levels in order to compute level key')
    end
  end

  def log_changes(user = nil)
    return unless changed?

    log = JSON.parse(audit_log || "[]")

    # gather all field changes; if the properties JSON blob is one of the things
    # that changed, rather than including just 'properties' in the list, include
    # all of those attributes within properties that changed.
    latest_changes = changed.dup
    if latest_changes.include?('properties') && changed_attributes['properties']
      latest_changes.delete('properties')
      changed_attributes['properties'].each do |key, value|
        latest_changes.push(key) unless properties[key] == value
      end
    end

    entry = {
      changed_at: Time.now,
      changed: latest_changes
    }
    unless user.nil?
      entry[:changed_by_id] = user.id
      entry[:changed_by_email] = user.email
    end
    log.push(entry)

    # Because this ever-growing log is stored in a limited column and because we
    # will tend to care a lot less about older entries than newer ones, we will
    # here drop older entries until this log gets down to a reasonable size
    log.shift while JSON.dump(log).length >= 65535

    self.audit_log = JSON.dump(log)
  end

  def remove_empty_script_levels
    script_levels.each do |script_level|
      if script_level.levels.length == 1 && script_level.levels[0] == self
        script_level.destroy
      end
    end
  end

  def self.cache_find(id)
    Unit.cache_find_level(id)
  end

  def icon
  end

  # Level are either activity levels (default) or concept levels
  # An activity level is a one where a student has to complete an activity / puzzle.
  # - This includes programming levels, widget levels, unplugged activities, assessment levels, etc.
  # - These get circular progress bubbles
  # A concept level is one that introduces or discusses a concept.
  # - This includes video levels, external HTML levels, and map levels.
  # - These get diamond progress bubbles
  def concept_level?
    false
  end

  # Programming levels are levels where students write code.
  # These are the lab types that support programming used in 6-12th grade curriculum.
  def upper_grades_programming_level?
    %w(Applab Gamelab Javalab Pythonlab Weblab Music).include?(type)
  end

  # Currently only Web Lab, Game Lab and App Lab levels can have teacher feedback
  def can_have_feedback?
    ["Applab", "Gamelab", "Weblab"].include?(type)
  end

  # Currently only Javalab can have code review
  def can_have_code_review?
    ["Javalab"].include?(type)
  end

  # We hide this feature for contained levels because contained levels are currently not
  # editable by students so setting the feedback review_state to keepWorking doesn't make sense.
  def can_have_feedback_review_state?
    contained_levels.empty?
  end

  def display_as_unplugged?
    # Levelbuilders can select if External/
    # Markdown levels should display as Unplugged.
    unplugged? || properties["display_as_unplugged"] == "true"
  end

  def summarize
    {
      level_id: id.to_s,
      type: self.class.to_s,
      name: name,
      display_name: display_name,
      is_validated: validated?,
      can_have_feedback: can_have_feedback?
    }
  end

  def summarize_for_edit
    {
      id: id.to_s,
      type: self.class.to_s,
      name: key,
      updated_at: updated_at.localtime.strftime("%D at %r"),
      owner: user&.name,
      url: "/levels/#{id}/edit",
      icon: icon,
      key: key,
      kind: unplugged? ? LEVEL_KIND.unplugged : LEVEL_KIND.puzzle,
      title: try(:title),
      isUnplugged: display_as_unplugged?,
      isConceptLevel: concept_level?,
      sublevels: try(:sublevels),
      skin: try(:skin),
      videoKey: video_key,
      concepts: summarize_concepts,
      conceptDifficulty: summarize_concept_difficulty
    }
  end

  def summary_for_lesson_plans(unit_group_unit: nil)
    summary = summarize

    %w(title questions answers short_instructions long_instructions markdown teacher_markdown pages reference
       rubric_key_concept rubric_performance_level_1 rubric_performance_level_2 rubric_performance_level_3 rubric_performance_level_4 mini_rubric).each do |key|
      value = properties[key] || try(key)
      summary[key] = value if value
    end
    if video_key
      summary[:video_youtube] = specified_autoplay_video.youtube_url
      summary[:video_download] = specified_autoplay_video.download
    end

    unless contained_levels.empty?
      summary[:contained_levels] = contained_levels.map {|l| l.summary_for_lesson_plans(unit_group_unit: unit_group_unit)}
    end

    summary
  end

  # Overriden by some child classes
  def get_question_text
    long_instructions
  end

  # Used for individual levels in assessments
  def question_summary
    summary = summarize

    %w(title answers).each do |key|
      value = properties[key] || try(key)
      summary[key] = value if value
    end

    summary[:question_text] = get_question_text

    summary
  end

  def uses_droplet?
    false
  end

  def uses_lab2?
    false
  end

  def deprecated?
    false
  end

  # Create a copy of this level named new_name
  # @param [String] new_name
  # @param [String] editor_experiment
  # @raise [ActiveRecord::RecordInvalid] if the new name already is taken.
  def clone_with_name(new_name, editor_experiment: nil)
    level = dup
    # specify :published to make should_write_custom_level_file? return true
    level_params = {name: new_name, published: true}
    level_params[:editor_experiment] = editor_experiment if editor_experiment
    level_params[:audit_log] = [{changed_at: Time.now, changed: ["cloned from #{name.dump}"], cloned_from: name}].to_json
    level.update!(level_params)
    level
  end

  # Create a copy of this level by appending new_suffix to the name, removing
  # any previous suffix from the name first and storing the suffix in
  # name_suffix. If a level with the same name already exists, us that instead
  # of creating a new one.
  #
  # Also, copy over any project template level. If two levels with the same
  # project template level are copied using the same new_suffix, then the new
  # levels should both point to the same new project template level.
  #
  # @param [String] new_suffix The suffix to append to the name of the original
  #   level when choosing a name for the new level, replacing any existing
  #   name_suffix if one exists.
  # @param [String] editor_experiment Optional value to set the
  #   editor_experiment property to on the newly-created level.
  # @param [Boolean] allow_existing Whether to return an existing level if one
  #   with a matching name is found. If false, the suffix will be modified to
  #   make the new name unique.
  def clone_with_suffix(new_suffix, editor_experiment: nil, allow_existing: true)
    # explicitly don't clone blockly levels (will cause a validation failure on non-unique level_num)
    return self if key.start_with?('blockly:')

    # Make sure we don't go over the 70 character limit.
    suffix = new_suffix[0] == '_' ? new_suffix : "_#{new_suffix}"
    max_index = 70 - suffix.length - 1
    prefix = base_name[0..max_index]
    new_name = "#{prefix}#{suffix}"

    level = Level.find_by_name(new_name)
    if level
      return level if allow_existing
      new_name = next_unused_name_for_copy(suffix)
    end

    begin
      level = clone_with_name(new_name, editor_experiment: editor_experiment)

      update_params = {name_suffix: suffix}
      update_params[:editor_experiment] = editor_experiment if editor_experiment

      # Cloning of level group sublevels is handled by
      # LevelGroup.clone_sublevels_with_suffix. In order to be able to customize
      # that cloning logic, we must skip initially cloning child levels here.
      unless is_a? LevelGroup
        child_params_to_update = Level.clone_child_levels(level, new_suffix, editor_experiment: editor_experiment)
        update_params.merge!(child_params_to_update)
      end

      level.update!(update_params)

      # Copy the level_concept_difficulty of the parent level to the new level
      new_lcd = level_concept_difficulty.dup
      level.level_concept_difficulty = new_lcd
      # trigger a save to rewrite the custom level file
      level.save!

      level
    rescue Exception => exception
      raise exception, "Failed to clone Level #{name.inspect} as #{new_name.inspect}. Message:\n#{exception.message}", exception.backtrace
    end
  end

  COPY_SUFFIX_LENGTH = 8 # '_copy999'.length

  # Returns the first level name of the form "<base_name>_copy<num>_<suffix>" which
  # is not already used by another level.
  # @param [String] suffix
  def next_unused_name_for_copy(suffix)
    # Make sure we don't go over the 70 character limit.
    max_index = 70 - COPY_SUFFIX_LENGTH - suffix.length - 1
    prefix = base_name[0..max_index]

    i = 1
    loop do
      new_name = "#{prefix}_copy#{i}#{suffix}"
      level = Level.find_by_name(new_name)
      return new_name unless level
      i += 1
    end
  end

  def age_13_required?
    false
  end

  def show_help_and_tips_in_level_editor?
    (uses_droplet? || is_a?(Blockly) || is_a?(Weblab) || is_a?(Ailab) || is_a?(Javalab)) &&
      !(is_a?(NetSim) || is_a?(GamelabJr) || is_a?(Dancelab) || is_a?(BubbleChoice) || is_a?(Music))
  end

  def localized_teacher_markdown
    if should_localize?
      I18n.t(
        name,
        scope: [:data, "teacher_markdown"],
        default: properties['teacher_markdown'],
        smart: true
      )
    else
      properties['teacher_markdown']
    end
  end

  def localized_rubric_property(property)
    if should_localize?
      I18n.t(
        property,
        scope: [:data, :mini_rubric, name],
        default: properties[property],
        smart: true
      )
    else
      properties[property]
    end
  end

  def localized_validations
    if should_localize?
      validations_clone = get_validations.map(&:clone)
      validations_clone.each do |validation|
        validation['message'] = I18n.t(
          validation["key"],
          scope: [:data, :validations, name],
          default: validation["message"],
          smart: true
        )
      end
      validations_clone
    else
      get_validations
    end
  end

  def localized_exemplar_settings
    exemplar = get_exemplar_settings
    if should_localize?
      exemplar_clone = exemplar.clone

      exemplar_clone['validationSuccessMessage'] = I18n.t(
        'validationSuccessMessage',
        scope: [:data, :exemplar, name],
        default: exemplar_clone['validationSuccessMessage'],
        smart: true
      )

      exemplar_clone['validationFailureMessage'] = I18n.t(
        'validationFailureMessage',
        scope: [:data, :exemplar, name],
        default: exemplar_clone['validationFailureMessage'],
        smart: true
      )

      exemplar_clone['playerTitle'] = I18n.t(
        'playerTitle',
        scope: [:data, :exemplar, name],
        default: exemplar_clone['playerTitle'],
        smart: true
      )

      exemplar_clone
    else
      exemplar
    end
  end

  def localized_panels
    if should_localize?
      panels_clone = panels.map(&:clone)
      panels_clone.each do |panel|
        panel['text'] = I18n.t(
          panel["key"],
          scope: [:data, :panels, name],
          default: panel["text"],
          smart: true
        )
      end
      panels_clone
    else
      panels
    end
  end

  # FND-985 Create shared API to get localized level properties.
  def get_localized_property(property_name)
    if should_localize? && try(property_name)
      I18n.t(
        name,
        scope: [:data, property_name],
        default: nil,
        smart: true
      )
    end
  end

  def localized_properties
    return properties unless should_localize?

    properties.each_with_object({}) do |(key, value), i18n|
      i18n[key] = try(:localized_property, key) || get_localized_property(key) || value
    end
  end

  # There's a bit of trickery here. We consider a level to be
  # hint_prompt_enabled for the sake of the level editing experience if any of
  # the scripts associated with the level are hint_prompt_enabled.
  def hint_prompt_enabled?
    script_levels.map(&:script).any?(&:hint_prompt_enabled?)
  end

  def grade_levels
    script_levels.map {|script_level| script_level.script&.get_course_version&.course_offering&.grade_levels}.flatten.compact.uniq.join(', ')
  end

  # Define search filter fields
  def self.search_options
    {
      levelOptions: [
        ['All types', ''],
        *LevelsController::LEVEL_CLASSES.map {|x| [x.name, x.name]}.push(['Blockly', 'Blockly']).sort_by {|a| a[0]}
      ],
      scriptOptions: [
        ['All scripts', ''],
        *Unit.all_scripts.pluck(:name, :id).sort_by {|a| a[0]}
      ],
      ownerOptions: [
        ['Any owner', ''],
        *Level.joins(:user).distinct.pluck('users.name, users.id').select {|a| a[0].present? && a[1].present?}.sort_by {|a| a[0]}
      ]
    }
  end

  def get_level_for_progress(student = nil, script = nil)
    return self if predict_level?
    # https://github.com/code-dot-org/code-dot-org/blob/staging/dashboard/app/views/levels/_contained_levels.html.haml#L1
    # We only display our first contained level, display progress for that level.
    contained_levels.first || self
  end

  # The levels that may hold this level's progress, in priority order.
  def levels_for_progress
    return [self, contained_levels.first] if predict_level? && !contained_levels.empty?
    [contained_levels.first || self]
  end

  def summarize_for_lesson_show(can_view_teacher_markdown)
    teacher_markdown_for_display = localized_teacher_markdown if can_view_teacher_markdown
    {
      name: name,
      id: id.to_s,
      icon: icon,
      type: type,
      isConceptLevel: concept_level?,
      longInstructions: long_instructions,
      shortInstructions: short_instructions,
      videos: related_videos.map(&:summarize),
      mapReference: map_reference,
      referenceLinks: reference_links,
      teacherMarkdown: teacher_markdown_for_display,
      videoOptions: specified_autoplay_video&.summarize(false),
      containedLevels: contained_levels.map {|l| l.summarize_for_lesson_show(can_view_teacher_markdown)},
      status: SharedConstants::LEVEL_STATUS.not_tried,
      thumbnailUrl: thumbnail_url
    }
  end

  def summarize_for_sublevel_edit
    {
      name: name,
      id: id,
      properties: properties,
      isDslDefined: is_a?(DSLDefined)
    }
  end

  # Summarize the properties for a lab2 level.
  # Called by ScriptLevelsController.level_properties.
  # These properties are usually just the serialized properties for
  # the level, which usually include levelData.  If this level is a
  # StandaloneVideo then we put its properties into levelData.
  def summarize_for_lab2_properties(script, script_level = nil, current_user = nil, unit_group_unit: nil)
    video = specified_autoplay_video&.summarize(false)&.camelize_keys
    properties_camelized = student_properties.camelize_keys
    properties_camelized[:name] = name
    properties_camelized[:id] = id
    properties_camelized[:levelData] = video if video
    properties_camelized[:helpVideos] = related_videos.map(&:summarize)
    properties_camelized[:type] = type
    properties_camelized[:appName] = game&.app
    properties_camelized[:useRestrictedSongs] = game.use_restricted_songs?
    properties_camelized[:usesProjects] = uses_projects?
    properties_camelized[:finishUrl] = script_level.next_level_or_redirect_path_for_user(current_user, unit_group_unit: unit_group_unit) if script_level
    properties_camelized[:baseAssetUrl] = Blockly.base_url
    properties_camelized[:isAssessment] = script_level&.assessment
    properties_camelized[:enableBlocklyKeyboardNavigation] = script&.enable_blockly_keyboard_navigation
    # Enable browser TTS if the script has TTS enabled, or if the level itself has it enabled.
    properties_camelized[:offerBrowserTts] = offer_browser_tts || script&.tts

    if try(:project_template_level).try(:start_sources)
      properties_camelized['templateSources'] = try(:project_template_level).try(:start_sources)
    elsif (level_data = try(:project_template_level).try(:level_data)) && level_data['startSources']
      # Music Lab's sources are part of level_data
      properties_camelized['templateSources'] = try(:project_template_level).try(:level_data)['startSources']
    end

    # Localized properties
    properties_camelized["validations"] = localized_validations if get_validations
    properties_camelized["exemplarSettings"] = localized_exemplar_settings if get_exemplar_settings
    properties_camelized["panels"] = localized_panels if properties_camelized["panels"]
    properties_camelized["longInstructions"] = (get_localized_property("long_instructions") || long_instructions) if properties_camelized["longInstructions"]
    properties_camelized["longInstructionsUntranslated"] = true if untranslated?("long_instructions")
    properties_camelized[:showExemplarLink] = script_level && try(:exemplar_sources).present? && current_user&.verified_instructor?
    is_verified_instructor = current_user&.verified_instructor? || current_user&.permission?(UserPermission::LEVELBUILDER)
    if is_verified_instructor || try(:exemplar_settings)
      # Verified instructors can view exemplars and levelbuilders can edit them, so we include them in the properties
      # for these users.
      # For levels that support exemplar validation or an exemplar music player, we also need to include the exemplar sources.
      properties_camelized[:exemplarSources] = try(:exemplar_sources)
    end
    unless is_verified_instructor
      # Users who are not verified teachers or levelbuilders should not be able to see predict level solutions
      properties_camelized["predictSettings"]&.delete("solution")
      properties_camelized["predictSettings"]&.delete("multipleChoiceAnswers")
    end
    current_parent = get_parent_level_for_script(script&.id)
    properties_camelized[:parentLevelName] = current_parent&.name

    # If there is a rubric for this lesson, show the rubric if it is evaluated on this level or the level's parent.
    # In addition, show the rubric if the evaluation level shares the same project template level as this level.
    # If the level is a sublevel and has a project template level, also show the rubric if the evaluation level has a sublevel
    # with the same project template level.
    # We don't show rubrics on Bubble choice levels, even if the rubric is defined on that level. The rubric will always instead be shown on
    # the children of a bubble choice level.
    rubric_level_id = script_level&.lesson&.rubric&.level_id
    if rubric_level_id
      if (rubric_level_id == id && type != 'BubbleChoice') || rubric_level_id == current_parent&.id
        properties_camelized[:showRubric] = true
      else
        rubric_level = Level.find(rubric_level_id)
        rubric_template_level = rubric_level&.try(:project_template_level)
        rubric_templates_for_sublevels = rubric_level&.try(:sublevels)&.map {|sublevel| sublevel.try(:project_template_level)} || []
        if try(:project_template_level)
          properties_camelized[:showRubric] = (rubric_template_level && rubric_template_level == project_template_level) || rubric_templates_for_sublevels.include?(project_template_level)
        end
      end
    end

    properties_camelized
  end

  def project_type
    return game&.app
  end

  # Returns pair-programming properties for this level and script.
  # Includes :is_navigator if a user_level exists.
  # Lab2 levels only include :pairing_channel_id; non-Lab2 levels may include
  # :pairing_attempt from the driver's latest level source.
  def pairing_properties_for(user, script, camelize_keys: false, user_level: nil)
    return {} unless user

    user_level ||= user.last_attempt(self, script)
    return {} unless user_level

    pairing_properties = {is_navigator: user_level.navigator?}
    return format_pairing_properties_keys(pairing_properties, camelize_keys) unless pairing_properties[:is_navigator]

    driver = user_level.driver
    return format_pairing_properties_keys(pairing_properties, camelize_keys) unless driver

    pairing_properties[:pairing_driver] = driver.name

    unless uses_lab2?
      driver_level_source_id = user_level.driver_level_source_id
      if driver_level_source_id
        pairing_properties[:pairing_attempt] = Rails.application.routes.url_helpers.edit_level_source_path(driver_level_source_id)
        return format_pairing_properties_keys(pairing_properties, camelize_keys)
      end
    end

    pairing_channel_id = driver_pairing_channel_id(driver, script&.id)
    pairing_properties[:pairing_channel_id] = pairing_channel_id if pairing_channel_id
    format_pairing_properties_keys(pairing_properties, camelize_keys)
  end

  # Whether this level has validation for the completion of student work.
  def validated?
    if uses_lab2?
      return get_validations.present?
    end
    properties['validation_code'].present? || properties['success_condition'].present?
  end

  def predict_level?
    return properties.dig('predict_settings', 'isPredictLevel').present?
  end

  # Wrapper around validations property. Some labs override this with derived validations.
  def get_validations
    properties['validations']
  end

  # Some labs override this if starter code isn't block-based.
  def get_starter_code
    properties["start_blocks"]
  end

  def get_exemplar_settings
    properties['exemplar_settings']
  end

  # Ensure that if this is a multiple choice predict level, there is at least one correct answer
  # specified.
  def has_correct_multiple_choice_answer?
    if predict_settings && predict_settings["isPredictLevel"] && predict_settings["questionType"] == 'multipleChoice'
      options = predict_settings["multipleChoiceOptions"]
      answers = predict_settings["solution"]
      unless options && answers && !options.empty? && answers.present?
        errors.add(:predict_settings, 'multiple choice questions must have at least one correct answer')
      end
    end
  end

  def clean_up_predict_settings
    return unless predict_settings
    if !predict_settings["isPredictLevel"]
      # If this is not a predict level, remove any predict settings that may have been set.
      self.predict_settings = {isPredictLevel: false}
    elsif predict_settings["questionType"] == 'multipleChoice'
      # Remove any free response settings if this is a multiple choice question.
      predict_settings.delete("placeholderText")
      predict_settings.delete("freeResponseHeight")
    else
      # Remove any multiple choice settings if this is a free response question.
      predict_settings.delete("multipleChoiceOptions")
    end
  end

  def uses_theme_preference?
    # These are the level types that set and use the theme preference in UserPreferences right now.
    is_a?(Pythonlab) || is_a?(Weblab2) || is_a?(Sketchlab) ||
      ((is_a?(GamelabJr) || is_a?(Ailab)) && uses_lab2?)
  end

  def get_parent_level_for_script(script_id)
    unless script_id
      return
    end
    parent_levels.find do |parent|
      parent.script_levels.find do |script_level|
        script_level&.script_id == script_id
      end
    end
  end

  def summarize_lessons_for_special_level_types
    lessons_from_script_levels = script_levels.map(&:lesson).compact.uniq.map(&:summarize_for_special_level_types)
    lessons_from_parent_script_levels = parent_levels.flat_map(&:script_levels).map(&:lesson).compact.uniq.map(&:summarize_for_special_level_types)
    (lessons_from_script_levels + lessons_from_parent_script_levels).uniq
  end

  private def driver_pairing_channel_id(driver, script_id)
    return unless channel_backed?

    driver_storage_id = driver.user_storage_id
    return unless driver_storage_id

    ChannelToken.find_channel_token(self, driver_storage_id, script_id)&.channel
  end

  private def format_pairing_properties_keys(pairing_properties, camelize_keys)
    return pairing_properties unless camelize_keys

    pairing_properties.transform_keys {|key| key.to_s.camelize(:lower).to_sym}
  end

  # Returns the level name, removing the name_suffix first (if present), and
  # also removing any additional suffixes of the format "_NNNN" which might
  # represent a version year.
  private def base_name
    base_name = name
    base_name = strip_version_year_suffixes(base_name)
    base_name
  end

  # repeatedly strip any version year suffix of the form _NNNN or -NNNN ()e.g. _2017 or -2017)
  # from the input string.
  private def strip_version_year_suffixes(str)
    year_suffix_regex = /^(.*)[_-][0-9]{4}$/
    loop do
      matchdata = str.match(year_suffix_regex)
      break unless matchdata
      str = matchdata.captures.first
    end
    str
  end

  # Read-aloud speaks untranslated text with an English voice, not the page language's.
  # Compares the raw translation: localized_blockly_in_text rewrites embedded block XML.
  private def untranslated?(property)
    original = try(property)
    return false unless should_localize? && original.present?
    translation = unescape_codeblocks(get_localized_property(property))
    translation.nil? || translation == original
  end

  # Unescapes the backticks used to format codeblocks in the given text.
  # @param text [String] the text to unescape.
  # @return [String] the text with unescaped backticks. If the text is nil or empty, it will be returned as is.
  private def unescape_codeblocks(text)
    return text if text.blank?
    text.gsub('\\`', '`')
  end
end
