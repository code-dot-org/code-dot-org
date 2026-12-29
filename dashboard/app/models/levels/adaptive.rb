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
# Curriculum entry point for one adaptive pathway. Holds only the pathway's ID;
# the content is a JSON file under dashboard/config/level_content/adaptive.
class Adaptive < Level
  serialized_attrs %w(
    adaptive_id
  )

  PROJECT_STEP_ID = 'project'.freeze

  AI_METRIC_NOTIFICATION_TYPES = {
    'aiTutorVersionActionAccept' => 'accepted',
    'aiTutorVersionActionReject' => 'rejected',
  }.freeze

  # What a level made with only a name points at, until the author picks
  # content in the editor.
  DEFAULT_ADAPTIVE_ID = 'sample'.freeze

  has_many :adaptive_pathway_levels, -> {order(:position)}, foreign_key: :adaptive_level_id, inverse_of: :adaptive_level, dependent: :delete_all
  has_many :pathway_levels, through: :adaptive_pathway_levels, source: :level

  scope :with_content, ->(adaptive_id) {where("levels.properties->>'$.adaptive_id' = ?", adaptive_id)}

  validates :adaptive_id, presence: true
  validate :adaptive_content_exists

  # Seeding and pathway file edits skip this; LevelLoader and AdaptivePathwaysController sync those.
  after_save :setup_pathway_levels

  def self.setup_pathway_levels_for(levels)
    levels.each(&:setup_pathway_levels)
  end

  def setup_pathway_levels
    rows = pathway_level_rows
    columns = %w(kind step_id level_id position)
    return if adaptive_pathway_levels.reload.map {|row| row.attributes.slice(*columns)} == rows

    transaction(requires_new: true) do
      AdaptivePathwayLevel.where(adaptive_level_id: id).delete_all
      AdaptivePathwayLevel.import!(rows.map {|row| AdaptivePathwayLevel.new(row.merge('adaptive_level_id' => id))}) if rows.any?
    end
    adaptive_pathway_levels.reset
  end

  # The lesson editor's quick create sends a name and a type alone.
  def self.create_from_level_builder(params, level_params)
    create!(
      level_params.reverse_merge(adaptive_id: DEFAULT_ADAPTIVE_ID).merge(
        user: params[:user],
        game: Game.adaptive,
        level_num: 'custom',
      )
    )
  end

  def uses_lab2?
    true
  end

  def enable_scrolling?
    true
  end

  # The served pathway for this level, or nil when its file is missing.
  def content
    AdaptiveContent.load(adaptive_id)
  end

  # The step with `step_id`, or nil; `project` finds the project screen's step.
  def find_step(step_id)
    pathway = content
    return nil unless pathway
    step = steps(pathway).find {|s| s['id'] == step_id}
    return step if step
    return nil unless step_id == PROJECT_STEP_ID
    {'id' => PROJECT_STEP_ID, 'kind' => 'level', 'level' => pathway.dig('project', 'templateLevel')}
  end

  # Level step id => Level, leaving out steps whose level does not exist.
  def step_levels
    names = step_level_names
    levels = lab2_levels(names.values)
    names.filter_map {|step_id, name| [step_id, levels[name]] if levels[name]}.to_h
  end

  # A student's progress on this pathway in one unit: each step's row, with
  # each level step's UserLevel merged on top. Reads only.
  def progress_json(user_id:, script_id:)
    user_level = UserLevel.find_by(user_id: user_id, level_id: id, script_id: script_id)
    rows = user_level&.user_adaptive_steps || []
    steps = rows.filter_map {|row| (entry = row.step_json) && [row.step_id, entry]}.to_h
    steps.merge!(level_step_progress(user_id, script_id)) {|_step_id, entry, progress| entry.merge(progress)}
    {'steps' => steps}
  end

  # How many of the tutor's proposed changes the user accepted and rejected
  # in this pathway's level steps in one unit, as their chats logged them.
  def ai_metrics(user_id:, script_id:)
    type = Arel.sql("aichat_event->>'$.notificationType'")
    counts = AichatEvent.
      where(user_id: user_id, script_id: script_id, level_id: step_levels.values.map(&:id).uniq).
      where("#{type} IN (?)", AI_METRIC_NOTIFICATION_TYPES.keys).
      group(type).
      count
    AI_METRIC_NOTIFICATION_TYPES.to_h {|notification_type, key| [key, counts[notification_type] || 0]}
  end

  def sharing_levels
    Adaptive.order(:name).select {|level| level.adaptive_id == adaptive_id}
  end

  # The level whose channel is each student's pathway project.
  def pathway_template_level_name
    project = content&.dig('project')
    name = project.is_a?(Hash) ? project['templateLevel'] : nil
    name.is_a?(String) ? name : nil
  end

  def summarize_for_lab2_properties(script, script_level = nil, current_user = nil, unit_group_unit: nil)
    properties = super
    pathway = content
    properties[:pathway] = pathway && with_level_properties(pathway) do |level|
      level.summarize_for_lab2_properties(script, nil, current_user)
    end
    properties
  end

  # Only the file's existence is checked. Content saved from the pathway
  # editor is checked in the browser; the repo's files are checked in CI.
  private def adaptive_content_exists
    return if adaptive_id.blank?
    return if AdaptiveContent.exist?(adaptive_id)
    errors.add(:adaptive_id, "has no content file under #{AdaptiveContent.content_dir}")
  end

  # A copy of `pathway` with each referenced level's properties (inlined under
  # `levelProperties`) and each referenced video's URLs (inlined as `src`,
  # `download`, `thumbnail`) resolved. The cached pathway is not touched.
  # Unknown level names, and levels that do not run on Lab2, pass through
  # unresolved so the client can report them.
  private def with_level_properties(pathway)
    names = [pathway.dig('project', 'templateLevel'), *level_steps(pathway).map {|step| step['level']}]
    levels = lab2_levels(names)

    video_keys = video_steps(pathway).filter_map {|step| step['videoKey']}.uniq
    videos = Video.where(key: video_keys).index_by(&:key)

    resolve = lambda do |checkpoint|
      next checkpoint unless checkpoint.is_a?(Hash) && checkpoint['steps'].is_a?(Array)
      checkpoint.merge(
        'steps' => checkpoint['steps'].map do |step|
          if level_step?(step)
            level = levels[step['level']]
            level ? step.merge('levelProperties' => yield(level)) : step
          elsif video_step?(step)
            video = videos[step['videoKey']]
            next step unless video
            step.merge(
              'src' => video.youtube_url,
              'download' => video.download,
              'thumbnail' => video.thumbnail_url
            )
          else
            step
          end
        end
      )
    end

    resolved = pathway.dup
    if pathway['project'].is_a?(Hash)
      level = levels[pathway.dig('project', 'templateLevel')]
      resolved['project'] = level ? pathway['project'].merge('levelProperties' => yield(level)) : pathway['project']
    end
    if pathway['checkpoints'].is_a?(Array)
      resolved['checkpoints'] = pathway['checkpoints'].map(&resolve)
    end
    if pathway.dig('finish', 'checkpoint').is_a?(Hash)
      resolved['finish'] = pathway['finish'].merge('checkpoint' => resolve.call(pathway['finish']['checkpoint']))
    end
    resolved
  end

  # Every checkpoint's steps, the finish checkpoint's last.
  private def steps(pathway)
    checkpoints = pathway['checkpoints'].is_a?(Array) ? pathway['checkpoints'] : []
    finish = pathway.dig('finish', 'checkpoint')
    checkpoints += [finish] if finish.is_a?(Hash)
    checkpoints.flat_map do |checkpoint|
      steps = checkpoint.is_a?(Hash) ? checkpoint['steps'] : nil
      steps.is_a?(Array) ? steps.select {|step| step.is_a?(Hash)} : []
    end
  end

  # Step id => progress, for each level step the user has a UserLevel on.
  private def level_step_progress(user_id, script_id)
    levels = step_levels
    user_levels = UserLevel.where(user_id: user_id, script_id: script_id, level_id: levels.values.map(&:id)).index_by(&:level_id)
    levels.filter_map do |step_id, level|
      user_level = user_levels[level.id]
      next unless user_level
      [step_id, {'status' => user_level.passing? ? 'complete' : 'started', 'timeSpent' => user_level.time_spent || 0}]
    end.to_h
  end

  # Level step id => level name, the project's step included as find_step sees it.
  private def step_level_names
    pathway = content
    return {} unless pathway
    names = level_steps(pathway).to_h {|step| [step['id'], step['level']]}
    template = pathway['project'].is_a?(Hash) ? pathway['project']['templateLevel'] : nil
    if template.is_a?(String) && steps(pathway).none? {|step| step['id'] == PROJECT_STEP_ID}
      names[PROJECT_STEP_ID] = template
    end
    names
  end

  # Level steps in pathway order, then the template; a name with no level is left out.
  private def pathway_level_rows
    pathway = content
    return [] unless pathway
    entries = level_steps(pathway).map {|step| [AdaptivePathwayLevel::ADAPTIVE_STEP, step['id']&.to_s, step['level']]}
    template = pathway['project'].is_a?(Hash) ? pathway['project']['templateLevel'] : nil
    entries << [AdaptivePathwayLevel::ADAPTIVE_TEMPLATE, nil, template] if template.is_a?(String)
    level_ids = Level.where(name: entries.map(&:last).uniq).pluck(:name, :id).to_h
    entries.
      filter_map {|kind, step_id, name| level_ids[name] && [kind, step_id, level_ids[name]]}.
      uniq {|kind, _step_id, level_id| [kind, level_id]}.
      each_with_index.map do |(kind, step_id, level_id), position|
        {'kind' => kind, 'step_id' => step_id, 'level_id' => level_id, 'position' => position}
      end
  end

  private def level_steps(pathway)
    steps(pathway).select {|step| level_step?(step)}
  end

  # The named levels the step player can play, by name. A classic level
  # (one that does not run on Lab2) is left out, as if it were unknown.
  private def lab2_levels(names)
    Level.where(name: names.compact.uniq).select(&:uses_lab2?).index_by(&:name)
  end

  private def video_steps(pathway)
    steps(pathway).select {|step| video_step?(step)}
  end

  private def level_step?(step)
    step.is_a?(Hash) && step['kind'] == 'level' && step['level'].is_a?(String)
  end

  private def video_step?(step)
    step.is_a?(Hash) && step['kind'] == 'video' && step['videoKey'].is_a?(String)
  end
end
