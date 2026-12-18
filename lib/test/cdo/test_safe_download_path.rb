require_relative '../test_helper'
require 'cdo/safe_download_path'

class SafeDownloadPathTest < Minitest::Test
  ROOT = '/tmp/library'.freeze

  def test_resolves_ordinary_keys_under_root
    assert_equal '/tmp/library/spritelab/category_animals/cat.json',
      SafeDownloadPath.resolve(ROOT, 'spritelab/category_animals/cat.json')
    assert_equal "/tmp/library/category_human/character_jimmy_i'm_bored_1.mp3",
      SafeDownloadPath.resolve(ROOT, "category_human/character_jimmy_i'm_bored_1.mp3")
  end

  def test_expands_a_tilde_root
    assert_equal File.expand_path('~/library/a/b.png'),
      SafeDownloadPath.resolve('~/library', 'a/b.png')
  end

  def test_rejects_shell_metacharacters
    [
      'spritelab/category_$(touch$IFS/tmp/pwned)/poc.json',
      'spritelab/category_`id`/poc.json',
      'spritelab/category_x;id/poc.json',
      'spritelab/category_x|id/poc.json',
      'spritelab/category_x&id/poc.json',
      "spritelab/category_x\nid/poc.json",
    ].each do |key|
      assert_nil SafeDownloadPath.resolve(ROOT, key), key
    end
  end

  def test_rejects_keys_that_leave_root
    ['../escape.json', 'spritelab/../../escape.json', './a.json', '/etc/passwd', 'a//b.json', '~/a.json'].each do |key|
      assert_nil SafeDownloadPath.resolve(ROOT, key), key
    end
  end
end
