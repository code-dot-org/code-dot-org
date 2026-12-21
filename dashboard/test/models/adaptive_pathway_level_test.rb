require 'test_helper'

class AdaptivePathwayLevelTest < ActiveSupport::TestCase
  let(:adaptive_level) {create(:adaptive)}

  describe 'kind' do
    it 'accepts a step or the template, and nothing else' do
      AdaptivePathwayLevel::KINDS.each do |kind|
        _(build(:adaptive_pathway_level, adaptive_level: adaptive_level, kind: kind)).must_be :valid?
      end
      _(build(:adaptive_pathway_level, adaptive_level: adaptive_level, kind: 'sublevel')).wont_be :valid?
    end
  end

  describe 'scopes' do
    it 'filter by kind, in position order on the pathway' do
      template = create(:adaptive_pathway_level, adaptive_level: adaptive_level, kind: 'adaptive_template', position: 2)
      second = create(:adaptive_pathway_level, adaptive_level: adaptive_level, position: 1)
      first = create(:adaptive_pathway_level, adaptive_level: adaptive_level, position: 0)

      _(adaptive_level.adaptive_pathway_levels.adaptive_step.to_a).must_equal [first, second]
      _(adaptive_level.adaptive_pathway_levels.adaptive_template.to_a).must_equal [template]
    end
  end
end
