import {assetFetchCredentials} from '@cdo/apps/util/edgeAuth';

const at = (origin: string) => ({origin, hostname: new URL(origin).hostname});

describe('assetFetchCredentials', () => {
  const gated = at('https://test-studio.code.org');

  it('omits credentials off the gated hosts', () => {
    for (const origin of [
      'https://studio.code.org',
      'http://localhost-studio.code.org:3000',
      'https://test-studio.code.org.attacker.example',
    ]) {
      expect(assetFetchCredentials('/v3/assets/c/a.png', at(origin))).toBe(
        'omit'
      );
    }
  });

  it('sends same-origin credentials to asset paths on a gated host', () => {
    expect(assetFetchCredentials('/v3/assets/c/a.png', gated)).toBe(
      'same-origin'
    );
    expect(
      assetFetchCredentials(
        'https://test-studio.code.org/level_starter_assets/l/a.png',
        gated
      )
    ).toBe('same-origin');
    expect(
      assetFetchCredentials(
        '/level_starter_assets/x',
        at('https://adhoc-my-branch-studio.cdn-code.org')
      )
    ).toBe('same-origin');
  });

  it('omits credentials for other paths and origins', () => {
    for (const url of [
      '/api/v1/users/current',
      '/v3/assets/../../api/v1/users/current',
      '/v3/assets/%2e%2e/%2e%2e/api/v1/users/current',
      'https://levelbuilder-studio.code.org/v3/assets/c/a.png',
      'https://example.com/v3/assets/c/a.png',
      '//example.com/v3/assets/c/a.png',
    ]) {
      expect(assetFetchCredentials(url, gated)).toBe('omit');
    }
  });
});
