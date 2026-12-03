#!/usr/bin/env ruby

# Copies the images in App Lab's shared datasets to images.code.org and rewrites
# the dataset files to point there.  App Lab sends every absolute image URL
# outside images.code.org to Azure for moderation, and school filters block
# many of the third-party hosts.
#
# It edits dashboard/config/datablock_storage/datasets; seed:datablock_storage
# reimports each file whose md5 changed.  Run from the repo root:
#
#   bin/oneoff/rehost_datablock_images.rb                  # dry run, all datasets
#   DATASET=cats bin/oneoff/rehost_datablock_images.rb     # one dataset file
#   DRY_RUN=false bin/oneoff/rehost_datablock_images.rb    # upload and write
#
# A dry run downloads each image to check it but uploads and writes nothing.
# Uploads are recorded in MAP_FILE, so a rerun reuses them.  REPORT_FILE gets
# one CSV row per distinct URL and column; SKIPPED_FILE the URLs that could not
# be rehosted, for curriculum to replace by hand.

require_relative '../../dashboard/config/environment'
require 'csv'
require 'json'
require 'net/http'
require 'uri'

DRY_RUN = ENV['DRY_RUN'] != 'false'
DATASET = ENV['DATASET'].presence
THREADS = (ENV['THREADS'].presence || 8).to_i
MAP_FILE = ENV['MAP_FILE'].presence || Rails.root.join('tmp', 'datablock_image_rehost_map.json').to_s
REPORT_FILE = ENV['REPORT_FILE'].presence || Rails.root.join('tmp', 'datablock_image_rehost_report.csv').to_s
SKIPPED_FILE = ENV['SKIPPED_FILE'].presence || Rails.root.join('tmp', 'datablock_image_rehost_skipped.csv').to_s
DATASETS_DIR = Rails.root.join('config', 'datablock_storage', 'datasets')

BUCKET = 'images.code.org'.freeze
MAX_BYTES = 10.megabytes
MAX_REDIRECTS = 5
MAX_RETRIES = 5
# Wikimedia refuses generic browser User-Agents and rate-limits them.
USER_AGENT = 'CodeOrgDatasetImageRehost/1.0 (https://code.org; support@code.org)'.freeze
# Wikimedia serves thumbnails only at these widths and answers 400 otherwise.
WIKIMEDIA_THUMB_WIDTHS = [20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840].freeze
WIKIMEDIA_THUMB_REGEX = %r{\A(https://upload\.wikimedia\.org/.+/thumb/.+?)/(\d+)px-([^/]+)\z}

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
  url = value.to_s.strip
  return false unless url.match?(%r{\A(https?:)?//\S+\z}i)
  host = URI.parse(absolute(url)).host&.downcase
  host.present? && host != BUCKET
rescue URI::InvalidURIError
  false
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

def rehost(url)
  data, content_type = fetch(absolute(url.strip))
  if DRY_RUN
    {status: 'would upload', new_url: "https://#{BUCKET}/DRY-RUN-#{upload_filename(absolute(url.strip), content_type)}", bytes: data.bytesize}
  else
    key = AWS::S3.upload_to_bucket(BUCKET, upload_filename(absolute(url.strip), content_type), data, acl: 'public-read', content_type: content_type)
    {status: 'uploaded', new_url: "https://#{BUCKET}/#{key}", bytes: data.bytesize}
  end
rescue StandardError => exception
  {status: 'skipped', error: exception.message[0, 200]}
end

# Replaces whole CSV fields only, so a URL that is a prefix of another, or that
# also appears inside a link column's text, is not touched by accident.
def rewrite_csv(csv, mapping)
  mapping.reduce(csv) do |text, (old_url, new_url)|
    text.gsub(/(?<=\A|[,\n"])#{Regexp.escape(old_url)}(?=[,\n"]|\z)/) {new_url}
  end
end

def main
  puts DRY_RUN ? 'DRY RUN: nothing will be uploaded or written' : 'FULL RUN: uploading and writing files'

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
    rows = CSV.parse(json['csv'], headers: true)
    IMAGE_COLUMNS[name].each do |column|
      abort "#{name} has no column #{column.inspect}" unless rows.headers.include?(column)
      rows.each {|row| usages[row[column]] << [name, column] if rehost?(row[column])}
    end
    parsed[name] = {path: path, text: text, json: json, rows: rows}
  end

  results = {}
  lock = Mutex.new
  queue = Queue.new
  usages.keys.each {|url| queue << url}
  done = 0
  workers = Array.new(THREADS) do
    Thread.new do
      while (url = begin
        queue.pop(true)
      rescue ThreadError
        nil
      end)
        cached = lock.synchronize {uploaded[url]}
        result = cached ? {status: 'already uploaded', new_url: cached} : rehost(url)
        lock.synchronize do
          results[url] = result
          if result[:status] == 'uploaded'
            uploaded[url] = result[:new_url]
            File.write(MAP_FILE, JSON.pretty_generate(uploaded))
          end
          done += 1
          puts "  #{done}/#{usages.size}" if (done % 250).zero?
        end
      end
    end
  end
  workers.each(&:join)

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

    new_csv = rewrite_csv(dataset[:json]['csv'], mapping)
    # Only the mapped cells of image columns may differ.
    expected = dataset[:rows].map do |row|
      row.to_h.to_h {|column, value| [column, IMAGE_COLUMNS[name].include?(column) ? mapping.fetch(value, value) : value]}
    end
    actual = CSV.parse(new_csv, headers: true).map(&:to_h)
    abort "#{name}: rewritten CSV does not match the expected rows" unless actual == expected

    new_text = JSON.pretty_generate({table_name: dataset[:json]['table_name'], csv: new_csv})
    new_text += "\n" if dataset[:text].end_with?("\n")
    File.write(dataset[:path], new_text) unless DRY_RUN
    files_changed += 1
    puts "#{DRY_RUN ? 'Would update' : 'Updated'}: #{name} (#{mapping.size} URLs)"
  end

  CSV.open(REPORT_FILE, 'w') do |csv|
    csv << %w(dataset column original_url rows status new_url bytes error)
    usages.each do |url, uses|
      uses.tally.each do |(name, column), count|
        result = results[url]
        csv << [name, column, url, count, result[:status], result[:new_url], result[:bytes], result[:error]]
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
  puts "Bytes: #{results.values.sum {|r| r[:bytes].to_i}}"
  puts "Files #{DRY_RUN ? 'to update' : 'updated'}: #{files_changed}"
  puts "Report: #{REPORT_FILE}"
  puts "Skipped: #{SKIPPED_FILE}"
  puts "Upload map: #{MAP_FILE}" unless DRY_RUN
  puts DRY_RUN ? 'NO CHANGES WERE WRITTEN' : 'CHANGES WERE WRITTEN'
end

main
