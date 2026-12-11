import {expect} from 'chai'; // eslint-disable-line no-restricted-imports

import {SAVE_REQUEST_TIMEOUT_MS} from '@cdo/apps/lab2/constants';
import {fetchShareFailure, update} from '@cdo/apps/lab2/projects/channelsApi';
import {Channel} from '@cdo/apps/lab2/types';
import HttpClient from '@cdo/apps/util/HttpClient';

describe('channelsApi fetchShareFailure', () => {
  let fetchJsonSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchJsonSpy = jest.spyOn(HttpClient, 'fetchJson');
  });

  afterEach(() => {
    fetchJsonSpy.mockRestore();
  });

  it('returns the English failure for English users', async () => {
    fetchJsonSpy.mockResolvedValue({
      value: {
        share_failure: {type: 'profanity', content: 'darn'},
        intl_share_failure: null,
        language: 'en',
      },
    });

    const result = await fetchShareFailure('abc123');

    expect(result).to.deep.equal({type: 'profanity', content: 'darn'});
    expect(fetchJsonSpy.mock.calls[0][0]).to.equal(
      '/v3/channels/abc123/share-failure?viewer_language_only=true'
    );
  });

  it("returns the user's-language failure for non-English users", async () => {
    fetchJsonSpy.mockResolvedValue({
      value: {
        share_failure: false,
        intl_share_failure: {type: 'profanity', content: 'zut'},
        language: 'fr',
      },
    });

    const result = await fetchShareFailure('abc123');

    expect(result).to.deep.equal({type: 'profanity', content: 'zut'});
  });

  it('ignores an English-only failure for non-English users', async () => {
    // Matches how legacy labs block: only the check in the user's own
    // language counts.
    fetchJsonSpy.mockResolvedValue({
      value: {
        share_failure: {type: 'profanity', content: 'darn'},
        intl_share_failure: false,
        language: 'fr',
      },
    });

    const result = await fetchShareFailure('abc123');

    expect(result).to.be.null;
  });

  it('returns null when the project is clean', async () => {
    fetchJsonSpy.mockResolvedValue({
      value: {
        share_failure: false,
        intl_share_failure: null,
        language: 'en',
      },
    });

    const result = await fetchShareFailure('abc123');

    expect(result).to.be.null;
  });
});

describe('channelsApi update', () => {
  it('gives the channel save the time limit of a save request', async () => {
    const postSpy = jest
      .spyOn(HttpClient, 'post')
      .mockResolvedValue({ok: true} as Response);
    await update({id: 'abc123'} as Channel);
    expect(postSpy.mock.calls[0][0]).to.equal('/v3/channels/abc123');
    expect(postSpy.mock.calls[0][4]).to.equal(SAVE_REQUEST_TIMEOUT_MS);
    postSpy.mockRestore();
  });
});
