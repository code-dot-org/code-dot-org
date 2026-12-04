# https://docs.honeybadger.io/lib/ruby/errors/ignoring-errors/#ignore-programmatically
Honeybadger.configure do |config|
  config.before_notify do |notice|
    # Ignore 'errors' that are actually just warnings that have already been handled.
    notice.halt! if notice.tags.include?("severity:warning") && notice.tags.include?("handled:true")
  end
end
