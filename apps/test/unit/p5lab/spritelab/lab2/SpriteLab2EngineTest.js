import SpriteLab2Engine from '@cdo/apps/p5lab/spritelab/lab2/SpriteLab2Engine';
import {registerReducers, stubRedux, restoreRedux} from '@cdo/apps/redux';

jest.mock('@cdo/apps/p5lab/spritelab/lab2/imageTrim', () => ({
  ...jest.requireActual('@cdo/apps/p5lab/spritelab/lab2/imageTrim'),
  trimAnimationListImages: jest.fn(async list => list),
  loadedAnimations: jest.fn(list => list),
}));

describe('SpriteLab2Engine.doRerun_', () => {
  let engine, p5;

  beforeEach(() => {
    stubRedux();
    registerReducers({animationList: (state = {}) => state});
    p5 = {allSprites: {removeSprites: jest.fn()}};
    engine = {
      destroyed_: false,
      p5Wrapper: {p5, setLoop: jest.fn()},
      preloadTrimmedImages_: jest.fn(() => Promise.resolve()),
      initInterpreter: jest.fn(),
      onP5Setup: jest.fn(),
      applyDrawPaused_: jest.fn(),
      isTickTimerRunning: () => true,
    };
  });
  afterEach(restoreRedux);

  it('restarts the program once the images have loaded', async () => {
    await SpriteLab2Engine.prototype.doRerun_.call(engine);

    expect(engine.preloadTrimmedImages_).toHaveBeenCalledWith(p5, {});
    expect(p5.allSprites.removeSprites).toHaveBeenCalledTimes(1);
    expect(engine.onP5Setup).toHaveBeenCalledTimes(1);
  });

  it('stops when p5 was removed while the images loaded', async () => {
    engine.preloadTrimmedImages_.mockImplementation(async () => {
      engine.p5Wrapper.p5 = null;
    });

    await SpriteLab2Engine.prototype.doRerun_.call(engine);

    expect(p5.allSprites.removeSprites).not.toHaveBeenCalled();
    expect(engine.initInterpreter).not.toHaveBeenCalled();
    expect(engine.onP5Setup).not.toHaveBeenCalled();
  });

  it('stops when p5 was replaced while the images loaded', async () => {
    engine.preloadTrimmedImages_.mockImplementation(async () => {
      engine.p5Wrapper.p5 = {allSprites: {removeSprites: jest.fn()}};
    });

    await SpriteLab2Engine.prototype.doRerun_.call(engine);

    expect(engine.p5Wrapper.p5.allSprites.removeSprites).not.toHaveBeenCalled();
    expect(engine.initInterpreter).not.toHaveBeenCalled();
  });
});

describe('SpriteLab2Engine.preloadLabAssets', () => {
  beforeEach(() => {
    stubRedux();
    registerReducers({animationList: (state = {}) => state});
  });
  afterEach(restoreRedux);

  it('loads the images on the p5 it was given', async () => {
    const p5 = {};
    const engine = {
      p5Wrapper: {p5: null},
      preloadTrimmedSpriteImages_:
        SpriteLab2Engine.prototype.preloadTrimmedSpriteImages_,
      whenAnimationsAreReadyOrGivenUp_: () => Promise.resolve(),
      preloadTrimmedImages_: jest.fn(),
    };

    await SpriteLab2Engine.prototype.preloadLabAssets.call(engine, p5);

    expect(engine.preloadTrimmedImages_).toHaveBeenCalledWith(p5, {});
  });

  it('hands the wrapper the p5 it was given', async () => {
    const p5 = {};
    const list = {
      orderedKeys: ['key1'],
      propsByKey: {key1: {name: 'cat', dataURI: 'data:cat'}},
    };
    const engine = {
      p5Wrapper: {p5: null, preloadSpriteImages: jest.fn(async () => {})},
      preloads_: {},
      referencedImages: null,
      areAnimationsReady_: () => false,
      pruneUnusedPreloads_: jest.fn(),
    };

    await SpriteLab2Engine.prototype.preloadTrimmedImages_.call(
      engine,
      p5,
      list
    );

    expect(engine.p5Wrapper.preloadSpriteImages).toHaveBeenCalledWith(
      p5,
      list,
      {multiFrame: true}
    );
  });
});

describe('SpriteLab2Engine.decodeAnimationOnDemand_', () => {
  let engine, p5;

  const animationList = {
    orderedKeys: ['key1'],
    propsByKey: {key1: {name: 'cat', dataURI: 'data:cat'}},
  };

  beforeEach(() => {
    stubRedux();
    registerReducers({animationList: (state = animationList) => state});
    p5 = {};
    engine = {
      p5Wrapper: {p5, preloadSpriteImages: jest.fn(async () => {})},
    };
  });
  afterEach(restoreRedux);

  const decode = name =>
    SpriteLab2Engine.prototype.decodeAnimationOnDemand_.call(engine, name);

  it('returns true for a name that is in the list', async () => {
    expect(await decode('cat')).toBe(true);
    expect(engine.p5Wrapper.preloadSpriteImages).toHaveBeenCalledWith(
      p5,
      animationList,
      {multiFrame: true}
    );
  });

  it('returns false for a name that is not in the list', async () => {
    expect(await decode('dog')).toBe(false);
    expect(engine.p5Wrapper.preloadSpriteImages).not.toHaveBeenCalled();
  });

  it('returns false when p5 was removed before the call', async () => {
    engine.p5Wrapper.p5 = null;

    expect(await decode('cat')).toBe(false);
    expect(engine.p5Wrapper.preloadSpriteImages).not.toHaveBeenCalled();
  });

  it('returns false when p5 was removed while the image loaded', async () => {
    engine.p5Wrapper.preloadSpriteImages.mockImplementation(async () => {
      engine.p5Wrapper.p5 = null;
    });

    expect(await decode('cat')).toBe(false);
  });

  it('returns false when p5 was replaced while the image loaded', async () => {
    engine.p5Wrapper.preloadSpriteImages.mockImplementation(async () => {
      engine.p5Wrapper.p5 = {};
    });

    expect(await decode('cat')).toBe(false);
  });
});
