import animationList from '@cdo/apps/p5lab/redux/animationList';
import SpriteLab2Engine from '@cdo/apps/p5lab/spritelab/lab2/SpriteLab2Engine';
import {registerReducers, restoreRedux, stubRedux} from '@cdo/apps/redux';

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

  // What SpriteLab2View's effect cleanup does on level navigation:
  // destroy() -> reset() -> p5Wrapper.resetExecution() nulls p5.
  const tearDownMidTrim = () => {
    engine.destroyed_ = true;
    engine.p5Wrapper.resetExecution();
    finishTrim();
  };
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));

  // The callers must also stop: initInterpreter reads p5.Sprite and throws
  // "Cannot read properties of null (reading 'Sprite')" once p5 is gone.
  describe('callers', () => {
    beforeEach(() => {
      // Set by the Code tab's Blockly in the real app.
      global.Blockly = {JavaScript: {nameDB_: {}}};
      stubRedux();
      registerReducers({animationList});
      engine.whenAnimationsAreReadyOrGivenUp_ = () => Promise.resolve();
      jest.spyOn(engine, 'initInterpreter');
    });

    afterEach(() => {
      delete global.Blockly;
      restoreRedux();
    });

    it('first run: does not start the interpreter after teardown', async () => {
      engine.onP5Preload();
      await settle(); // now parked inside the trim
      tearDownMidTrim();
      await settle();

      expect(engine.initInterpreter).not.toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    });

    it('rerun: does not start the interpreter after teardown', async () => {
      const rerun = engine.doRerun_();
      await settle(); // now parked inside the trim
      tearDownMidTrim();

      await expect(rerun).resolves.toBeUndefined();
      expect(engine.initInterpreter).not.toHaveBeenCalled();
    });
  });
});
