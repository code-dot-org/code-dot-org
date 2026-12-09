#!/usr/bin/env ruby

# Runs every non-images.code.org dataset image through the same fetch and
# moderation path as POST /v3/images/moderate_url, with App Lab's thresholds.
# Usage, from the repo root:
#   bin/oneoff/moderate_dataset_images.rb [out.csv]
require_relative '../../dashboard/config/environment'
require 'csv'
require 'cdo/safe_http'
require 'cdo/image_moderation'

OUT = ARGV[0] || Rails.root.join('tmp', 'datablock_image_moderation.csv').to_s
THREADS = (ENV['THREADS'].presence || 4).to_i
DATASETS_DIR = Rails.root.join('config', 'datablock_storage', 'datasets')
MAX_FILE_SIZE = 5_000_000
# apps/src/util/moderateImage.ts, defaults merged with the applab override.
BLOCKED_AT = {'Hate' => 2, 'SelfHarm' => 2, 'Sexual' => 4, 'Violence' => 4}.freeze

IMAGE_COLUMNS = {
  '100-birds-of-the-world' => ['Image of Range', 'Image of Bird'],
  'bechdel-test' => ['poster'],
  'cats' => ['Image'],
  'cereal-nutrition' => ['Box Image'],
  'countries-and-territories' => ['Flag'],
  'dogs' => ['Image'],
  'imdb-top-1000' => ['Poster_Link'],
  'olympic-medals' => ['Symbol'],
  'planets-of-our-solar-system' => ['Picture'],
  'pokedex' => ['image'],
  'rollingstone-500-albums' => ['Album Art'],
  'top-500-music-albums' => ['Album Art'],
  'us-national-parks' => ['Image'],
  'us-presidents' => ['Portrait'],
  'us-supreme-court-justices' => ['Image'],
  'wnba-teams' => ['Image'],
  'women-of-2020' => ['img'],
  'worlds-tallest-buildings' => ['Image'],
}.freeze

# Mirrors FilesApi#fetch_image_for_moderation.
def fetch(location, redirects = 5)
  raise 'too many redirects' if redirects < 0
  url = URI.parse(location)
  ip = SafeHttp.resolved_ip_address(url.host)
  raise 'host not allowed' unless ip
  http = SafeHttp.http_client(url, ip)
  redirect = body = content_type = nil
  http.request_get(SafeHttp.request_path(url)) do |response|
    if response.is_a?(Net::HTTPRedirection)
      redirect = URI.join(url.to_s, response['location']).to_s
      next
    end
    raise "HTTP #{response.code}" unless response.is_a?(Net::HTTPSuccess)
    content_type = response.content_type
    raise "unsupported type #{content_type}" unless SharedConstants::SAFE_AND_SUPPORTED_IMAGE_TYPES.include?(content_type)
    body = response.read_body
    raise 'over 5MB' if body.bytesize > MAX_FILE_SIZE
  end
  return fetch(redirect, redirects - 1) if redirect
  [body, content_type]
end

usages = Hash.new {|h, k| h[k] = []}
IMAGE_COLUMNS.each do |name, columns|
  rows = CSV.parse(JSON.parse(File.read(DATASETS_DIR.join("#{name}.json")))['csv'], headers: true)
  columns.each do |column|
    rows.each do |row|
      url = row[column].to_s.strip
      url = "https:#{url}" if url.start_with?('//')
      next unless url.match?(%r{\Ahttps?://}) && !url.include?('images.code.org')
      usages[url] << [name, column, row[rows.headers[1]]]
    end
  end
end

results = {}
lock = Mutex.new
queue = Queue.new
usages.each_key {|url| queue << url}
total = queue.size
Array.new(THREADS) do
  Thread.new do
    loop do
      url = begin
        queue.pop(true)
      rescue ThreadError
        break
      end
      result =
        begin
          data, type = fetch(url)
          analysis = ImageModeration.moderate_image(data, type)
          if analysis.nil?
            {verdict: 'error', detail: 'moderation failed'}
          else
            scores = (analysis['categoriesAnalysis'] || []).to_h {|c| [c['category'], c['severity']]}
            flagged = scores.select {|category, severity| severity >= BLOCKED_AT.fetch(category, 2)}
            {verdict: flagged.any? ? 'flagged' : 'safe', detail: scores.map {|c, s| "#{c}=#{s}"}.join(' ')}
          end
        rescue StandardError => exception
          {verdict: 'error', detail: exception.message[0, 120]}
        end
      lock.synchronize do
        results[url] = result
        puts "  #{results.size}/#{total}" if (results.size % 250).zero?
      end
    end
  end
end.each(&:join)

CSV.open(OUT, 'w') do |csv|
  csv << %w(verdict dataset column row_label url detail)
  usages.each do |url, uses|
    uses.uniq.each {|name, column, label| csv << [results[url][:verdict], name, column, label, url, results[url][:detail]]}
  end
end

puts "\nVerdicts (distinct URLs): #{results.values.map {|r| r[:verdict]}.tally}"
puts "\nFlagged:"
results.select {|_, r| r[:verdict] == 'flagged'}.each do |url, r|
  puts "  #{usages[url].map {|n, _column, l| "#{n} / #{l}"}.uniq.join('; ')}  [#{r[:detail]}]\n    #{url}"
end
puts "\nErrors by reason:"
results.values.select {|r| r[:verdict] == 'error'}.map {|r| r[:detail].sub(/\d{3}\z/) {|c| c}}.tally.sort_by {|_, c| -c}.first(15).each {|d, c| puts "  #{c}\t#{d}"}
puts "\nErrors by dataset:"
results.select {|_, r| r[:verdict] == 'error'}.flat_map {|url, _| usages[url].map(&:first).uniq}.tally.sort.each {|n, c| puts "  #{n}: #{c}"}
puts "CSV: #{OUT}"
