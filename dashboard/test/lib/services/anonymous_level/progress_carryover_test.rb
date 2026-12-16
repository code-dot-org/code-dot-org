require 'test_helper'

class Services::AnonymousLevel::ProgressCarryoverTest < ActiveSupport::TestCase
  include Minitest::RSpecMocks

  let(:described_class) {Services::AnonymousLevel::ProgressCarryover}

  let(:user) {create(:student)}
  let(:anon_user_id) {Cdo::AnonUserId.generate}
  let(:since) {10.minutes.ago}
  let(:script_level) {create(:script_level)}
  let(:script) {script_level.script}
  let(:level) {script_level.level}

  let(:user_level_scope) {UserLevel.where(user:, script:, level:)}

  def track_anonymous_progress(anon_user_id: self.anon_user_id, level: self.level, new_result: ActivityConstants::BEST_PASS_RESULT)
    Services::AnonymousLevel::ProgressTracker.call(
      anon_user_id:,
      script_id: script.id,
      level_id: level.id,
      submitted: false,
      new_result:,
      time_spent: 20,
      locale: 'uk-UA',
    )
  end

  it 'inherits from Services::Base' do
    _(described_class.superclass).must_equal Services::Base
  end

  describe '#call' do
    subject(:carry_over) {described_class.call(user:, anon_user_id:, since:)}

    it 'copies the level progress to the user' do
      track_anonymous_progress

      _ {carry_over}.must_change -> {user_level_scope.count}, from: 0, to: 1

      user_level = user_level_scope.first!
      _(user_level.best_result).must_equal ActivityConstants::BEST_PASS_RESULT
      _(user_level.time_spent).must_equal 20
      _(user_level.locale).must_equal 'uk-UA'
    end

    it 'marks the unit as started when a level was passed' do
      track_anonymous_progress

      _ {carry_over}.must_change -> {UserScript.where(user:, script:).count}, from: 0, to: 1
    end

    it 'keeps the anonymous progress' do
      track_anonymous_progress

      _ {carry_over}.wont_change -> {::AnonymousLevel::Progress.where(anon_user_id:).count}
    end

    it 'leaves out progress last updated before the given time' do
      Timecop.travel(since - 1.minute) {track_anonymous_progress}

      _ {carry_over}.wont_change -> {user_level_scope.count}
    end

    it 'skips progress on a level that no longer exists' do
      other_script_level = create(:script_level, script:)
      track_anonymous_progress(level: other_script_level.level)
      track_anonymous_progress
      other_script_level.level.delete

      _ {carry_over}.must_change -> {UserLevel.where(user:).count}, from: 0, to: 1
    end

    it 'leaves out progress of another anonymous user' do
      track_anonymous_progress(anon_user_id: Cdo::AnonUserId.generate)

      _ {carry_over}.wont_change -> {user_level_scope.count}
    end
  end
end
