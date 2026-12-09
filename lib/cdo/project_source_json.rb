require 'cdo/project_json'

# Manipulate Source JSON for projects
class ProjectSourceJson
  def initialize(source_string)
    @parsed_json = ProjectJson.parse(source_string)
  rescue JSON::ParserError
    @unparseable = true
  end

  def each_animation
    return unless animation_manifest?
    @parsed_json['animations']['orderedKeys'].each do |key|
      yield @parsed_json['animations']['propsByKey'][key].merge({'key' => key})
    end
  end

  def set_animation_version(key, version)
    @parsed_json['animations']['propsByKey'][key]['version'] = version
  end

  def to_json(*_args)
    raise "Can't convert unparseable body to JSON" if @unparseable
    ProjectJson.generate(@parsed_json)
  end

  def animation_manifest?
    !!@parsed_json &&
      @parsed_json['animations'] &&
      @parsed_json['animations']['orderedKeys'] &&
      @parsed_json['animations']['propsByKey']
  end

  def in_restricted_share_mode?
    !!@parsed_json && @parsed_json['inRestrictedShareMode']
  end
end
