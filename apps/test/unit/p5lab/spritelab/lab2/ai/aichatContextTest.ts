import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import {labAichatContext} from '@cdo/apps/p5lab/spritelab/lab2/ai/aichatContext';
import {getStore} from '@cdo/apps/redux';
import {AiChatClientTypes} from '@cdo/generated-scripts/sharedConstants';

jest.mock('@cdo/apps/redux', () => ({getStore: jest.fn()}));
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({getInstance: jest.fn()}));

function setUp(progress: object, channelId?: string) {
  (getStore as jest.Mock).mockReturnValue({getState: () => ({progress})});
  (Lab2Registry.getInstance as jest.Mock).mockReturnValue({
    getProjectManager: () =>
      channelId ? {getChannelId: () => channelId} : undefined,
  });
}

describe('labAichatContext', () => {
  it('reads the level, script and channel of the open level', () => {
    setUp({currentLevelId: '7', scriptId: 3}, 'abc');
    expect(labAichatContext(AiChatClientTypes.INTERNAL)).toEqual({
      clientType: AiChatClientTypes.INTERNAL,
      currentLevelId: 7,
      scriptId: 3,
      channelId: 'abc',
    });
  });

  it('sends nulls and no channel when the page has none', () => {
    setUp({currentLevelId: undefined, scriptId: undefined});
    expect(labAichatContext(AiChatClientTypes.SPRITELAB_ASK_AI)).toEqual({
      clientType: AiChatClientTypes.SPRITELAB_ASK_AI,
      currentLevelId: null,
      scriptId: null,
      channelId: undefined,
    });
  });
});
