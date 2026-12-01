import {afterEach, describe, expect, it, vi} from 'vitest';

import {loadImage} from '../../../src/utils/loadImage';

class TestImage {
  static instances: TestImage[] = [];
  private listeners = new Map<string, Array<() => void>>();
  src = '';

  constructor() {
    TestImage.instances.push(this);
  }

  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  dispatch(type: 'load' | 'error') {
    this.listeners.get(type)?.forEach(listener => listener());
  }
}

afterEach(() => {
  TestImage.instances = [];
  vi.unstubAllGlobals();
});

describe('loadImage', () => {
  it('shares an in-flight load and the resolved image across callers', async () => {
    vi.stubGlobal('Image', TestImage);

    const first = loadImage('/fish.png');
    const second = loadImage('/fish.png');
    expect(first).toBe(second);
    expect(TestImage.instances).toHaveLength(1);

    TestImage.instances[0].dispatch('load');
    const image = await first;
    await expect(loadImage('/fish.png')).resolves.toBe(image);
    expect(TestImage.instances).toHaveLength(1);
  });

  it('allows a failed image request to be retried', async () => {
    vi.stubGlobal('Image', TestImage);

    const first = loadImage('/retry-fish.png');
    TestImage.instances[0].dispatch('error');
    await expect(first).rejects.toThrow(
      'Failed to load image at /retry-fish.png',
    );

    const retry = loadImage('/retry-fish.png');
    expect(TestImage.instances).toHaveLength(2);
    TestImage.instances[1].dispatch('load');
    await expect(retry).resolves.toBe(TestImage.instances[1]);
  });
});
