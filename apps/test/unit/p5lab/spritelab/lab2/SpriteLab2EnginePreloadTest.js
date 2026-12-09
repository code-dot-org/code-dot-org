import SpriteLab2Engine from '@cdo/apps/p5lab/spritelab/lab2/SpriteLab2Engine';

import createP5Wrapper from '../../../../util/gamelab/TestableP5Wrapper';
import {sandboxDocumentBody} from '../../../../util/testUtils';

// Decoding runs in a real browser only; a deferred stand-in lets a test
// tear the engine down while the trim is still pending.
let finishTrim;
jest.mock('@cdo/apps/p5lab/spritelab/lab2/imageTrim', () => ({
  ...jest.requireActual('@cdo/apps/p5lab/spritelab/lab2/imageTrim'),
  trimAnimationListImages: jest.fn(
    list =>
      new Promise(resolve => {
        finishTrim = () => resolve(list);
      })
  ),
}));

const ANIMATIONS = {
  orderedKeys: ['key1'],
  propsByKey: {
    key1: {name: 'cat', dataURI: 'data:image/png;base64,AAAA', frameCount: 1},
  },
};

describe('SpriteLab2Engine preload after teardown', () => {
  sandboxDocumentBody(false);

  let engine;
  let unhandled;
  const onUnhandled = reason => unhandled.push(reason);

  beforeEach(() => {
    unhandled = [];
    process.on('unhandledRejection', onUnhandled);
    engine = Object.create(SpriteLab2Engine.prototype);
    engine.p5Wrapper = createP5Wrapper();
    engine.preloads_ = {};
    engine.destroyed_ = false;
    engine.areAnimationsReady_ = () => true;
    engine.clearLateImagesWatch_ = () => {};
  });

  afterEach(() => {
    process.removeListener('unhandledRejection', onUnhandled);
  });

  it('resolves quietly when the engine is destroyed during the trim', async () => {
    const pending = engine.preloadTrimmedImages_(ANIMATIONS);

    // What SpriteLab2View's effect cleanup does on level navigation:
    // destroy() -> reset() -> p5Wrapper.resetExecution() nulls p5.
    engine.destroyed_ = true;
    engine.p5Wrapper.resetExecution();
    expect(engine.p5Wrapper.p5).toBeNull();
    finishTrim();

    await expect(pending).resolves.toBeUndefined();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(unhandled).toEqual([]);
  });

  it('still preloads when the engine is alive', async () => {
    const loadImage = jest
      .spyOn(engine.p5Wrapper.p5, 'loadImage')
      .mockImplementation(() => {});
    const pending = engine.preloadTrimmedImages_(ANIMATIONS);
    finishTrim();
    await Promise.resolve();
    await Promise.resolve();
    expect(loadImage).toHaveBeenCalledTimes(1);
    // Leave the never-settling load behind; the engine is torn down below.
    engine.destroyed_ = true;
    engine.p5Wrapper.resetExecution();
    expect(pending).toBeInstanceOf(Promise);
  });
});
