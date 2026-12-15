require 'test_helper'

class StandardsControllerTest < ActionController::TestCase
  describe '#frameworks' do
    it 'lists frameworks by name with their shortcodes' do
      zeta = create(:framework, name: 'Zeta Standards')
      alpha = create(:framework, name: 'Alpha Standards')

      get :frameworks

      _(response).must_be :successful?
      body = JSON.parse(response.body)
      _(body).must_include({'name' => alpha.name, 'shortcode' => alpha.shortcode})
      _(body).must_include({'name' => zeta.name, 'shortcode' => zeta.shortcode})
      names = body.pluck('name')
      _(names.index(alpha.name)).must_be :<, names.index(zeta.name)
    end
  end
end
