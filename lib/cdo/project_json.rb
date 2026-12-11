require 'json'
require 'dynamic_config/dcdo'

# Reads and writes the JSON of a project's saved files. Blockly saves each
# block of a stack inside the block above it, under `next` and `block`, so a
# stack of 50 blocks nests deeper than JSON's default limit of 100.
module ProjectJson
  MAX_DEPTH = 999

  def self.max_depth
    DCDO.get('share_filtering_blockly_json_max_depth', MAX_DEPTH)
  end

  # @raise [JSON::NestingError] when the JSON nests deeper than max_depth.
  def self.parse(string)
    JSON.parse(string, max_nesting: max_depth)
  end

  # @raise [JSON::NestingError] when the object nests deeper than max_depth.
  def self.generate(object)
    JSON.generate(object, max_nesting: max_depth)
  end
end
