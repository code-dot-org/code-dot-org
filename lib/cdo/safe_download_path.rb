# Maps an S3 object key to a local path for the library download scripts,
# which treat every key in a shared bucket as untrusted.
module SafeDownloadPath
  SAFE_SEGMENT = "[A-Za-z0-9_\\-. '()]+".freeze
  SAFE_KEY = %r{\A#{SAFE_SEGMENT}(?:/#{SAFE_SEGMENT})*\z}

  # Returns the absolute path for key under root, or nil when the key has a
  # character outside SAFE_KEY, a '.' or '..' segment, or would land outside
  # root.
  def self.resolve(root, key)
    return nil unless SAFE_KEY.match?(key)
    return nil if key.split('/').intersect?(['.', '..'])
    root = File.expand_path(root)
    path = File.expand_path(key, root)
    path.start_with?(root + File::SEPARATOR) ? path : nil
  end
end
