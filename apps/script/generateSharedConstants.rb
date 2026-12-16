#!/usr/bin/env ruby
#
# This file is used to generate a static JS file containing some of the same
# constants that we have defined in a ruby file. This allows us to ensure that
# we're using the same set of constants in dashboard and apps.
#
require 'json'
require 'active_support/inflector'
require 'active_support/core_ext/hash'
require 'fileutils'
require 'require_all'
require 'ostruct'

require_relative '../../lib/cdo/shared_constants'
require_relative '../../lib/cdo/shared_constants/curriculum/shared_course_constants'
autoload_all File.expand_path('../../lib/cdo/shared_constants/pd', File.dirname(__FILE__))

REPO_DIR = File.expand_path('../../../', __FILE__)

def generate_shared_js_file(content, path)
  output = <<CONTENT
/* eslint-disable */

// This is a generated file and SHOULD NOT BE EDITED MANUALLY!!
// Contents are generated as part of grunt build
// Source of truth is lib/cdo/shared_constants.rb and files in lib/cdo/shared_constants/

#{content}
CONTENT

  FileUtils.mkdir_p File.dirname(path)
  File.open(path, 'w') {|f| f.write(output)}
end

# This generates a JS/TS object from its ruby equivalent based on the constant
# name in shared_constants
# @param [String] shared_const_name
# @param [Module] source_module: (optional, default SharedConstants)
# @param [Boolean] transform_keys: (optional, default false) if true, transform the hash keys into js style lowerCamelCase.
# @param [String] file_type: (optional, default 'js') the file type (JavaScript or TypeScript) to generate
def generate_constants(shared_const_name, source_module: SharedConstants, transform_keys: false, file_type: 'js')
  raw = source_module.const_get(shared_const_name)
  begin
    hash_or_array = parse_raw(raw)
    hash_or_array = hash_or_array.deep_transform_keys {|k| k.to_s.camelize(:lower)} if transform_keys && hash_or_array.is_a?(Hash)
    "export const #{shared_const_name.downcase.camelize} = #{JSON.pretty_generate(hash_or_array)}" + (file_type == 'ts' ? ' as const;' : ';');
  rescue JSON::ParserError
    if raw.is_a?(String)
      "export const #{shared_const_name.downcase.camelize} = '#{raw}'" + (file_type == 'ts' ? ' as const;' : ';');
    else
      raise "unrecognized raw type: #{raw.class}"
    end
  end
end

# Generate a set of JS objects from their ruby equivalents
# It calls #generate_constants for each supplied const name. See above for more options
# @param [Array] shared_const_names
def generate_multiple_constants(shared_const_names, **options)
  shared_const_names.map do |shared_const_name|
    generate_constants(shared_const_name, **options)
  end.join("\n\n")
end

# @param raw [Hash|Array|OpenStruct|String|Integer] A hash, array, OpenStruct, integer, or
# JSON-encoded string representing an object or array.
# @returns [Hash|Array] A hash or array representation of the input.
def parse_raw(raw)
  if raw.is_a?(OpenStruct)
    raw.marshal_dump
  elsif raw.is_a?(Hash) || raw.is_a?(Array) || raw.is_a?(Integer)
    raw
  elsif raw.is_a?(String)
    JSON.parse(raw)
  else
    raise "unrecognized raw type: #{raw.class}"
  end
end

def main
  shared_content = generate_multiple_constants(
        %w(
      DEFAULT_LOCALE
      LOCALE_FALLBACKS
      LOCALIZE_TO_I18N_LOCALES
      GLOBAL_EDITION_DEFAULT_REGION
      GLOBAL_EDITION_EXCLUDED_PATHS
      STATSIG_STABLE_ID_KEY
      STATSIG_STABLE_ID_PATTERN
      MOBILE_APP_NAME
      ARTIST_AUTORUN_OPTIONS
      LEVEL_KIND
      LEVEL_STATUS
      USER_LEVEL_INTERACTIONS
      SECTION_LOGIN_TYPE
      STUDENT_GRADE_LEVELS
      PL_GRADE_VALUE
      UNIVERSAL_APP_TYPE
      POST_MILESTONE_MODE
      ALL_PUBLISHABLE_PROJECT_TYPES
      ABUSE_CONSTANTS
      ERROR_SEVERITY_LEVELS
      RESTRICTED_PUBLISH_PROJECT_TYPES
      RUBRIC_UNDERSTANDING_LEVELS
      RUBRIC_AI_EVALUATION_STATUS
      RUBRIC_AI_EVALUATION_LIMITS
      EMAIL_LINKS
      CHILD_ACCOUNT_COMPLIANCE_STATES
      DANCE_SONG_MANIFEST_FILENAME
      AI_EVALUATION_TYPES
      AI_INTERACTION_STATUS
      LESSON_OBJECTIVE_REFLECTION_VALUES
      PRACTICE_PROBLEM_TYPES
      PRACTICE_PROBLEM_DELIVERY_CONTEXT
      CHALLENGE_TYPES
      AI_TUTOR_TYPES
      AI_REQUEST_EXECUTION_STATUS
      STUDENT_WORK_EVALUATION_STATUS
      AI_CHAT_MODEL_IDS
      AI_CHAT_GEMINI_MODEL_IDS
      AI_CHAT_GEMINI_IMAGE_MODEL_IDS
      AI_CHAT_PROVIDERS
      AI_CHAT_RATE_LIMIT_REASONS
      AI_CHAT_PROVIDER_BY_MODEL_ID
      AI_CHAT_CLIENT_TYPES
      ADAPTIVE_PROMPT_KEYS
      AI_CHAT_READ_TIMEOUTS
      AI_CHAT_TEACHER_FEEDBACK
      AI_CHAT_ACCESS_LEVELS
      SPRITELAB_ASK_AI_REFUSALS
      AI_CHAT_TOOLS_DEPENDENCY
      AI_GATEWAY_ACCESS_TOKEN_LIFETIME_SECONDS
      AI_GATEWAY_FALLBACK_CLIENT_TYPES
      FEATURED_PROJECT_STATUS
      FEATURED_PROJECT_CONSTANTS
      CAP_LINKS
      LMS_LINKS
      USER_TYPES
      NON_SCHOOL_OPTIONS
      US_STATES
      PROJECT_SUBMISSION_STATUS
      EDUCATOR_ROLES
      RESOURCE_EMBEDDABILITY_OPTIONS
      AI_DIFF_CONTEXT
      AI_DIFF_ASSOCIATION
      AI_DIFF_ARTIFACT_TYPE
      DISALLOWED_ROUTES
      BUBBLE_CHOICE_CUSTOM_MODES
      BUBBLE_CHOICE_NAVIGATION_TYPES
      ALLOWED_HOSTNAME_SUFFIXES
      ALLOWED_IMAGE_HOSTNAME_SUFFIXES
      ALLOWED_FONT_HOSTNAMES
      SAFE_AND_SUPPORTED_IMAGE_TYPES
      QUIZ_QUESTION_TYPES
      QUIZ_PURPOSES
      QUIZ_QUESTION_BANK_MAX_LIMIT
      AUTOCOMPLETE_MIN_WORD_LENGTH
      AUTOCOMPLETE_MAX_LIMIT
    ),
    file_type: 'ts'
  )

  # please place all generated scripts into #{REPO_DIR}/apps/generated_scripts
  # then import with import { needed } from "@cdo/generated-scripts/generatedFile"
  # Legacy copy: apps/ still imports @cdo/generated-scripts/sharedConstants.
  # Drop this write when those imports move to the shared-constants package.
  generate_shared_js_file(shared_content, "#{REPO_DIR}/apps/generated-scripts/sharedConstants.ts")

  # The committed copy that frontend/ packages use.
  generate_shared_js_file(shared_content, "#{REPO_DIR}/frontend/packages/shared-constants/src/sharedConstants.ts")

  generate_shared_js_file(generate_constants('VOICES'), "#{REPO_DIR}/apps/generated-scripts/sharedVoices.js")
  generate_shared_js_file(generate_constants('APPLAB_BLOCKS'), "#{REPO_DIR}/apps/generated-scripts/sharedApplabBlocks.js")
  generate_shared_js_file(generate_constants('APPLAB_GOAL_BLOCKS'), "#{REPO_DIR}/apps/generated-scripts/sharedApplabGoalBlocks.js")
  generate_shared_js_file(generate_constants('GAMELAB_BLOCKS'), "#{REPO_DIR}/apps/generated-scripts/sharedGamelabBlocks.js")

  generate_shared_js_file(
    generate_multiple_constants(
        %w(
      PUBLISHED_STATE
      INSTRUCTION_TYPE
      PARTICIPANT_AUDIENCE
      INSTRUCTOR_AUDIENCE
      CURRICULUM_UMBRELLA
      CURRICULUM_TOPIC_TAGS
      CURRICULUM_CONTENT_AREA
      COURSE_OFFERING_CURRICULUM_TYPES
      COURSE_OFFERING_HEADERS
      COURSE_OFFERING_MARKETING_INITIATIVES
      COURSE_OFFERING_CS_TOPICS
      COURSE_OFFERING_SCHOOL_SUBJECTS
      DEVICE_TYPES
      DEVICE_COMPATIBILITY_LEVELS
      PARTICIPANT_AUDIENCES_BY_TYPE
      NUMBERED_UNITS_TYPE
    ),
      source_module: Curriculum::SharedCourseConstants, transform_keys: false
    ),
    "#{REPO_DIR}/apps/src/generated/curriculum/sharedCourseConstants.js"
  )

  generate_shared_js_file(
    generate_multiple_constants(
      %w(
        COURSES
        ACTIVE_COURSES
        ARCHIVED_COURSES
        ACTIVE_PERMISSION_COURSES
        COURSE_KEY_MAP
        SUBJECT_NAMES
        SUBJECTS
        HIDE_FEE_INFORMATION_SUBJECTS
        HIDE_ON_WORKSHOP_MAP_SUBJECTS
        HIDE_FUNDED_SUBJECTS
        MUST_SUPPRESS_EMAIL_SUBJECTS
        ACADEMIC_YEAR_WORKSHOP_SUBJECTS
        LEGACY_SUBJECTS
        STATES
        WORKSHOP_APPLICATION_STATES
        WORKSHOP_SEARCH_ERRORS
        ACTIVE_COURSE_WORKSHOPS
        ACTIVE_COURSES_WITH_SURVEYS
        WORKSHOP_TYPES
        NOT_FUNDED_SUBJECTS
        CSD_CUSTOM_WORKSHOP_MODULES
        PARTICIPANT_GROUP_TYPES
        WORKSHOP_GRADE_LEVELS
        PD_SESSION_FORMATS
        WORKSHOP_FORMATS
        WORKSHOP_COURSE_CONFIGS
        COURSE_BUILD_YOUR_OWN
        MIN_SURVEY_RESPONSE_COUNT
      ),
      source_module: Pd::SharedWorkshopConstants,
      transform_keys: false
    ),
    "#{REPO_DIR}/apps/src/generated/pd/sharedWorkshopConstants.js"
  )

  generate_shared_js_file(
    generate_constants(
      'COHORT_CALCULATOR_STATUSES',
      source_module: Pd::SharedApplicationConstants,
      transform_keys: true
    ),
    "#{REPO_DIR}/apps/src/generated/pd/sharedApplicationConstants.js"
  )

  generate_shared_js_file(
    generate_multiple_constants(
      %w(
        PRINCIPAL_APPROVAL_STATE
        SEND_ADMIN_APPROVAL_EMAIL_STATUSES
        YEAR SECTION_HEADERS
        PAGE_LABELS
        VALID_SCORES
        LABEL_OVERRIDES
        TEXT_FIELDS
        MULTI_ANSWER_QUESTION_FIELDS
        SCOREABLE_QUESTIONS
      ),
      source_module: Pd::TeacherApplicationConstants,
      transform_keys: true
    ),
    "#{REPO_DIR}/apps/src/generated/pd/teacherApplicationConstants.js"
  )

  generate_shared_js_file(
    generate_multiple_constants(
      %w(PAGE_LABELS TEXT_FIELDS),
      source_module: Pd::PrincipalApprovalApplicationConstants,
      transform_keys: true
    ),
    "#{REPO_DIR}/apps/src/generated/pd/principalApprovalApplicationConstants.js"
  )

  generate_shared_js_file(
    generate_constants(
      'COURSE_SPECIFIC_SCHOLARSHIP_DROPDOWN_OPTIONS',
      source_module: Pd::ScholarshipInfoConstants,
      transform_keys: true
    ),
    "#{REPO_DIR}/apps/src/generated/pd/scholarshipInfoConstants.js"
  )
end

main
