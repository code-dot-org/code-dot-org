import {renderHook} from '@testing-library/react-hooks';
import React from 'react';
import {Provider} from 'react-redux';
import {Store} from 'redux';

import {useSavedLayout} from '@cdo/apps/codebridge/hooks/useSavedLayout';
import {ConfigType} from '@cdo/apps/codebridge/types';
import UserPreferences from '@cdo/apps/lib/util/UserPreferences';
import {
  getStore,
  registerReducers,
  restoreRedux,
  stubRedux,
} from '@cdo/apps/redux';
import currentUser, {
  setUserSignedIn,
} from '@cdo/apps/templates/currentUserRedux';

jest.mock('@cdo/apps/lib/util/UserPreferences', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const Layout = () => null;

const bothLayoutsConfig: ConfigType = {
  editableFileTypes: [],
  supportedFileTypes: [],
  languageMapping: {},
  activeLayout: 'horizontal',
  layoutComponents: {horizontal: Layout, vertical: Layout},
};

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('useSavedLayout', () => {
  let store: Store;
  let getCodebridgeLayout: jest.Mock;

  beforeEach(() => {
    stubRedux();
    registerReducers({currentUser});
    store = getStore();
    getCodebridgeLayout = jest.fn();
    (UserPreferences as unknown as jest.Mock).mockImplementation(() => ({
      getCodebridgeLayout,
    }));
  });

  afterEach(() => {
    restoreRedux();
    jest.resetAllMocks();
  });

  const render = (config: ConfigType, setConfig: jest.Mock) =>
    renderHook(() => useSavedLayout('pythonlab', config, setConfig), {
      wrapper: ({children}) => <Provider store={store}>{children}</Provider>,
    });

  it('applies the saved layout for a signed-in user', async () => {
    store.dispatch(setUserSignedIn(true));
    getCodebridgeLayout.mockResolvedValue('vertical');
    const setConfig = jest.fn();

    render(bothLayoutsConfig, setConfig);
    await flushPromises();

    expect(getCodebridgeLayout).toHaveBeenCalledWith('pythonlab');
    expect(setConfig).toHaveBeenCalledWith({
      ...bothLayoutsConfig,
      activeLayout: 'vertical',
    });
  });

  it('leaves config alone when the saved layout is already active', async () => {
    store.dispatch(setUserSignedIn(true));
    getCodebridgeLayout.mockResolvedValue('horizontal');
    const setConfig = jest.fn();

    render(bothLayoutsConfig, setConfig);
    await flushPromises();

    expect(setConfig).not.toHaveBeenCalled();
  });

  it('ignores a saved value that is not a layout', async () => {
    store.dispatch(setUserSignedIn(true));
    getCodebridgeLayout.mockResolvedValue('diagonal');
    const setConfig = jest.fn();

    render(bothLayoutsConfig, setConfig);
    await flushPromises();

    expect(setConfig).not.toHaveBeenCalled();
  });

  it('does not fetch for a signed-out user', async () => {
    store.dispatch(setUserSignedIn(false));
    const setConfig = jest.fn();

    render(bothLayoutsConfig, setConfig);
    await flushPromises();

    expect(getCodebridgeLayout).not.toHaveBeenCalled();
  });

  it('does not fetch when the lab offers only one layout', async () => {
    store.dispatch(setUserSignedIn(true));
    const setConfig = jest.fn();

    render(
      {...bothLayoutsConfig, layoutComponents: {vertical: Layout}},
      setConfig
    );
    await flushPromises();

    expect(getCodebridgeLayout).not.toHaveBeenCalled();
  });
});
