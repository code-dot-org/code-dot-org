class CreateAdaptivePathwayLevels < ActiveRecord::Migration[7.1]
  def change
    create_table :adaptive_pathway_levels do |t|
      t.integer :adaptive_level_id, null: false
      t.integer :level_id, null: false, index: true
      t.string :step_id
      t.string :kind, null: false
      t.integer :position, null: false

      t.timestamps

      t.index [:adaptive_level_id, :kind, :level_id], unique: true, name: 'index_adaptive_pathway_levels_on_adaptive_kind_level'
    end
  end
end
