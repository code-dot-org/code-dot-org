import {AichatContext} from '@cdo/apps/aichat/types';
import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import {getStore} from '@cdo/apps/redux';

/** The context a request from this lab sends to the AI gateway. */
export function labAichatContext(
  clientType: AichatContext['clientType']
): AichatContext {
  const state = getStore().getState();
  const currentLevelId = state.progress.currentLevelId;
  return {
    clientType,
    currentLevelId: currentLevelId ? parseInt(currentLevelId, 10) : null,
    scriptId: state.progress.scriptId ?? null,
    channelId: Lab2Registry.getInstance().getProjectManager()?.getChannelId(),
  };
}
