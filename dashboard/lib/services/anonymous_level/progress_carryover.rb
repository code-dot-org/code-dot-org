# frozen_string_literal: true

module Services
  module AnonymousLevel
    class ProgressCarryover < Services::Base
      attr_reader :user, :anon_user_id, :since

      # @param since [Time] progress updated at or after this time is copied
      def initialize(user:, anon_user_id:, since:)
        @user         = user
        @anon_user_id = anon_user_id
        @since        = since
      end

      def call
        ::AnonymousLevel::Progress.where(anon_user_id:, updated_at: since..).find_each do |progress|
          next unless progress.script && progress.level

          ::User.track_level_progress(
            user_id: user.id,
            level_id: progress.level_id,
            script_id: progress.script_id,
            new_result: progress.best_result,
            submitted: progress.submitted,
            level_source_id: progress.level_source_id,
            time_spent: progress.time_spent,
            locale: progress.locale,
            unit_group: progress.unit_group,
          )
        end
      end
    end
  end
end
