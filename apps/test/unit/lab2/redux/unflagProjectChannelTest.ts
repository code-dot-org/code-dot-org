import {setIsBlockedAbuse} from '@cdo/apps/lab2/lab2Redux';
import {unflagProjectChannel} from '@cdo/apps/lab2/redux/lab2ProjectReduxThunks';
import HttpClient from '@cdo/apps/util/HttpClient';
import {AppDispatch} from '@cdo/apps/util/reduxHooks';

// A dispatch that runs thunks against a state where `openChannelId` is the
// project on the page, and keeps the plain actions.
function fakeDispatch(openChannelId: string) {
  const actions: unknown[] = [];
  const getState = () => ({lab: {channel: {id: openChannelId}}});
  const dispatch = ((action: unknown) =>
    typeof action === 'function'
      ? action(dispatch, getState)
      : actions.push(action)) as AppDispatch;
  return {dispatch, actions};
}

describe('unflagProjectChannel', () => {
  const answerWithScore = (abuseScore: number) =>
    jest.spyOn(HttpClient, 'post').mockResolvedValue({
      json: () => Promise.resolve({abuse_score: abuseScore}),
    } as Response);

  afterEach(() => jest.restoreAllMocks());

  it('shows the open project as unblocked once its score is under the threshold', async () => {
    const post = answerWithScore(0);
    const {dispatch, actions} = fakeDispatch('chan');
    await unflagProjectChannel('chan', dispatch);
    expect(post.mock.calls[0][0]).toBe('/v3/channels/chan/abuse/image');
    expect(actions).toEqual([setIsBlockedAbuse(false)]);
  });

  it('leaves the page alone while the score is still at the threshold', async () => {
    answerWithScore(15);
    const {dispatch, actions} = fakeDispatch('chan');
    await unflagProjectChannel('chan', dispatch);
    expect(actions).toEqual([]);
  });

  it('leaves the page alone when another project is open by the time the answer comes', async () => {
    const post = answerWithScore(0);
    const {dispatch, actions} = fakeDispatch('other');
    await unflagProjectChannel('chan', dispatch);
    expect(post).toHaveBeenCalledTimes(1);
    expect(actions).toEqual([]);
  });
});
