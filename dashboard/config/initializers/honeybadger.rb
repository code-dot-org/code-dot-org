# https://docs.honeybadger.io/lib/ruby/errors/ignoring-errors/#ignore-programmatically
Honeybadger.configure do |config|
  config.before_notify do |notice|
    # Ignore 'errors' that are actually just warnings that have already been handled.
    #
    # As of Dec 2026, this only includes Dalli:RingError; if we eventually update or
    # remove Dalli and don't have any new annoying warnings, this can be removed.
    notice.halt! if notice.tags.include?("severity:warning") && notice.tags.include?("handled:true")
  end
end
