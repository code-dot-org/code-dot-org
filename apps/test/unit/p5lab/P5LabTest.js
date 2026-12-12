import P5Lab from '@cdo/apps/p5lab/P5Lab';

describe('P5Lab.onP5Preload', () => {
  let lab, assetsLoaded;

  const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

  beforeEach(() => {
    lab = {
      p5Wrapper: {p5: {}, notifyPreloadPhaseComplete: jest.fn()},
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
