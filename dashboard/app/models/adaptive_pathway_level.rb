# == Schema Information
#
# Table name: adaptive_pathway_levels
#
#  id                :bigint           not null, primary key
#  adaptive_level_id :integer          not null
#  level_id          :integer          not null
#  step_id           :string(255)
#  kind              :string(255)      not null
#  position          :integer          not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#
# Indexes
#
#  index_adaptive_pathway_levels_on_adaptive_kind_level  (adaptive_level_id,kind,level_id) UNIQUE
#  index_adaptive_pathway_levels_on_level_id             (level_id)
#

# A level an adaptive pathway plays, rebuilt from its JSON by Adaptive#setup_pathway_levels.
class AdaptivePathwayLevel < ApplicationRecord
  export_to_analytics

  data_classification(
    id: :public,
    adaptive_level_id: :public,
    level_id: :public,
    step_id: :public,
    kind: :public,
    position: :public,
    created_at: :public,
    updated_at: :public,
  )

  belongs_to :adaptive_level, class_name: 'Adaptive'
  belongs_to :level

  KINDS = [
    ADAPTIVE_STEP = 'adaptive_step'.freeze,
    ADAPTIVE_TEMPLATE = 'adaptive_template'.freeze,
  ].freeze
  validates :kind, inclusion: {in: KINDS}

  KINDS.each do |kind|
    scope kind, -> {where(kind: kind)}
  end
end
