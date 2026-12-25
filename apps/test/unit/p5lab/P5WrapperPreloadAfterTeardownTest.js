jest.mock('@cdo/apps/code-studio/initApp/project', () => ({}));

import createP5Wrapper from '../../util/gamelab/TestableP5Wrapper';

// APPS-62: "Cannot set properties of null (setting '_predefinedSpriteAnimations')".
// P5Wrapper.preloadSpriteImages hands images to p5.loadImage, then (in a
// trailing .then) writes this.p5._predefinedSpriteAnimations. If the lab is
// torn down (resetExecution nulls this.p5) while the images are still
// decoding, that write throws as an unhandled rejection.
describe('P5Wrapper.preloadSpriteImages teardown during image load', () => {
  let wrapper;
  let finishLoad;
  let unhandled;
  const onUnhandled = reason => unhandled.push(reason);

  const animations = {
    orderedKeys: ['key1'],
    propsByKey: {
      key1: {name: 'cat', dataURI: 'data:image/png;base64,AAAA', frameCount: 1},
    },
  };

  beforeEach(() => {
    unhandled = [];
    process.on('unhandledRejection', onUnhandled);
    wrapper = createP5Wrapper();
    jest.spyOn(wrapper.p5, 'loadImage').mockImplementation((uri, ok) => {
      finishLoad = () => ok({});
    });
  });

  afterEach(() => {
    process.removeListener('unhandledRejection', onUnhandled);
  });

  it('resolves quietly when p5 is removed while images are loading', async () => {
    const pending = wrapper.preloadSpriteImages(animations);
    // Level navigation: destroy() -> reset() -> resetExecution() nulls p5.
    wrapper.resetExecution();
    expect(wrapper.p5).toBeNull();
    finishLoad();

    await expect(pending).resolves.toBeUndefined();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(unhandled).toEqual([]);
  });

  it('does not throw from the load callback (multi-frame) after teardown', async () => {
    const sheet = {
      orderedKeys: ['key1'],
      propsByKey: {
        key1: {
          name: 'cat',
          dataURI: 'data:image/png;base64,AAAA',
          frameCount: 2,
          frameSize: {x: 1, y: 1},
        },
      },
    };
    const pending = wrapper.preloadSpriteImages(sheet, {multiFrame: true});
    wrapper.resetExecution();
    expect(() => finishLoad()).not.toThrow();
    await expect(pending).resolves.toBeUndefined();
  });

  it('still publishes the preloaded sprites when p5 is alive', async () => {
    const p5 = wrapper.p5;
    const pending = wrapper.preloadSpriteImages(animations);
    finishLoad();
    await pending;
    expect(p5._predefinedSpriteAnimations).toHaveProperty('cat');
  });
});
