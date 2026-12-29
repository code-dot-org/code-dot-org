require 'set'

class LevelLoader
  # Top-level entry point. With a level_name, the partition is chosen by the
  # name; without one, `partition` picks which partition's levels to load (a
  # Policies::LevelFiles::LEVELS_SUBDIR key). See
  # dashboard/config/PARTITIONS.md.
  def self.load_custom_levels(level_name, root_dir, partition: nil)
    import_levels(Policies::LevelFiles.level_file_glob(level_name, root_dir, partition: partition), level_name: level_name)
  end

  #
  # Loads a group of level files from disk and imports them into the database.
  #
  # - Level files not found in the database will be created.
  # - Level files found in the database will be updated if they don't match the
  #   file as loaded from disk.
  #
  # @param [String] level_file_glob - dashboard-relative, wildcard-friendly path
  #   to one or more .level files.
  #   Examples:
  #     'config/scripts/levels/K-1 Bee 2.level'
  #     'config/scripts/**/*.level'
  # @param [String] level_name - set when the glob targets a single level by
  #   name (rake seed:custom_levels LEVEL_NAME=...). A named level with no
  #   file is a typo and an error; an empty tree is legal and a no-op.
  #
  def self.import_levels(level_file_glob, level_name: nil)
    level_file_paths = file_paths_from_glob(level_file_glob)

    if level_file_paths.empty?
      if level_name
        raise 'no matching level names found. ' \
          'please check level name for exact case and spelling. ' \
          'the level name is the level filename without the .level suffix.'
      end
      return
    end

    # A file must sit in the tree its level name selects, or seeding another
    # tree would quietly pick it up; see dashboard/config/PARTITIONS.md.
    subdirs = Policies::LevelFiles::LEVELS_SUBDIR
    misfiled = level_file_paths.filter_map do |path|
      from = Policies::LevelFiles.partition_for_path(path)
      to = Policies::LevelFiles.partition_for_name(Policies::LevelFiles.level_name_from_path(path))
      "git mv #{path.dump} #{path.sub(subdirs[from], subdirs[to]).dump}" unless from == to
    end
    if misfiled.any?
      raise "level files misfiled: \"UI Test \" levels belong under #{subdirs[:ui_test_curriculum]}, " \
        "standalone project levels (\"New ... Project\", \"... Subproject\") under " \
        "#{subdirs[:standalone_projects]}, all others under #{subdirs[:production_curriculum]}. " \
        "To fix:\n#{misfiled.join("\n")}"
    end

    # Use a transaction because loading levels requires two separate imports.
    Level.transaction do
      level_md5s_by_name = Level.pluck(:name, :md5).to_h
      existing_level_names = level_md5s_by_name.keys.to_set

      level_file_names = level_file_paths.map do |path|
        Policies::LevelFiles.level_name_from_path(path)
      end

      if level_file_names.include? 'blockly'
        raise 'custom levels must not be named "blockly"'
      end

      # First, save stubs of any new levels - they'll need to have ids in
      # order to create certain associations (in particular
      # level_concept_difficulty) when we bulk-load the level properties.
      new_level_names = level_file_names.
        reject {|name| existing_level_names.include? name}
      Level.import! new_level_names.map {|name| {name: name}}, batch_size: 1000

      # Load level properties from disk and build a collection of levels that
      # have changed.
      # TODO(5-20-25): load_custom_level calls the database for each level.
      #   Instead, we should load all levels in a single query and then pass the appropriate level
      #   into load_custom_level for additional logic and creation of new levels.
      #   Something like: Level.eager_load(levels_child_levels: :child_level).where(name: level_file_names)
      changed_levels = level_file_paths.
        filter_map {|path| Services::LevelFiles.load_custom_level(path, level_md5s_by_name)}.
        select(&:changed?)

      if [:development, :adhoc].include?(rack_env) && !CDO.properties_encryption_key
        puts "WARNING: skipping seeding encrypted levels because CDO.properties_encryption_key is not defined"
        changed_levels.reject!(&:encrypted?)
      end

      dsl_levels = changed_levels.select {|l| l.is_a? DSLDefined}
      if dsl_levels.any?
        raise "cannot define DSLDefined level types in .level files: #{dsl_levels.map {|l| "#{l.name}.level".dump}.join(',')}"
      end

      # activerecord-import (with MySQL, anyway) doesn't save associated
      # models, so we've got to do this manually.
      immutable_lcd_columns = %i{id level_id created_at}
      changed_lcds = changed_levels.filter_map(&:level_concept_difficulty)
      lcd_update_columns = LevelConceptDifficulty.columns.map(&:name).map(&:to_sym).
        reject {|column| immutable_lcd_columns.include? column}
      LevelConceptDifficulty.import! changed_lcds, on_duplicate_key_update: lcd_update_columns, batch_size: 1000

      # activerecord-import doesn't trigger before_save and before_create hooks
      # for imported models, so we trigger these manually to make sure they're
      # set up the same way they would be otherwise.
      # @see https://github.com/zdennis/activerecord-import/wiki/Callbacks
      changed_levels.each do |level|
        level.run_callbacks(:save) {false}
        level.run_callbacks(:create) {false}
      end

      # Bulk-import changed levels.
      immutable_level_columns = %i(id name created_at)
      update_columns = Level.columns.map(&:name).map(&:to_sym).
        reject {|column| immutable_level_columns.include? column}
      # Changed levels are too large to import them in batches larger than 100 due to serialized properties.
      # When performing bulk inserts, it is faster to insert keys in primary key order. Documentation:
      # https://dev.mysql.com/doc/refman/8.0/en/optimizing-innodb-bulk-data-loading.html
      Level.import! changed_levels.sort_by(&:id), on_duplicate_key_update: update_columns, batch_size: 100

      # now we want to run some after_save callbacks, which didn't get run when
      # by run_callbacks earlier. it seems too risky to run all after_save
      # callbacks automatically, because someone modifying the level edit
      # experience of any individual level could add an after_save callback
      # which modifies the DB and which they expect to get run only on
      # levelbuilder. so, just run the callbacks we're sure we need instead.
      Level.setup_child_levels_for(changed_levels, [ParentLevelsChildLevel::CONTAINED, ParentLevelsChildLevel::PROJECT_TEMPLATE])

      # Every pathway: its file, or a level it names, can change while its .level file does not.
      Adaptive.setup_pathway_levels_for(Adaptive.all)

      # Load question placements for quizzes, which are serialized as part of the level's content.
      changed_levels.select {|level| level.is_a?(Quiz)}.each(&:import_serialized_placements!)
    end
  end

  private_class_method def self.file_paths_from_glob(glob)
    Dir.glob(Rails.root.join(glob)).sort
  end
end
