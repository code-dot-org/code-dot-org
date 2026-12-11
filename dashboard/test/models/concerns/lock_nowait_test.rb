require 'test_helper'

class LockNowaitTest < ActiveSupport::TestCase
  let(:record) {create(:lti_course)}

  describe '#with_lock_nowait' do
    it 'locks the row without waiting and returns the value of the block' do
      record.expects(:lock!).with('FOR UPDATE NOWAIT')

      _(record.with_lock_nowait {:done}).must_equal :done
    end

    it 'raises RowLocked when another connection holds the lock' do
      record.stubs(:lock!).raises(statement_invalid(mysql_error_number: 3572))

      _ {record.with_lock_nowait {flunk 'block ran'}}.must_raise LockNowait::RowLocked
    end

    it 'passes on any other MySQL error' do
      record.stubs(:lock!).raises(statement_invalid(mysql_error_number: 1064))

      error = _ {record.with_lock_nowait {flunk 'block ran'}}.must_raise ActiveRecord::StatementInvalid
      _(error).wont_be_kind_of LockNowait::RowLocked
    end

    it 'passes on a StatementInvalid that has no MySQL cause' do
      record.stubs(:lock!).raises(ActiveRecord::StatementInvalid, 'other')

      _ {record.with_lock_nowait {flunk 'block ran'}}.must_raise ActiveRecord::StatementInvalid
    end
  end

  # Ruby sets an exception's cause only when raising it.
  private def statement_invalid(mysql_error_number:)
    raise Mysql2::Error.new('error', nil, mysql_error_number)
  rescue Mysql2::Error
    begin
      raise ActiveRecord::StatementInvalid, 'statement failed'
    rescue ActiveRecord::StatementInvalid => exception
      exception
    end
  end
end
