#!/usr/bin/env ruby

# Copies the Wikimedia Commons images in App Lab's shared datasets to
# images.code.org and rewrites the dataset files to point there.  App Lab sends
# every absolute image URL outside images.code.org to Azure for moderation, and
# school filters block many third-party hosts.
#
# Only Commons images are copied, because their licenses allow it.  Each image
# column that gets one gains a "<column> Credit" column, filled from the Commons
# API with author, license and file page.  An image whose credit cannot be
# found is left where it is.
#
# It edits dashboard/config/datablock_storage/datasets; seed:datablock_storage
# reimports each file whose md5 changed.  Run from the repo root:
#
#   bin/oneoff/rehost_datablock_images.rb                  # dry run, all datasets
#   DATASET=cats bin/oneoff/rehost_datablock_images.rb     # one dataset file
#   DRY_RUN=false bin/oneoff/rehost_datablock_images.rb    # upload and write
#
# A dry run downloads each image to check it but uploads and writes nothing.
#
# Where this machine cannot write to the bucket, stage the files and upload
# them from one that can:
#
#   STAGE_DIR=tmp/rehost_stage bin/oneoff/rehost_datablock_images.rb
#   aws s3 cp tmp/rehost_stage s3://images.code.org/ --recursive --acl public-read
#   DRY_RUN=false bin/oneoff/rehost_datablock_images.rb
#
# Staging writes each file under the key it will have in the bucket and records
# its URL in MAP_FILE.  The last run checks that every recorded URL is served
# before it rewrites any dataset.
# Uploads are recorded in MAP_FILE, so a rerun reuses them.  REPORT_FILE gets
# one CSV row per distinct URL and column; SKIPPED_FILE the URLs that could not
# be rehosted, for curriculum to replace by hand.

require_relative '../../dashboard/config/environment'
require 'cgi'
require 'csv'
require 'json'
require 'mini_magick'
require 'net/http'
require 'uri'

STAGE_DIR = ENV.fetch('STAGE_DIR', nil).presence&.then {|dir| File.expand_path(dir)}
DRY_RUN = ENV['DRY_RUN'] != 'false' && !STAGE_DIR
WRITES_DATASETS = !DRY_RUN && !STAGE_DIR
DATASET = ENV['DATASET'].presence
THREADS = (ENV['THREADS'].presence || 8).to_i
MAP_FILE = ENV['MAP_FILE'].presence || Rails.root.join('tmp', 'datablock_image_rehost_map.json').to_s
REPORT_FILE = ENV['REPORT_FILE'].presence || Rails.root.join('tmp', 'datablock_image_rehost_report.csv').to_s
SKIPPED_FILE = ENV['SKIPPED_FILE'].presence || Rails.root.join('tmp', 'datablock_image_rehost_skipped.csv').to_s
DATASETS_DIR = Rails.root.join('config', 'datablock_storage', 'datasets')

BUCKET = 'images.code.org'.freeze
MAX_BYTES = 10.megabytes
# Longest side, in pixels, of the copy uploaded.  Smaller images are not enlarged.
THUMBNAIL_SIZE = (ENV['THUMBNAIL_SIZE'].presence || 400).to_i
RESIZABLE_TYPES = %w(image/jpeg image/png image/webp).freeze
NEW_FILE_STATUSES = %w(uploaded staged).freeze
MAX_REDIRECTS = 5
MAX_RETRIES = 5
# Wikimedia refuses generic browser User-Agents and rate-limits them.
USER_AGENT = 'CodeOrgDatasetImageRehost/1.0 (https://code.org; support@code.org)'.freeze
# Wikimedia serves thumbnails only at these widths and answers 400 otherwise.
WIKIMEDIA_THUMB_WIDTHS = [20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840].freeze
WIKIMEDIA_THUMB_REGEX = %r{\A(https://upload\.wikimedia\.org/.+/thumb/.+?)/(\d+)px-([^/]+)\z}

COMMONS_FILE_REGEX = %r{\Ahttps?://(?:upload|thumb)\.wikimedia\.org/wikipedia/commons/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/([^/]+)}
COMMONS_API = 'https://commons.wikimedia.org/w/api.php'.freeze
COMMONS_FILE_PAGE = 'https://commons.wikimedia.org/wiki/File:'.freeze
CREDIT_SUFFIX = ' Credit'.freeze

# Columns that hold image URLs.  Link columns (sources, web pages, anthems) are
# left alone.
IMAGE_COLUMNS = {
  '100-birds-of-the-world' => ['Image of Range', 'Image of Bird'],
  'american-sign-language-alphabet' => ['Image'],
  'bechdel-test' => ['poster'],
  'cats' => ['Image'],
  'cereal-nutrition' => ['Box Image'],
  'countries-and-territories' => ['Flag'],
  'dogs' => ['Image'],
  'imdb-top-1000' => ['Poster_Link'],
  'ivy-league-universities' => ['Logo'],
  'nba-teams' => ['Image'],
  'nfl-teams' => ['Image'],
  'nhl-teams' => ['Logo'],
  'olympic-medals' => ['Symbol'],
  'planets-of-our-solar-system' => ['Picture'],
  'pokedex' => ['image'],
  'rollingstone-500-albums' => ['Album Art'],
  'theroot-100-influential-african-americans' => ['Picture'],
  'top-500-music-albums' => ['Album Art'],
  'us-national-parks' => ['Image'],
  'us-presidents' => ['Portrait'],
  'us-states' => ['State Flag', 'State Seal', 'Map', 'Landscape Background', 'Skyline Background'],
  'us-supreme-court-justices' => ['Image'],
  'wnba-teams' => ['Image'],
  'women-of-2020' => ['img'],
  'worlds-tallest-buildings' => ['Image'],
}.freeze

def rehost?(value)
  commons_title(value).present?
end

# The Commons file name, with underscores, or nil if not a Commons file URL.
def commons_title(value)
  url = absolute(value.to_s.strip)
  match = url.match(COMMONS_FILE_REGEX)
  match && CGI.unescape(match[1].gsub('+', '%2B')).tr(' ', '_')
end

def api_get(params, retries = MAX_RETRIES)
  uri = URI(COMMONS_API)
  uri.query = URI.encode_www_form(params)
  response = Net::HTTP.get_response(uri, {'User-Agent' => USER_AGENT})
  if response.code == '429' && retries > 0
    sleep [response['retry-after'].to_i, 2**(MAX_RETRIES - retries + 1)].max
    return api_get(params, retries - 1)
  end
  raise "Commons API: HTTP #{response.code}" unless response.is_a?(Net::HTTPSuccess)
  JSON.parse(response.body)
end

def plain_text(html)
  Nokogiri::HTML.fragment(html.to_s).text.squish
end

# Credit text by Commons file name.  Files with no license, or with no author
# where the license needs one, are absent.
def commons_credits(titles)
  credits = {}
  titles.uniq.each_slice(50) do |batch|
    response = api_get(
      action: 'query', format: 'json', formatversion: 2, prop: 'imageinfo', iiprop: 'extmetadata',
      iiextmetadatafilter: 'Artist|Attribution|AttributionRequired|LicenseShortName',
      titles: batch.map {|title| "File:#{title}"}.join('|')
    )
    query = response['query'] || {}
    original = (query['normalized'] || []).to_h {|n| [n['to'], n['from']]}
    (query['pages'] || []).each do |page|
      next if page['missing']
      metadata = page.dig('imageinfo', 0, 'extmetadata') || {}
      license = plain_text(metadata.dig('LicenseShortName', 'value'))
      next if license.blank?
      author = plain_text(metadata.dig('Attribution', 'value').presence || metadata.dig('Artist', 'value'))
      public_domain = license.match?(/public domain|\APD\b|\ACC0/i)
      next if author.blank? && !public_domain && metadata.dig('AttributionRequired', 'value') != 'false'
      title = original.fetch(page['title'], page['title']).delete_prefix('File:').tr(' ', '_')
      page_url = COMMONS_FILE_PAGE + ERB::Util.url_encode(title)
      credits[title] = [author.presence, public_domain ? 'Public domain' : license, "via Wikimedia Commons: #{page_url}"].compact.join(', ')
    end
  end
  credits
end

def absolute(url)
  url.start_with?('//') ? "https:#{url}" : url
end

# A thumbnail at the next width Wikimedia serves, or the original file.
def wikimedia_fallback(url)
  match = url.match(WIKIMEDIA_THUMB_REGEX)
  return unless match
  width = WIKIMEDIA_THUMB_WIDTHS.find {|w| w >= match[2].to_i}
  return "#{match[1]}/#{width}px-#{match[3]}" if width && width != match[2].to_i
  match[1].sub('/thumb/', '/')
end

def fetch(url, redirects = MAX_REDIRECTS, retries = MAX_RETRIES)
  uri = URI.parse(url)
  response = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == 'https', open_timeout: 10, read_timeout: 30) do |http|
    http.get(uri.request_uri, 'User-Agent' => USER_AGENT)
  end
  if response.is_a?(Net::HTTPRedirection) && redirects > 0
    return fetch(URI.join(url, response['location']).to_s, redirects - 1, retries)
  end
  if response.code == '429' && retries > 0
    sleep [response['retry-after'].to_i, 2**(MAX_RETRIES - retries + 1)].max
    return fetch(url, redirects, retries - 1)
  end
  if response.code == '400' && (fallback = wikimedia_fallback(url))
    return fetch(fallback, redirects, retries)
  end
  raise "HTTP #{response.code}" unless response.is_a?(Net::HTTPSuccess)

  content_type = response['content-type'].to_s.split(';').first.to_s.strip.downcase
  raise "not an image (#{content_type.presence || 'no content type'})" unless content_type.start_with?('image/')
  raise "too large (#{response.body.bytesize} bytes)" if response.body.bytesize > MAX_BYTES

  [response.body, content_type]
end

def upload_filename(url, content_type)
  name = File.basename(URI.parse(url).path.to_s).gsub(/[^A-Za-z0-9._-]/, '_')
  name = 'image' if name.blank? || name.start_with?('.')
  extension = File.extname(name)
  expected = Rack::Mime::MIME_TYPES.invert[content_type]
  name = File.basename(name, extension)[0, 80] + (extension.empty? && expected ? expected : extension[0, 10])
  name
end

# SVGs and GIFs are copied as they are: resizing would rasterize or de-animate them.
def thumbnail(data, content_type)
  return data unless RESIZABLE_TYPES.include?(content_type)
  image = MiniMagick::Image.read(data)
  return data if [image.width, image.height].max <= THUMBNAIL_SIZE
  image.combine_options do |c|
    c.resize "#{THUMBNAIL_SIZE}x#{THUMBNAIL_SIZE}>"
    c.strip
    c.quality 85 unless content_type == 'image/png'
  end
  # Re-encoding an already well-compressed PNG can make it larger.
  [image.to_blob, data].min_by(&:bytesize)
end

def served?(url)
  uri = URI.parse(url)
  Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 10, read_timeout: 20) do |http|
    http.head(uri.request_uri).is_a?(Net::HTTPSuccess)
  end
rescue StandardError
  false
end

# key: the bucket key already recorded for this URL, when restaging it.
def rehost(url, key: nil)
  original, content_type = fetch(absolute(url.strip))
  data = thumbnail(original, content_type)
  sizes = {original_bytes: original.bytesize, bytes: data.bytesize}
  if DRY_RUN
    {status: 'would upload', new_url: "https://#{BUCKET}/DRY-RUN-#{upload_filename(absolute(url.strip), content_type)}"}.merge(sizes)
  elsif STAGE_DIR
    key ||= "#{SecureRandom.hex}-#{upload_filename(absolute(url.strip), content_type)}"
    File.binwrite(File.join(STAGE_DIR, key), data)
    {status: 'staged', new_url: "https://#{BUCKET}/#{key}"}.merge(sizes)
  else
    key = AWS::S3.upload_to_bucket(BUCKET, upload_filename(absolute(url.strip), content_type), data, acl: 'public-read', content_type: content_type)
    {status: 'uploaded', new_url: "https://#{BUCKET}/#{key}"}.merge(sizes)
  end
rescue Aws::S3::Errors::AccessDenied => exception
  {status: 'skipped', error: exception.message[0, 200], access_denied: true}
rescue StandardError => exception
  {status: 'skipped', error: exception.message[0, 200]}
end

def generate_csv(rows)
  CSV.generate {|csv| rows.each {|row| csv << row}}
end

def main
  if DRY_RUN
    puts 'DRY RUN: nothing will be uploaded or written'
  elsif STAGE_DIR
    puts "STAGING to #{STAGE_DIR}: nothing will be uploaded, no dataset written"
  else
    puts 'FULL RUN: uploading and writing files'
  end
  FileUtils.mkdir_p(STAGE_DIR) if STAGE_DIR

  uploaded = File.exist?(MAP_FILE) ? JSON.parse(File.read(MAP_FILE)) : {}
  datasets = IMAGE_COLUMNS.keys
  datasets &= [DATASET] if DATASET
  abort "No dataset named #{DATASET.inspect} in IMAGE_COLUMNS" if datasets.empty?

  # Collect every URL first, so each is fetched once across datasets.
  parsed = {}
  usages = Hash.new {|h, k| h[k] = []}
  datasets.each do |name|
    path = DATASETS_DIR.join("#{name}.json")
    text = File.read(path)
    json = JSON.parse(text)
    unless JSON.pretty_generate({table_name: json['table_name'], csv: json['csv']}) == text.chomp
      abort "#{path} does not round-trip through JSON.pretty_generate"
    end
    # The new file is written with CSV.generate, so it must reproduce the old.
    abort "#{path} does not round-trip through CSV.generate" unless generate_csv(CSV.parse(json['csv'])) == json['csv']
    rows = CSV.parse(json['csv'], headers: true)
    IMAGE_COLUMNS[name].each do |column|
      abort "#{name} has no column #{column.inspect}" unless rows.headers.include?(column)
      rows.each {|row| usages[row[column]] << [name, column] if rehost?(row[column])}
    end
    parsed[name] = {path: path, text: text, json: json, rows: rows}
  end

  results = {}
  credits = commons_credits(usages.keys.map {|url| commons_title(url)})
  usages.each_key do |url|
    results[url] = {status: 'skipped', error: 'no license or author on Commons'} unless credits[commons_title(url)]
  end
  lock = Mutex.new
  queue = Queue.new
  usages.keys.reject {|url| results[url]}.each {|url| queue << url}
  done = 0
  workers = Array.new(THREADS) do
    Thread.new do
      while (url = begin
        queue.pop(true)
      rescue ThreadError
        nil
      end)
        cached = lock.synchronize {uploaded[url]}
        result =
          if !cached
            rehost(url)
          elsif STAGE_DIR && !File.exist?(File.join(STAGE_DIR, File.basename(cached))) && !served?(cached)
            # Recorded by an earlier staging whose files never reached the bucket.
            rehost(url, key: File.basename(cached))
          elsif WRITES_DATASETS && !served?(cached)
            {status: 'skipped', error: "not served yet: #{cached}", missing: true}
          else
            {status: STAGE_DIR ? 'already staged or uploaded' : 'already uploaded', new_url: cached}
          end
        lock.synchronize do
          # Every later upload would be refused the same way.
          queue.clear if result[:access_denied]
          results[url] = result
          if NEW_FILE_STATUSES.include?(result[:status])
            uploaded[url] = result[:new_url]
            File.write(MAP_FILE, JSON.pretty_generate(uploaded))
          end
          done += 1
          puts "  #{done}/#{queue.size + done}" if (done % 250).zero?
        end
      end
    end
  end
  workers.each(&:join)
  denied = results.values.find {|r| r[:access_denied]}
  abort "No write access to #{BUCKET}; nothing was uploaded or written.\n#{denied[:error]}" if denied
  missing = results.values.select {|r| r[:missing]}
  if missing.any?
    abort "#{missing.size} recorded images are not on #{BUCKET} yet, so no dataset was written. Upload the staged files, then run again. First: #{missing.first[:error]}"
  end

  files_changed = 0
  parsed.each do |name, dataset|
    mapping = {}
    IMAGE_COLUMNS[name].each do |column|
      dataset[:rows].each do |row|
        new_url = results.dig(row[column], :new_url)
        mapping[row[column]] = new_url if new_url
      end
    end
    next if mapping.empty?

    rows = dataset[:rows]
    headers = rows.headers.dup
    IMAGE_COLUMNS[name].each do |column|
      next unless rows.any? {|row| mapping[row[column]]}
      credit_column = column + CREDIT_SUFFIX
      headers << credit_column unless headers.include?(credit_column)
    end
    new_rows = rows.map do |row|
      values = row.to_h
      IMAGE_COLUMNS[name].each do |column|
        next unless mapping[row[column]]
        values[column] = mapping[row[column]]
        values[column + CREDIT_SUFFIX] = credits.fetch(commons_title(row[column]))
      end
      headers.map {|header| values[header]}
    end
    new_csv = generate_csv([headers] + new_rows)

    # Old columns keep their values apart from the rewritten URLs.
    reparsed = CSV.parse(new_csv, headers: true)
    abort "#{name}: row count changed" unless reparsed.size == rows.size
    rows.each_with_index do |row, i|
      row.each do |column, value|
        expected = IMAGE_COLUMNS[name].include?(column) ? mapping.fetch(value, value) : value
        abort "#{name}: row #{i + 1} column #{column} changed unexpectedly" unless reparsed[i][column] == expected
      end
    end

    new_text = JSON.pretty_generate({table_name: dataset[:json]['table_name'], csv: new_csv})
    new_text += "\n" if dataset[:text].end_with?("\n")
    File.write(dataset[:path], new_text) if WRITES_DATASETS
    files_changed += 1
    puts "#{WRITES_DATASETS ? 'Updated' : 'Would update'}: #{name} (#{mapping.size} URLs)"
  end

  CSV.open(REPORT_FILE, 'w') do |csv|
    csv << %w(dataset column original_url rows status new_url original_bytes bytes credit error)
    usages.each do |url, uses|
      uses.tally.each do |(name, column), count|
        result = results[url]
        csv << [name, column, url, count, result[:status], result[:new_url], result[:original_bytes], result[:bytes], credits[commons_title(url)], result[:error]]
      end
    end
  end
  skipped = usages.keys.select {|url| results[url][:status] == 'skipped'}
  CSV.open(SKIPPED_FILE, 'w') do |csv|
    csv << %w(dataset column original_url error)
    skipped.flat_map {|url| usages[url].uniq.map {|name, column| [name, column, url, results[url][:error]]}}.sort.each {|row| csv << row}
  end

  puts "\n--- SKIPPED BY DATASET ---"
  skipped.flat_map {|url| usages[url].uniq}.tally.sort.each {|(name, column), count| puts "  #{name} / #{column}: #{count}"}
  puts "\n--- SKIP REASONS ---"
  skipped.map {|url| results[url][:error].sub(/\(.*/, '').strip}.tally.sort_by {|_, c| -c}.each {|reason, count| puts "  #{count}\t#{reason}"}
  puts "\n--- SUMMARY ---"
  puts "Distinct URLs: #{results.size}"
  results.values.group_by {|r| r[:status]}.transform_values(&:size).sort.each {|status, count| puts "  #{status}: #{count}"}
  puts "Bytes: #{results.values.sum {|r| r[:bytes].to_i}} (#{results.values.sum {|r| r[:original_bytes].to_i}} before thumbnailing)"
  puts "Files #{WRITES_DATASETS ? 'updated' : 'to update'}: #{files_changed}"
  puts "Report: #{REPORT_FILE}"
  puts "Skipped: #{SKIPPED_FILE}"
  puts "Upload map: #{MAP_FILE}" unless DRY_RUN
  if STAGE_DIR
    puts "Staged files: #{STAGE_DIR}"
    puts "Next, from a machine that can write to the bucket:\n  aws s3 cp #{STAGE_DIR} s3://#{BUCKET}/ --recursive --acl public-read"
  end
  puts((WRITES_DATASETS && files_changed.positive?) ? 'DATASET FILES WERE WRITTEN' : 'NO DATASET FILES WERE WRITTEN')
end

main
