import fetchMock from 'jest-fetch-mock';

import {MultiFileSource} from '@cdo/apps/lab2/types';
import {inlineGatedStarterAssets} from '@cdo/apps/weblab2/htmlPreview/inlineGatedStarterAssets';

const at = (origin: string) => ({origin, hostname: new URL(origin).hostname});

const sourceWith = (url: string): MultiFileSource => ({
  folders: {},
  files: {
    '1': {id: '1', name: 'index.html', contents: '<img>', folderId: '0'},
    '2': {id: '2', name: 'cat.png', contents: '', folderId: '0', url},
  },
});

describe('inlineGatedStarterAssets', () => {
  beforeEach(() => fetchMock.resetMocks());

  it('leaves the source alone off the gated hosts', async () => {
    const source = sourceWith('/level_starter_assets/level/cat.png');
    const result = await inlineGatedStarterAssets(
      source,
      at('https://studio.code.org')
    );
    expect(result).toBe(source);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('replaces a gated starter asset url with a data url', async () => {
    fetchMock.mockResponse('cat bytes', {
      headers: {'Content-Type': 'image/png'},
    });
    const result = await inlineGatedStarterAssets(
      sourceWith('/level_starter_assets/level/cat-gated.png'),
      at('https://test-studio.code.org')
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/level_starter_assets/level/cat-gated.png',
      {credentials: 'same-origin'}
    );
    expect(result?.files['2'].url).toMatch(/^data:image\/png;base64,/);
    expect(result?.files['1']).toEqual(sourceWith('').files['1']);
  });

  it('keeps the url of an asset whose fetch fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    fetchMock.mockResponse('', {status: 401});
    const url = '/level_starter_assets/level/missing.png';
    const result = await inlineGatedStarterAssets(
      sourceWith(url),
      at('https://test-studio.code.org')
    );
    expect(result?.files['2'].url).toBe(url);
  });

  it('does not fetch other urls', async () => {
    const source = sourceWith('/v3/assets/channel/cat.png');
    await inlineGatedStarterAssets(source, at('https://test-studio.code.org'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
