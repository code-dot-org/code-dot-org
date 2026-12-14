import {useState} from 'react';

import {useTheme} from '@code-dot-org/component-library/common/contexts';
import {IconButtonWithTooltip} from '@code-dot-org/lab/components';

import {devChromeShown, hasDevChrome, showDevChrome} from '../devChrome';

/** Shows or hides the standalone harness's overlays; absent without them. */
export const DevChromeButton = () => {
  const {theme} = useTheme(true);
  const [shown, setShown] = useState(devChromeShown);
  if (!hasDevChrome()) {
    return null;
  }
  return (
    <IconButtonWithTooltip
      id="dev-chrome"
      label={shown ? 'Hide dev tools' : 'Show dev tools'}
      icon={{iconName: shown ? 'eye-slash' : 'eye', iconStyle: 'solid'}}
      type="tertiary"
      color="gray"
      tooltipDirection="onRight"
      buttonSize="s"
      theme={theme}
      onClick={() => {
        showDevChrome(!shown);
        setShown(!shown);
      }}
    />
  );
};
