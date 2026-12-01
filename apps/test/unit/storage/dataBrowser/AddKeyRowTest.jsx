import {MuiTextField as TextField} from '@code-dot-org/component-library/textField';
import {shallow} from 'enzyme'; // eslint-disable-line no-restricted-imports
import React from 'react';

import AddKeyRow from '@cdo/apps/storage/dataBrowser/AddKeyRow';
import commonI18n from '@cdo/locale';

describe('AddKeyRow', () => {
  describe('localization', () => {
    function createAddKeyRow() {
      return shallow(
        <AddKeyRow
          onShowWarning={() => {}}
          showError={() => {}}
          hideError={() => {}}
        />
      );
    }

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should render a localized string for "Add Pair"', () => {
      jest
        .spyOn(commonI18n, 'addPairToTable')
        .mockClear()
        .mockReturnValue('i18n-add-to-table');

      const wrapper = createAddKeyRow();
      let addButton = wrapper.find('[id="addKeyValuePairButton"]').at(0);
      expect(addButton.prop('children')).toContain('i18n-add-to-table');
    });

    it('should render a localized string for the placeholder text', () => {
      jest
        .spyOn(commonI18n, 'enterText')
        .mockClear()
        .mockReturnValue('i18n-enter-text');

      const wrapper = createAddKeyRow();

      let input = wrapper.find(TextField).at(0);
      expect(input.prop('placeholder')).toContain('i18n-enter-text');
    });
  });
});
