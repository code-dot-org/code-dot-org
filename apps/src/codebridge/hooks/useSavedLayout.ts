import {LAYOUT_KEYS, LayoutKey} from '@codebridge/constants';
import {ConfigType, SetConfigFunction} from '@codebridge/types';
import {useEffect, useRef} from 'react';

import UserPreferences from '@cdo/apps/lib/util/UserPreferences';
import {SignInState} from '@cdo/apps/templates/currentUserRedux';
import {useAppSelector} from '@cdo/apps/util/reduxHooks';

export const hasBothLayouts = (config: ConfigType) =>
  !!config.layoutComponents.horizontal && !!config.layoutComponents.vertical;

const isLayoutKey = (value: unknown): value is LayoutKey =>
  LAYOUT_KEYS.includes(value as LayoutKey);

// Applies a signed-in user's saved horizontal/vertical choice for this app.
export const useSavedLayout = (
  appName: string,
  config: ConfigType,
  setConfig: SetConfigFunction
) => {
  const signInState = useAppSelector(state => state.currentUser.signInState);
  // The fetch resolves after other config changes may have landed.
  const configRef = useRef(config);
  configRef.current = config;
  const canChooseLayout = hasBothLayouts(config);

  useEffect(() => {
    if (signInState !== SignInState.SignedIn || !canChooseLayout) {
      return;
    }
    let cancelled = false;
    new UserPreferences()
      .getCodebridgeLayout(appName)
      .then((savedLayout: unknown) => {
        if (
          cancelled ||
          !isLayoutKey(savedLayout) ||
          savedLayout === configRef.current.activeLayout
        ) {
          return;
        }
        setConfig({...configRef.current, activeLayout: savedLayout});
      });
    return () => {
      cancelled = true;
    };
  }, [appName, canChooseLayout, setConfig, signInState]);
};
