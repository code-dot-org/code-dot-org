import GameLab from '@cdo/apps/p5lab/gamelab/GameLab';
import P5Lab from '@cdo/apps/p5lab/P5Lab';
import SpriteLab from '@cdo/apps/p5lab/spritelab/SpriteLab';
import {registerReducers, stubRedux, restoreRedux} from '@cdo/apps/redux';

describe('P5Lab.onP5Preload', () => {
  let lab, p5, assetsLoaded;

  const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

  beforeEach(() => {
    p5 = {};
    lab = {
      p5Wrapper: {p5, notifyPreloadPhaseComplete: jest.fn()},
      preloadLabAssets: jest.fn(
        () =>
          new Promise(resolve => {
            assetsLoaded = resolve;
          })
      ),
      runPreloadEventHandler_: jest.fn(() => Promise.resolve()),
    };
  });

  it('finishes the preload phase once the assets have loaded', async () => {
    P5Lab.prototype.onP5Preload.call(lab);
    assetsLoaded();
    await flushPromises();

    expect(lab.preloadLabAssets).toHaveBeenCalledWith(p5);
    expect(lab.runPreloadEventHandler_).toHaveBeenCalledTimes(1);
    expect(lab.p5Wrapper.notifyPreloadPhaseComplete).toHaveBeenCalledTimes(1);
  });

  it('loads nothing when p5 was removed before the preload began', () => {
    lab.p5Wrapper.p5 = null;

    P5Lab.prototype.onP5Preload.call(lab);

    expect(lab.preloadLabAssets).not.toHaveBeenCalled();
  });

  it('stops when p5 was removed while the assets loaded', async () => {
    P5Lab.prototype.onP5Preload.call(lab);
    lab.p5Wrapper.p5 = null;
    assetsLoaded();
    await flushPromises();

    expect(lab.runPreloadEventHandler_).not.toHaveBeenCalled();
    expect(lab.p5Wrapper.notifyPreloadPhaseComplete).not.toHaveBeenCalled();
  });

  it('stops when a later run replaced p5 while the assets loaded', async () => {
    P5Lab.prototype.onP5Preload.call(lab);
    lab.p5Wrapper.p5 = {};
    assetsLoaded();
    await flushPromises();

    expect(lab.runPreloadEventHandler_).not.toHaveBeenCalled();
    expect(lab.p5Wrapper.notifyPreloadPhaseComplete).not.toHaveBeenCalled();
  });
});

describe('preloadLabAssets', () => {
  const animationList = {orderedKeys: [], propsByKey: {}};
  const p5 = {};

  beforeEach(() => {
    stubRedux();
    registerReducers({animationList: (state = animationList) => state});
  });
  afterEach(restoreRedux);

  it('loads Game Lab animations on the p5 it was given', async () => {
    const lab = {
      level: {pauseAnimationsByDefault: true},
      p5Wrapper: {p5: null, preloadAnimations: jest.fn()},
      preloadAnimations_: GameLab.prototype.preloadAnimations_,
      whenAnimationsAreReady: () => Promise.resolve(),
    };

    await GameLab.prototype.preloadLabAssets.call(lab, p5);

    expect(lab.p5Wrapper.preloadAnimations).toHaveBeenCalledWith(
      p5,
      animationList,
      true
    );
  });

  it('loads Sprite Lab images on the p5 it was given', async () => {
    const lab = {
      p5Wrapper: {
        p5: null,
        preloadSpriteImages: jest.fn(),
        preloadBackgrounds: jest.fn(),
      },
      preloadSpriteImages_: SpriteLab.prototype.preloadSpriteImages_,
      whenAnimationsAreReady: () => Promise.resolve(),
    };

    await SpriteLab.prototype.preloadLabAssets.call(lab, p5);

    expect(lab.p5Wrapper.preloadSpriteImages).toHaveBeenCalledWith(
      p5,
      animationList
    );
    expect(lab.p5Wrapper.preloadBackgrounds).toHaveBeenCalledWith(p5);
  });
});
