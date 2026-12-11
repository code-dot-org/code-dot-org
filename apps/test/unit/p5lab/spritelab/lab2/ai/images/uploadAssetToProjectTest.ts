import {SAVE_REQUEST_TIMEOUT_MS} from '@cdo/apps/lab2/constants';
import {uploadAssetToProject} from '@cdo/apps/p5lab/spritelab/lab2/ai/images/imageGeneration';
import HttpClient from '@cdo/apps/util/HttpClient';

describe('uploadAssetToProject', () => {
  it('puts the file in the project with the time limit of a save request', async () => {
    const putSpy = jest
      .spyOn(HttpClient, 'put')
      .mockResolvedValue({ok: true} as Response);
    const url = await uploadAssetToProject(
      'chan',
      'my picture.png',
      new Uint8Array([1, 2, 3]),
      'image/png'
    );
    expect(url).toBe('/v3/assets/chan/my%20picture.png');
    expect(putSpy.mock.calls[0][0]).toBe(url);
    expect(putSpy.mock.calls[0][4]).toBe(SAVE_REQUEST_TIMEOUT_MS);
    putSpy.mockRestore();
  });
});
