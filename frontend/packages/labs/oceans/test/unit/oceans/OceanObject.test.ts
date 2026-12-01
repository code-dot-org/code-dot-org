import {afterEach, describe, expect, it, vi} from 'vitest';

const {loadMobileNet, tensor} = vi.hoisted(() => ({
  loadMobileNet: vi.fn(),
  tensor: vi.fn(),
}));

vi.mock('@tensorflow-models/mobilenet', () => ({load: loadMobileNet}));
vi.mock('@tensorflow/tfjs', () => ({tensor}));

import {initMobilenet, OceanObject} from '../../../src/oceans/OceanObject';

afterEach(() => {
  vi.restoreAllMocks();
  loadMobileNet.mockReset();
});

describe('MobileNet offline fallback', () => {
  it('uses the local feature vector when model loading fails', async () => {
    loadMobileNet.mockRejectedValue(new Error('network unavailable'));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(
      Promise.all([initMobilenet(), initMobilenet()]),
    ).resolves.toEqual([undefined, undefined]);
    expect(loadMobileNet).toHaveBeenCalledOnce();

    const localTensor = {dispose: vi.fn()};
    tensor.mockReturnValue(localTensor);
    const fish = new OceanObject(1);
    fish.knnData = [0.25, 0.75];
    const features = fish.getTensor();

    expect(tensor).toHaveBeenCalledWith([0.25, 0.75]);
    expect(features).toBe(localTensor);
    expect(warning).toHaveBeenCalledWith(
      'MobileNet unavailable; using local fish features.',
      expect.any(Error),
    );
  });
});
