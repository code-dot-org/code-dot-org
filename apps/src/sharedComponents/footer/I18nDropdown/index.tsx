import {
  MuiSimpleDropdown as SimpleDropdown,
  MuiSimpleDropdownProps as SimpleDropdownProps,
} from '@code-dot-org/component-library/dropdown';
import React from 'react';

import localization from '@cdo/apps/localization';
import currentLocale from '@cdo/apps/util/currentLocale';

import './style.scss';

interface I18nDropdownProps {
  localeUrl: string;
  selected?: string;
  options?: SimpleDropdownProps['items'];
}

const I18nDropdown: React.FC<I18nDropdownProps> = ({
  localeUrl,
  selected = '',
  options = [],
}) => {
  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    if (localization.isLocalizeJS()) {
      localization.locale = event.target.value;
    } else {
      event.target.form?.submit();
    }
  };

  return (
    <form
      action={localeUrl}
      method="post"
      id="localeForm"
      style={{marginBottom: '0px'}}
      data-notranslate=""
    >
      <input type="hidden" name="user_return_to" value={window.location.href} />
      <SimpleDropdown
        className="languageSelect"
        name="locale"
        selectedValue={selected || currentLocale()}
        onChange={handleChange}
        items={options}
        labelText="Select Language"
        isLabelVisible={false}
        size="xs"
        color="gray"
      />
    </form>
  );
};

export default I18nDropdown;
