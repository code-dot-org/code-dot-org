module LockNowait
  # Raised by with_lock_nowait when another connection holds the row's lock.
  class RowLocked < ActiveRecord::ActiveRecordError; end

  # MySQL error for a FOR UPDATE NOWAIT that finds the row already locked.
  ER_LOCK_NOWAIT = 3572
  private_constant :ER_LOCK_NOWAIT

  # with_lock, except that a row locked by another connection raises RowLocked at once.
  def with_lock_nowait(&block)
    with_lock('FOR UPDATE NOWAIT', &block)
  rescue ActiveRecord::StatementInvalid => exception
    raise unless exception.cause.is_a?(Mysql2::Error) && exception.cause.error_number == ER_LOCK_NOWAIT
    raise RowLocked
  end
end
